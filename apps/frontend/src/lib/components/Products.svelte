<script lang="ts">
	import { Button } from '$lib/components/ui/button/index.js';
	import * as Card from '$lib/components/ui/card/index';
	import * as Sheet from '$lib/components/ui/sheet/index.js';
	import { buttonVariants } from '$lib/components/ui/button/index.js';
	import { Input } from '$lib/components/ui/input/index.js';
	import { Label } from '$lib/components/ui/label/index.js';
	import LoaderCircle from '@solar-icons/svelte/linear/loader';
	import Plus from '@solar-icons/svelte/linear/add';
	import { Separator } from '$lib/components/ui/separator';
	import ScrollArea from '$lib/components/ui/scroll-area/scroll-area.svelte';
	import { SettingsInput } from './ui/settings-input';
	import { tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { type ColumnDef, getCoreRowModel } from '@tanstack/table-core';
	import { type DndEvent, dragHandleZone, dragHandle } from 'svelte-dnd-action';
	import { createSvelteTable, renderComponent } from '$lib/components/ui/data-table/index.js';
	import * as Table from '$lib/components/ui/table/index.js';
	import ProductsAction from './Products-action.svelte';
	import * as Select from './ui/select';
	import { Badge } from './ui/badge';
	import ProductsGrabber from './Products-grabber.svelte';
	import { flip } from 'svelte/animate';
	import type { QueryClient } from '@tanstack/svelte-query';

	import { orpcT } from '$lib/orpc';
	import { isAbortError } from '$lib/is-abort-error';
	import { createQuery, createMutation, useQueryClient } from '@tanstack/svelte-query';
	import { getBranchesContext } from '$lib/context/branches-context';
	import { DateTime } from 'luxon';
	import { Checkbox } from '$lib/components/ui/checkbox/index.js';
	import ArrowRight from '@solar-icons/svelte/linear/arrow-right';
	import Calendar from '@solar-icons/svelte/linear/calendar';

	let {
		queryClient: queryClientProp,
		hideHeader,
		newService = $bindable()
	}: {
		queryClient?: QueryClient;
		hideHeader?: Boolean;
		newService?: () => void;
	} = $props();

	// Some routes (e.g. /products) render this component without passing a
	// queryClient prop. Fall back to the one provided by QueryClientProvider.
	const contextQueryClient = useQueryClient();
	const queryClient = $derived(queryClientProp ?? contextQueryClient);

	newService = () => {
		resetForm();
		formState.isSheetOpen = true;
	};

	// --- Active branch (shared reactive source) ---
	const branchesState = getBranchesContext();
	let activeBranch = $derived(branchesState.activeBranch);
	let orgId = $derived(activeBranch?.id ?? '');

	let servicesQuery = createQuery(() => ({
		...orpcT.v1.service.getServices.queryOptions({ input: { organizationId: orgId } }),
		enabled: !!orgId
	}));

	// --- Dynamische Types ---
	type ServiceType = NonNullable<typeof servicesQuery.data>[number];

	let services = $derived(
		servicesQuery.data?.sort((a, b) => a.sortingIndex - b.sortingIndex) || []
	);

	// --- Helpers voor Formatters ---
	function formatPrice(value: string) {
		let finalValue = value.replace(/[^0-9]/g, '');
		let number = Math.round(parseFloat(finalValue)) / 100 || 0;
		number = number < 5000 ? number : 5000;
		return number
			.toFixed(2)
			.replace('.', ',')
			.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
	}

	function formatDuration(value: string, isDeleting: boolean = false) {
		let numericValue = value.replace(/\D/g, '');
		if (isDeleting) numericValue = numericValue.slice(0, -1);
		return (parseInt(numericValue) || '') + ' minuten';
	}

	function parsePrice(value: string) {
		return parseFloat(value.replace(/[^0-9]/g, '')) / 100;
	}

	function formatCurrency(value: number) {
		return new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(value);
	}

	function formatEffectiveDate(value: Date | string) {
		return DateTime.fromJSDate(new Date(value))
			.setZone(activeBranch?.timeZone || 'utc')
			.toFormat('d MMM yyyy');
	}

	function toDateInputValue(value: Date | string | null) {
		if (!value) return '';
		return (
			DateTime.fromJSDate(new Date(value))
				.setZone(activeBranch?.timeZone || 'utc')
				.toISODate() ?? ''
		);
	}

	// --- Form State ---
	let formState = $state({
		name: '',
		price: '0,00',
		basePrice: '0,00',
		pendingPrice: '',
		pendingPriceEffectiveAt: '',
		schedulePriceChange: false,
		duration: '30 minuten',
		assignEmployees: [] as string[],
		assignEmployeesOpen: false,
		isSheetOpen: false,
		isSaving: false,
		editingId: undefined as string | undefined
	});

	// --- Mutaties (oRPC) ---
	const invalidateServices = () =>
		queryClient.invalidateQueries({
			queryKey: orpcT.v1.service.getServices.key({ input: { organizationId: orgId } })
		});

	const deleteService = createMutation(() => ({
		...orpcT.v1.service.deleteService.mutationOptions(),
		onSuccess: invalidateServices
	}));

	const createService = createMutation(() => ({
		...orpcT.v1.service.createService.mutationOptions(),
		onSuccess: invalidateServices
	}));

	const updateService = createMutation(() => ({
		...orpcT.v1.service.updateService.mutationOptions(),
		onSuccess: invalidateServices
	}));

	// --- UI State & Logic ---
	let sliderContent = $state({
		active: 'Details',
		items: [{ label: 'Details' }, { label: 'Duur & Prijs' }]
	});

	const flipDurationMs = 300;
	const dropTargetStyle = { border: 'none' };

	function handleDndFinalize(e: CustomEvent<DndEvent>) {
		let newServices = (e.detail.items as ServiceType[]).map((item, index) => ({
			...item,
			sortingIndex: index
		}));

		for (let i = 0; i < newServices.length; i++) {
			if (newServices[i].sortingIndex !== services[i].sortingIndex) {
				updateService.mutate({
					organizationId: orgId,
					id: newServices[i].id,
					name: newServices[i].name,
					price: newServices[i].price,
					duration: newServices[i].duration,
					employeeIds: newServices[i].employees.map((e) => e.id),
					sortingIndex: i
				});
			}
		}
		services = newServices;
	}

	// --- Tables ---
	const columns: ColumnDef<ServiceType>[] = [
		{
			accessorKey: 'drag',
			header: 'Orde',
			cell: () =>
				renderComponent(ProductsGrabber, { size: '18px', class: 'text-muted-foreground' }),
			enableResizing: false
		},
		{ accessorKey: 'name', header: 'Dienst' },
		{
			accessorKey: 'price',
			header: 'Prijs',
			cell: ({ row }) =>
				row.original.pendingPrice != null && row.original.pendingPriceEffectiveAt
					? `${formatCurrency(row.original.price)} → ${formatCurrency(
							row.original.pendingPrice
						)} vanaf ${formatEffectiveDate(row.original.pendingPriceEffectiveAt)}`
					: formatCurrency(row.original.price)
		},
		{
			accessorKey: 'duration',
			header: 'Duur',
			cell: ({ row }) => `${row.original.duration} min`
		},
		{
			id: 'actions',
			cell: ({ row }) =>
				renderComponent(ProductsAction, {
					id: row.original.id,
					type: 'service'
				})
		}
	];

	let table = $derived(
		createSvelteTable({ data: services, columns, getCoreRowModel: getCoreRowModel() })
	);

	function resetForm() {
		formState.name = '';
		formState.price = '0,00';
		formState.basePrice = '0,00';
		formState.pendingPrice = '';
		formState.pendingPriceEffectiveAt = '';
		formState.schedulePriceChange = false;
		formState.duration = '30 minuten';
		formState.assignEmployees = [];
		formState.editingId = undefined;
	}

	function toggleSchedulePrice(checked: boolean) {
		formState.schedulePriceChange = checked;

		if (checked) {
			formState.basePrice = formState.price;
			formState.pendingPrice = formState.pendingPrice || formState.price;
			formState.price = formState.pendingPrice;
		} else {
			formState.pendingPrice = formState.price;
			formState.price = formState.basePrice;
			formState.pendingPriceEffectiveAt = '';
		}
	}

	async function handleSave() {
		if (!orgId) {
			toast.error('Er is geen actieve vestiging');
			return;
		}

		const isScheduled = !!formState.editingId && formState.schedulePriceChange;

		if (isScheduled && !formState.pendingPriceEffectiveAt.trim()) {
			toast.error('Kies een ingangsdatum voor de prijswijziging.');
			return;
		}

		formState.isSaving = true;
		try {
			const payload = {
				organizationId: orgId,
				name: formState.name,
				price: parsePrice(isScheduled ? formState.basePrice : formState.price),
				duration: parseInt(formState.duration),
				employeeIds: formState.assignEmployees,
				sortingIndex: services.length > 0 ? Math.min(...services.map((s) => s.sortingIndex)) - 1 : 0
			};
			const pendingPayload = {
				pendingPrice: isScheduled ? parsePrice(formState.price) : null,
				pendingPriceEffectiveAt: isScheduled ? formState.pendingPriceEffectiveAt : null
			};

			if (!formState.editingId) {
				await createService.mutateAsync(payload);
			} else {
				await updateService.mutateAsync({
					...payload,
					...pendingPayload,
					id: formState.editingId
				});
			}

			toast.success(`Dienst succesvol ${formState.editingId ? 'bijgewerkt' : 'toegevoegd'}`);
			formState.isSheetOpen = false;
			resetForm();
		} catch (e) {
			if (!isAbortError(e)) {
				toast.error('Er is een fout opgetreden.');
			}
		} finally {
			formState.isSaving = false;
		}
	}

	function editService(service: ServiceType) {
		const hasPending =
			service.pendingPrice != null && service.pendingPriceEffectiveAt != null;

		formState.editingId = service.id;
		formState.name = service.name;
		formState.basePrice = formatPrice((service.price * 100).toString());
		formState.pendingPrice = hasPending
			? formatPrice((service.pendingPrice! * 100).toString())
			: '';
		formState.price = hasPending ? formState.pendingPrice : formState.basePrice;
		formState.schedulePriceChange = hasPending;
		formState.pendingPriceEffectiveAt = hasPending
			? toDateInputValue(service.pendingPriceEffectiveAt)
			: '';
		formState.duration = formatDuration(service.duration.toString());
		formState.assignEmployees = service.employees.map((e) => e.id);
		formState.isSheetOpen = true;
	}
</script>

{#if !hideHeader}
	<div class="flex flex-wrap items-center justify-between gap-4 py-4">
		<div class="flex items-center gap-2">
			<h2 class="text-xl font-bold tracking-tight">Diensten</h2>
		</div>
		<div class="actions">
			<Button
				class="text-sm"
				onclick={() => {
					resetForm();
					formState.isSheetOpen = true;
				}}
			>
				<Plus />
				Dienst toevoegen
			</Button>
		</div>
	</div>
{/if}

{#if services.length > 0 && !servicesQuery.isLoading}
	<div class="w-full">
		<Table.Root class="w-full ">
			<Table.Header>
				{#each table.getHeaderGroups() as headerGroup (headerGroup.id)}
					<Table.Row>
						<Table.Head class="w-12.5">Orde</Table.Head>
						<Table.Head class="w-50">Dienst</Table.Head>
						<Table.Head>Prijs</Table.Head>
						<Table.Head class="w-30">Duur</Table.Head>
						<Table.Head class="w-12.5">Acties</Table.Head>
					</Table.Row>
				{/each}
			</Table.Header>
			<tbody
				use:dragHandleZone={{ items: services, flipDurationMs, dropTargetStyle }}
				onconsider={(e) => (services = e.detail.items as ServiceType[])}
				onfinalize={handleDndFinalize}
				class="[&_tr:last-child]:border-0"
			>
				{#each services as row (row.id)}
					<tr animate:flip={{ duration: flipDurationMs }} onclick={() => editService(row)}>
						<Table.Cell>
							<div
								aria-label="drag-handle"
								use:dragHandle
								class="handle bg-secondary flex size-7 items-center justify-center rounded-md"
							>
								<ProductsGrabber size="18px" class="text-muted-foreground" />
							</div>
						</Table.Cell>
						<Table.Cell>{row.name}</Table.Cell>
						<Table.Cell>
							<div class="flex flex-col gap-0.5">
								<span class="font-medium">{formatCurrency(row.price)}</span>
								{#if row.pendingPrice != null && row.pendingPriceEffectiveAt}
									<span class="text-muted-foreground inline-flex items-center gap-1 text-xs">
										<ArrowRight class="size-3" />
										<span>{formatCurrency(row.pendingPrice)}</span>
										<span class="text-border px-0.5">·</span>
										<Calendar class="size-3" />
										<span>{formatEffectiveDate(row.pendingPriceEffectiveAt)}</span>
									</span>
								{/if}
							</div>
						</Table.Cell>
						<Table.Cell>{formatDuration(row.duration.toString())}</Table.Cell>
						<Table.Cell>
							<ProductsAction
								id={row.id}
								type="service"
								onEdit={() => editService(row)}
								onDelete={() => deleteService.mutate({ organizationId: orgId, id: row.id })}
							/>
						</Table.Cell>
					</tr>
				{/each}
			</tbody>
		</Table.Root>
	</div>
{:else}
	<Card.Content class="w-full">
		{#if servicesQuery.isLoading}
			<div class="flex h-full w-full items-center justify-center">
				<LoaderCircle class="text-muted-foreground h-12 w-12 animate-spin" />
			</div>
		{:else if services.length === 0}
			<div class="flex h-full w-full items-center justify-center">
				<div class="flex flex-col items-center gap-1 text-center">
					<h3 class="text-2xl font-bold tracking-tight">Je hebt geen diensten</h3>
					<p class="text-muted-foreground mb-5 text-sm">
						Voeg diensten toe om ze te verkopen aan je klanten.
					</p>
					<Button
						onclick={() => {
							resetForm();
							formState.isSheetOpen = true;
						}}
					>
						<Plus /> Dienst toevoegen
					</Button>
				</div>
			</div>
		{/if}
	</Card.Content>
{/if}

<Sheet.Root bind:open={formState.isSheetOpen}>
	<Sheet.Content side="right" class="w-full max-w-full sm:w-125">
		<div>
			<Sheet.Header>
				<Sheet.Title>
					{formState.editingId ? 'Dienst bijwerken' : 'Dienst toevoegen'}
				</Sheet.Title>
			</Sheet.Header>
			<ScrollArea class="h-[calc(100vh-56px-7rem)] max-w-full rounded-md px-3">
				{#each sliderContent.items as item}
					<button
						class="min-w-max-content relative mt-4 mr-4 cursor-pointer rounded-md"
						onclick={() => (sliderContent.active = item.label)}
					>
						<h3
							class="text-md text-muted-foreground"
							class:active={item.label === sliderContent.active}
							class:text-foreground={item.label === sliderContent.active}
						>
							{item.label}
						</h3>
					</button>
				{/each}
				<Separator class="mb-4" />

				<div class="grid gap-4 py-4">
					{#if sliderContent.active === 'Details'}
						<SettingsInput
							title="Naam"
							type="input"
							class="w-full"
							required
							bind:value={formState.name}
						/>

						<div>
							<h3 class="text-md font-semibold">Aangewezen medewerkers</h3>
							<Select.Root
								type="multiple"
								bind:value={formState.assignEmployees}
								bind:open={formState.assignEmployeesOpen}
							>
								<Select.Trigger class="h-auto min-h-10 w-full px-3 py-1.5">
									<div class="flex flex-wrap gap-2">
										{#if formState.assignEmployees.length > 0}
											{#each formState.assignEmployees as option}
												<Badge
													variant="outline"
													class="flex items-center gap-1 px-2 py-0.5 text-xs font-normal"
													onclick={async (e) => {
														e.stopPropagation();
														await tick();
														formState.assignEmployees = formState.assignEmployees.filter(
															(item) => item !== option
														);
													}}
												>
													<Plus class="rotate-45" size="13" />
													<span class="max-w-32 truncate">
														{activeBranch?.members.find((m) => m.id === option)?.user.name ||
															option}
													</span>
												</Badge>
											{/each}
										{:else}
											<span class="text-muted-foreground">Selecteer...</span>
										{/if}
									</div>
								</Select.Trigger>
								<Select.Content>
									{#each activeBranch?.members || [] as member}
										<Select.Item value={member.id}>{member.user.name}</Select.Item>
									{/each}
								</Select.Content>
							</Select.Root>
						</div>
					{:else}
						<div>
							<Label for="duration" class="text-md font-semibold">Duur</Label>
							<Input
								class="mt-1 w-full"
								id="duration"
								bind:value={formState.duration}
								oninput={(e) => {
									formState.duration = formatDuration(
										formState.duration,
										(e as any).inputType?.includes('delete')
									);
								}}
							/>
						</div>
						<div>
							<Label for="price" class="text-md font-semibold">
								{formState.schedulePriceChange ? 'Nieuwe prijs' : 'Prijs'}
							</Label>
							<div class="relative mt-1">
								<Input
									id="price"
									class="peer ps-6 pe-12"
									placeholder="0.00"
									bind:value={formState.price}
									oninput={() => (formState.price = formatPrice(formState.price))}
								/>
								<span
									class="text-muted-foreground pointer-events-none absolute inset-y-0 start-0 flex items-center justify-center ps-3 text-sm"
									>€</span
								>
							</div>
							{#if formState.schedulePriceChange}
								<p class="text-muted-foreground mt-1 text-xs">
									Huidige prijs: {formatCurrency(parsePrice(formState.basePrice))}
								</p>
							{/if}
						</div>
						{#if formState.editingId}
							<div class="flex items-start gap-2">
								<Checkbox
									id="schedulePriceChange"
									bind:checked={formState.schedulePriceChange}
									onCheckedChange={(checked) => toggleSchedulePrice(checked === true)}
								/>
								<Label for="schedulePriceChange" class="text-sm leading-5 font-normal">
									Prijs wijzigen vanaf een datum (indien aangevinkt, kan de ingangsdatum
									worden ingesteld)
								</Label>
							</div>
							{#if formState.schedulePriceChange}
								<div>
									<Label for="pendingPriceEffectiveAt" class="text-md font-semibold"
										>Ingangsdatum</Label
									>
									<Input
										class="mt-1"
										id="pendingPriceEffectiveAt"
										type="date"
										bind:value={formState.pendingPriceEffectiveAt}
									/>
									<p class="text-muted-foreground mt-1 text-xs">
										De nieuwe prijs geldt voor nieuwe boekingen met een afspraak op of na
										deze datum.
									</p>
								</div>
							{/if}
						{/if}
					{/if}
				</div>
			</ScrollArea>
		</div>
		<Sheet.Footer>
			<Button disabled={formState.isSaving} onclick={handleSave}>
				{formState.editingId ? 'Bijwerken' : 'Dienst toevoegen'}
			</Button>
		</Sheet.Footer>
	</Sheet.Content>
</Sheet.Root>

<style>
	.active {
		color: hsl(var(--foreground));
	}
	.active::before {
		content: '';
		position: absolute;
		left: 0;
		bottom: 0;
		width: 100%;
		height: 1px;
		background-color: hsl(var(--secondary));
	}
	:global(#dnd-action-dragged-el),
	:global(#dnd-action-dragged-el *) {
		border: none;
		outline: none;
	}
</style>
