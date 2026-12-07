<script lang="ts">
	import { bookingStatusLabels } from '$lib/labels';
	import { getBranchesContext } from '$lib/context/branches-context';
	import InfoCard from '$lib/components/InfoCard.svelte';
	import { buttonVariants } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card/index';
	import { Skeleton } from '$lib/components/ui/skeleton/index.js';

	import { onMount } from 'svelte';

	import { RangeCalendar } from '$lib/components/ui/range-calendar/index.js';
	import * as Popover from '$lib/components/ui/popover/index';
	import * as Collapsible from '$lib/components/ui/collapsible/index';
	import * as Select from '$lib/components/ui/select';
	import { bookingStatusIcons, bookingStatusColors, type BookingStatus } from '$lib/booking-status';
	import { cn } from '$lib/utils';
	import { DateFormatter, getLocalTimeZone, today } from '@internationalized/date';
	// Import DateValue and DateRange from bits-ui instead to ensure type compatibility
	import { trpcQuery } from '$lib/trpc.js';
	import CalendarDays from '@solar-icons/svelte/linear/calendar';
	import CalendarIcon from '@solar-icons/svelte/linear/calendar';
	import DollarSign from '@solar-icons/svelte/linear/dollar';
	import UserRoundPlus from '@solar-icons/svelte/linear/user-plus-rounded';
	import UsersRound from '@solar-icons/svelte/linear/users-group-rounded';
	import PhoneIcon from '@solar-icons/svelte/linear/phone';
	import UserIcon from '@solar-icons/svelte/linear/user-rounded';
	import ChevronDown from '@solar-icons/svelte/linear/alt-arrow-down';
	import type { DateRange } from 'bits-ui';

	// Set default date range to last 30 days
	const todayDate = today(getLocalTimeZone());
	const thirtyDaysAgo = todayDate.subtract({ days: 29 }); // 29 days ago + today = 30 days total

	let selectedDates: DateRange = $state({
		start: thirtyDaysAgo,
		end: todayDate
	});
	let selectedDatesRange: DateRange & { open: boolean } = $state({
		start: undefined,
		end: undefined,
		open: false
	});

	// Preset date ranges
	const presetRanges = [
		{
			label: 'Laatste 7 dagen',
			getValue: () => ({
				start: todayDate.subtract({ days: 6 }),
				end: todayDate
			})
		},
		{
			label: 'Laatste 30 dagen',
			getValue: () => ({
				start: todayDate.subtract({ days: 29 }),
				end: todayDate
			})
		},
		{
			label: 'Laatste 3 maanden',
			getValue: () => ({
				start: todayDate.subtract({ months: 3 }),
				end: todayDate
			})
		},
		{
			label: 'Laatste 6 maanden',
			getValue: () => ({
				start: todayDate.subtract({ months: 6 }),
				end: todayDate
			})
		},
		{
			label: 'Laatste jaar',
			getValue: () => ({
				start: todayDate.subtract({ years: 1 }),
				end: todayDate
			})
		},
		{
			label: 'Alle tijd',
			getValue: () => {
				let startDate = todayDate.subtract({ years: 10 }); // Fallback

				if (activeBranch?.createdAt) {
					try {
						const branchCreatedAt = new Date(activeBranch.createdAt);
						// Convert to CalendarDate using the same timezone
						const createdAtCalendarDate = today(getLocalTimeZone()).set({
							year: branchCreatedAt.getFullYear(),
							month: branchCreatedAt.getMonth() + 1, // Month is 0-indexed in JS Date
							day: branchCreatedAt.getDate()
						});
						startDate = createdAtCalendarDate;
					} catch (error) {
						console.warn('Could not parse branch createdAt date, using fallback');
					}
				}

				return {
					start: startDate,
					end: todayDate
				};
			}
		}
	];

	// Function to apply preset date range
	const applyPresetRange = async (preset: (typeof presetRanges)[0]) => {
		const range = preset.getValue();
		selectedDates = range;
		// Clear the calendar range to prevent conflicts
		selectedDatesRange = {
			start: undefined,
			end: undefined,
			open: false
		};
	};

	// Function to check if a preset is currently selected
	const isPresetSelected = (preset: (typeof presetRanges)[0]) => {
		if (!selectedDates.start || !selectedDates.end) return false;
		const range = preset.getValue();
		return (
			selectedDates.start.toString() === range.start.toString() &&
			selectedDates.end.toString() === range.end.toString()
		);
	};

	// Function to get the current selection label
	const getSelectionLabel = () => {
		if (!selectedDates.start || !selectedDates.end) {
			return 'Kies een datumbereik';
		}

		// Check if current selection matches any preset
		for (const preset of presetRanges) {
			if (isPresetSelected(preset)) {
				return preset.label;
			}
		}

		// If no preset matches, show the date range
		return `${df.format(selectedDates.start.toDate(getLocalTimeZone()))} - ${df.format(selectedDates.end.toDate(getLocalTimeZone()))}`;
	};
	let { data } = $props();
	const branchesState = getBranchesContext();
	let { session } = $derived(data);
	const df = new DateFormatter('en-US', {
		dateStyle: 'long'
	});

	// Chart metric selection. Multiple series may be selected and overlaid.
	type ChartMetric = 'bookings' | 'revenue' | 'customers' | 'newCustomers';
	let selectedMetrics = $state<ChartMetric[]>(['bookings', 'revenue', 'customers', 'newCustomers']);
	let hoveredMetric = $state<ChartMetric | null>(null);
	const metricOptions = [
		{ key: 'bookings', label: 'Afspraken', color: '#3b82f6' },
		{ key: 'revenue', label: 'Omzet', color: '#22c55e' },
		{ key: 'customers', label: 'Klanten', color: '#f97316' },
		{ key: 'newCustomers', label: 'Nieuwe klanten', color: '#a855f7' }
	] as const;

	function toggleMetric(metric: ChartMetric) {
		if (selectedMetrics.includes(metric)) {
			if (selectedMetrics.length === 1) return;
			selectedMetrics = selectedMetrics.filter((item) => item !== metric);
		} else {
			selectedMetrics = [...selectedMetrics, metric];
		}
	}

	const statusTypes = ['CONFIRMED', 'PENDING', 'CANCELLED', 'COMPLETED'];

	// Subtle accent bar colors per appointment type (service). Reuses the
	// existing category palette so it shifts with the app theme.
	const appointmentTypeBars = [
		'bg-[var(--color-category-hair-active)]',
		'bg-[var(--color-category-beard-active)]',
		'bg-[var(--color-category-styling-active)]',
		'bg-[var(--color-category-treatment-active)]',
		'bg-[var(--color-category-combo-active)]'
	];
	const appointmentTypeBar = (type: string) => {
		let hash = 0;
		for (let i = 0; i < type.length; i++) {
			hash = (hash * 31 + type.charCodeAt(i)) >>> 0;
		}
		return appointmentTypeBars[hash % appointmentTypeBars.length];
	};

	const activeBranch = $derived(branchesState.activeBranch);
	let dashboardStatsQuery = $derived(
		trpcQuery.v2.authenticated.dashboard.getDashboardStats.createQuery(
			{
				organizationId: activeBranch?.id,
				startDate: selectedDates.start?.toString(),
				endDate: selectedDates.end?.toString()
			},
			{
				enabled: !!activeBranch
			}
		)
	);
	const stats = $derived(dashboardStatsQuery.data?.stats);
	let cards = $derived([
		{
			name: 'Afspraken',
			title:
				stats?.appointments?.current !== undefined ? String(stats.appointments.current) : '+00',
			description: `${stats?.appointments?.change !== undefined ? (stats.appointments.change >= 0 ? '+' : '') + String(stats.appointments.change) : '+00'}% t.o.v. vorige periode`,
			icon: CalendarDays,
			trend:
				stats?.appointments?.change !== undefined ? Number(stats.appointments.change) : undefined
		},
		{
			name: 'Omzet',
			title:
				stats?.revenue?.current !== undefined
					? `€ ${Number(stats.revenue.current).toLocaleString('nl-NL')}`
					: '€ 0.000',
			description: `${stats?.revenue?.change !== undefined ? (stats?.revenue.change >= 0 ? '+' : '') + String(stats?.revenue.change) : '+00'}% t.o.v. vorige periode`,
			icon: DollarSign,
			trend: stats?.revenue?.change !== undefined ? Number(stats.revenue.change) : undefined
		},
		{
			name: 'Klanten',
			title: stats?.customers?.current !== undefined ? String(stats?.customers.current) : '+00',
			description: `${stats?.customers?.change !== undefined ? (stats?.customers.change >= 0 ? '+' : '') + String(stats?.customers.change) : '+00'}% t.o.v. vorige periode`,
			icon: UsersRound,
			trend: stats?.customers?.change !== undefined ? Number(stats.customers.change) : undefined
		},
		{
			name: 'Nieuwe Klanten',
			title:
				stats?.newCustomers?.current !== undefined ? String(stats?.newCustomers.current) : '+00',
			description: `${stats?.newCustomers?.change !== undefined ? (stats?.newCustomers.change >= 0 ? '+' : '') + String(stats?.newCustomers.change) : '+00'}% t.o.v. vorige periode`,
			icon: UserRoundPlus,
			trend:
				stats?.newCustomers?.change !== undefined ? Number(stats.newCustomers.change) : undefined
		}
	]);

	const chart = $derived(dashboardStatsQuery.data?.chartData);

	let pieChartData = $derived([
		{
			label: 'Nieuw',
			value: chart?.customerTypes.new ?? 0,
			fill: '#3b82f6'
		},
		{
			label: 'Terugkerend',
			value: chart?.customerTypes.returning ?? 0,
			fill: '#22c55e'
		}
	]);

	/* @ts-ignore */
	let DashboardChart: any = $state(null);
	/* @ts-ignore */
	let CustomerDonutChart: any = $state(null);

	onMount(async () => {
		const [dashboardModule, donutModule] = await Promise.all([
			import('$lib/components/DashboardChart.svelte'),
			import('$lib/components/CustomerDonutChart.svelte')
		]);
		DashboardChart = dashboardModule.default;
		CustomerDonutChart = donutModule.default;
	});

	const upsertCalendarItem = trpcQuery.v1.authenticated.calendar.upsertCalendarItem.createMutation({
		mutationKey: ['upsertCalendarItem'],
		onSettled: () => {
			data.queryClient.invalidateQueries({
				queryKey: ['getUpcomingAppointments', activeBranch?.id]
			});
		}
	});

	let upcomingAppointmentsQuery = $derived(
		trpcQuery.v1.authenticated.dashboard.getUpcomingAppointments.createQuery(
			{
				organizationId: activeBranch?.id
			},
			{
				refetchInterval: 30000,
				refetchOnWindowFocus: true,
				queryKey: ['getUpcomingAppointments', activeBranch?.id],
				enabled: !!activeBranch
				// Only refetch if the active branch is set
			}
		)
	);
	const appointments = $derived(
		upcomingAppointmentsQuery.data?.appointments.sort((a: any, b: any) => {
			const dateA = new Date(a.localStartTime || a.startTime);
			const dateB = new Date(b.localStartTime || b.startTime);

			// First sort by date
			const dateDiff = dateA.getTime() - dateB.getTime();
			if (dateDiff !== 0) return dateDiff;

			// If dates are equal, sort by customer name (case-insensitive)
			const nameA = (a.customer?.name || '').toLowerCase();
			const nameB = (b.customer?.name || '').toLowerCase();
			return nameA.localeCompare(nameB);
		}) || []
	);
	let upcomingAppointments = $derived(
		appointments.map((appointment: any) => {
			const serviceName = appointment.booking?.service?.name || appointment.title || 'Afspraak';
			const servicePrice =
				typeof appointment.booking?.service?.price === 'number'
					? appointment.booking.service.price
					: null;
			const startDate = appointment.localStartTime ? new Date(appointment.localStartTime) : null;
			const dayLabelRaw = startDate
				? new Intl.DateTimeFormat('nl-NL', { weekday: 'long' }).format(startDate)
				: 'Onbekend';

			return {
				id: appointment.id, // Add the calendar item ID for updates
				date: startDate
					? startDate.toLocaleDateString('nl-NL', {
							year: 'numeric',
							month: 'long',
							day: 'numeric'
						})
					: 'Onbekende datum',
				dateKey: startDate
					? `${startDate.getFullYear()}-${String(startDate.getMonth() + 1).padStart(2, '0')}-${String(startDate.getDate()).padStart(2, '0')}`
					: 'onbekend',
				dayLabel: dayLabelRaw.charAt(0).toUpperCase() + dayLabelRaw.slice(1),
				time: startDate
					? startDate.toLocaleTimeString('nl-NL', {
							hour: '2-digit',
							minute: '2-digit'
						})
					: 'Onbekende tijd',
				duration:
					appointment.localEndTime && appointment.localStartTime
						? `${Math.round((new Date(appointment.localEndTime).getTime() - new Date(appointment.localStartTime).getTime()) / (1000 * 60))} min`
						: '30 min',
				assigned: {
					id: appointment.member?.id || '1',
					name: appointment.member?.user?.name || 'Medewerker',
					image: appointment.member?.user?.image || ''
				},
				type: serviceName,
				price: {
					amount: servicePrice,
					currency: 'EUR'
				},
				priceLabel:
					typeof servicePrice === 'number'
						? servicePrice.toLocaleString('nl-NL', {
								minimumFractionDigits: 2,
								maximumFractionDigits: 2
							})
						: 'Onbekend',
				status: appointment.booking?.status || 'PENDING',
				value: appointment.booking?.status || 'PENDING',
				customer: {
					name: appointment.customer?.name || 'Onbekende klant',
					email: appointment.customer?.email || 'Geen email',
					phone: appointment.customer?.phone || 'Geen telefoonnummer'
				},
				// Store original appointment data for updates
				originalAppointment: appointment,
				// Loading state for individual appointments
				isUpdating: false
			};
		})
	);

	// Collapse state for the per-day appointment groups.
	let collapsedDays = $state<Record<string, boolean>>({});

	const todayKey = todayDate.toString();
	const tomorrowKey = todayDate.add({ days: 1 }).toString();

	// Group the upcoming appointments per day so each day gets its own header.
	let appointmentGroups = $derived.by(() => {
		const groups: {
			key: string;
			dayLabel: string;
			dateLabel: string;
			relativeLabel: string | null;
			items: typeof upcomingAppointments;
		}[] = [];

		for (const item of upcomingAppointments) {
			let group = groups.find((candidate) => candidate.key === item.dateKey);
			if (!group) {
				group = {
					key: item.dateKey,
					dayLabel: item.dayLabel,
					dateLabel: item.date,
					relativeLabel:
						item.dateKey === todayKey ? 'Vandaag' : item.dateKey === tomorrowKey ? 'Morgen' : null,
					items: []
				};
				groups.push(group);
			}
			group.items.push(item);
		}

		return groups;
	});

	$effect(() => {
		// Only update selectedDates from calendar if both start and end are defined
		// and the calendar range is different from the current selection
		if (
			selectedDatesRange.start &&
			selectedDatesRange.end &&
			(selectedDatesRange.start !== selectedDates.start ||
				selectedDatesRange.end !== selectedDates.end)
		) {
			console.log('updated from calendar');
			selectedDates.start = selectedDatesRange.start;
			selectedDates.end = selectedDatesRange.end;
			selectedDatesRange.open = false;
		}
	});

	// Function to update appointment status
	async function updateAppointmentStatus(appointmentItem: any, newStatus: string) {
		if (!activeBranch) return;

		// Store original status for rollback
		const originalStatus = appointmentItem.status;

		// Set loading state for this specific appointment
		appointmentItem.isUpdating = true;

		try {
			const originalAppointment = appointmentItem.originalAppointment;

			// Update the calendar item with the new status
			await upsertCalendarItem.mutateAsync({
				id: appointmentItem.id,
				type: 'BOOKING',
				organizationId: activeBranch.id,
				title: originalAppointment.title || 'Afspraak',
				startTime: new Date(originalAppointment.startTime),
				endTime: new Date(originalAppointment.endTime),
				notes: originalAppointment.notes || '',
				status: newStatus
			});

			// Update the local state
			appointmentItem.status = newStatus;
			appointmentItem.value = newStatus;

			// Update the original appointment status for future reference
			if (appointmentItem.originalAppointment.booking) {
				appointmentItem.originalAppointment.booking.status = newStatus;
			}
		} catch (error) {
			console.error('Failed to update appointment status:', error);
			// Revert the status change in case of error
			appointmentItem.status = originalStatus;
			appointmentItem.value = originalStatus;

			// Show error message to user (you can implement a toast notification here)
			alert('Er ging iets mis bij het bijwerken van de afspraak. Probeer het opnieuw.');
		} finally {
			// Remove loading state
			appointmentItem.isUpdating = false;
		}
	}
</script>

<div class="flex flex-col items-start justify-between gap-2 md:flex-row md:items-end">
	<div>
		<h1 class="mt-5 text-3xl font-semibold">
			Hallo {session?.user?.name} <span class="hand text-5xl">👋</span>
		</h1>
		{#if !dashboardStatsQuery.isSuccess}
			<Skeleton class="mt-2 h-6 w-100 rounded-md" />
		{:else}
			<p class="text-muted-foreground mt-2">
				je hebt {dashboardStatsQuery.data?.stats.appointments.current} afspraken en
				{dashboardStatsQuery.data?.stats.customers.current} klanten in de geselecteerde periode.
				{#if selectedDates.start && selectedDates.end}
					({df.format(selectedDates.start.toDate(getLocalTimeZone()))} - {df.format(
						selectedDates.end.toDate(getLocalTimeZone())
					)})
				{/if}
			</p>
		{/if}
	</div>

	<Popover.Root bind:open={selectedDatesRange.open}>
		<Popover.Trigger
			class={cn(
				buttonVariants({
					variant: 'outline',
					class: 'w-full max-w-full justify-start text-left font-normal md:w-[286.4px]'
				})
			)}
		>
			<CalendarIcon />
			{getSelectionLabel()}
		</Popover.Trigger>
		<Popover.Content class="w-fit p-0" align="end" side="bottom">
			<div class="flex">
				<!-- Preset buttons -->
				<div class="flex w-48 flex-col border-r p-3">
					<div class="text-muted-foreground mb-2 text-sm font-medium">Snelle selectie</div>
					<div class="space-y-1">
						{#each presetRanges as preset}
							<button
								class="w-full rounded-sm px-2 py-1.5 text-left text-sm transition-colors {isPresetSelected(
									preset
								)
									? 'bg-secondary text-secondary-foreground font-medium'
									: 'hover:bg-muted'}"
								onclick={() => applyPresetRange(preset)}
							>
								{preset.label}
							</button>
						{/each}
					</div>
				</div>
				<!-- Calendar -->
				<div class="p-0">
					<RangeCalendar locale="nl" bind:value={selectedDatesRange} numberOfMonths={2} />
				</div>
			</div>
		</Popover.Content>
	</Popover.Root>
</div>
<div class="mt-4 flex flex-wrap gap-4">
	{#each cards as item}
		<InfoCard
			{...item}
			loading={!dashboardStatsQuery.isSuccess}
			class="w-full grow md:w-1/4 lg:w-1/5"
		/>
	{/each}
</div>

<div class="grid grid-cols-3 gap-4">
	<div class="col-span-3 h-full lg:col-span-2">
		<Card.Root class="mt-4 overflow-hidden">
			<Card.Header class="flex flex-col gap-2 pb-3 sm:flex-row sm:items-center sm:justify-between">
				<Card.Title>Grafieken</Card.Title>
				<div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
					{#each metricOptions as option}
						{@const isActive = selectedMetrics.includes(option.key)}
						{@const isHighlighted = isActive || hoveredMetric === option.key}
						<button
							type="button"
							aria-pressed={isActive}
							class={cn(
								'flex cursor-pointer items-center gap-1.5 transition-opacity',
								isHighlighted
									? 'text-foreground opacity-100'
									: 'text-muted-foreground opacity-50 hover:opacity-80'
							)}
							onclick={() => toggleMetric(option.key)}
							onmouseenter={() => (hoveredMetric = option.key)}
							onmouseleave={() => (hoveredMetric = null)}
							onfocus={() => (hoveredMetric = option.key)}
							onblur={() => (hoveredMetric = null)}
						>
							<span
								class="h-0.5 w-4 rounded-full"
								style={`background-color: ${isHighlighted ? option.color : 'currentColor'}`}
							></span>
							{option.label}
						</button>
					{/each}
				</div>
			</Card.Header>
			<Card.Content class="px-2 pt-0 pb-4">
				<div class="w-full">
					{#if !dashboardStatsQuery.isSuccess || !DashboardChart || !chart}
						<Skeleton class="h-72 w-full sm:h-80" />
					{:else}
						<DashboardChart
							data={chart}
							metrics={selectedMetrics}
							timeZone={dashboardStatsQuery.data?.timeZone}
						/>
					{/if}
				</div>
			</Card.Content>
		</Card.Root>
	</div>
	<div class="col-span-3 h-full min-h-87.5 lg:col-span-1">
		<Card.Root class="mt-4 h-full overflow-hidden">
			<Card.Header>
				<Card.Title>Klanten</Card.Title>
			</Card.Header>
			<Card.Content class="flex h-full items-center justify-center pt-0">
				{#if !dashboardStatsQuery.isSuccess || !CustomerDonutChart}
					<div class="flex h-full w-full flex-col items-center justify-center gap-4">
						<Skeleton class="h-50 w-50 rounded-full" />
						<div class="flex gap-4">
							<Skeleton class="h-4 w-15 rounded-md" />
							<Skeleton class="h-4 w-20 rounded-md" />
						</div>
					</div>
				{:else}
					<div class="w-full px-4 pb-4">
						<CustomerDonutChart data={pieChartData} />
					</div>
				{/if}
			</Card.Content>
		</Card.Root>
	</div>
</div>

<div class="mt-8 flex flex-col gap-3">
	<div class="flex flex-wrap items-end justify-between gap-2">
		<div>
			<h2 class="text-lg font-semibold">Aankomende afspraken</h2>
			<p class="text-muted-foreground text-sm">Vandaag en morgen</p>
		</div>
		{#if upcomingAppointmentsQuery.isSuccess}
			<span class="text-muted-foreground text-sm">
				{upcomingAppointments.length} gepland
			</span>
		{/if}
	</div>

	{#if !upcomingAppointmentsQuery.isSuccess}
		<!-- Skeleton loading for appointments -->
		<div class="bg-card overflow-hidden rounded-lg border">
			{#each Array(2) as _, i}
				<div class={i > 0 ? 'border-t' : ''}>
					<div class="bg-muted/50 flex items-center justify-between border-b px-4 py-2.5">
						<Skeleton class="h-5 w-32 rounded-md" />
						<Skeleton class="h-5 w-40 rounded-md" />
					</div>
					{#each Array(2) as _}
						<div class="px-4 py-3 pl-5">
							<div class="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
								<div class="space-y-2">
									<Skeleton class="h-4 w-24 rounded-md" />
									<Skeleton class="h-4 w-40 rounded-md" />
								</div>
								<div class="space-y-2">
									<Skeleton class="h-4 w-50 rounded-md" />
									<Skeleton class="h-3 w-35 rounded-md" />
								</div>
								<div class="flex items-center gap-3">
									<Skeleton class="h-8 w-28 rounded-md" />
									<Skeleton class="h-8 w-24 rounded-md" />
								</div>
							</div>
						</div>
					{/each}
				</div>
			{/each}
		</div>
	{:else if appointmentGroups.length > 0}
		<!-- One connected calendar block, split per day -->
		<div class="bg-card overflow-hidden rounded-lg border">
			{#each appointmentGroups as group (group.key)}
				<Collapsible.Root
					open={!collapsedDays[group.key]}
					onOpenChange={(open) => (collapsedDays[group.key] = !open)}
					class="border-t first:border-t-0"
				>
					<!-- Day header row, part of the calendar block -->
					<Collapsible.Trigger
						class="hover:bg-muted/60 bg-muted/50 flex w-full flex-col gap-1 px-4 py-2.5 text-left transition-colors sm:flex-row sm:items-center sm:justify-between sm:gap-3"
					>
						<div class="flex w-full items-center justify-between gap-2 sm:w-auto sm:justify-start">
							<div class="flex min-w-0 items-center gap-2">
								<span class="text-base font-semibold">{group.dayLabel}</span>
								{#if group.relativeLabel}
									<span
										class="bg-primary/10 text-primary rounded-full px-2 py-0.5 text-[11px] font-semibold"
									>
										{group.relativeLabel}
									</span>
								{/if}
							</div>
							<ChevronDown
								class={cn(
									'text-muted-foreground size-4 shrink-0 transition-transform duration-200 sm:hidden',
									collapsedDays[group.key] && '-rotate-90'
								)}
							/>
						</div>
						<div
							class="flex w-full items-center justify-between gap-3 sm:w-auto sm:shrink-0 sm:justify-end"
						>
							<span class="text-muted-foreground text-xs font-medium">
								{group.items.length}
								{group.items.length === 1 ? 'afspraak' : 'afspraken'}
							</span>
							<span
								class="text-muted-foreground sm:text-foreground text-sm font-medium sm:font-semibold"
							>
								{group.dateLabel}
							</span>
							<ChevronDown
								class={cn(
									'text-muted-foreground hidden size-4 shrink-0 transition-transform duration-200 sm:block',
									collapsedDays[group.key] && '-rotate-90'
								)}
							/>
						</div>
					</Collapsible.Trigger>

					<Collapsible.Content>
						<div class="divide-y border-t">
							{#each group.items as item (item.id)}
								<div class="group/item hover:bg-muted/40 relative transition-colors">
									<span
										class={cn('absolute inset-y-0 left-0 w-1', appointmentTypeBar(item.type))}
										aria-hidden="true"
									></span>
									<div
										class="grid gap-2 px-4 py-2.5 pl-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)_auto] lg:items-center lg:gap-6"
									>
										<div class="min-w-0">
											<p class="text-muted-foreground text-sm tabular-nums">
												{item.time}
												<span class="text-[11px]">· {item.duration}</span>
											</p>
											<p class="mt-0.5 truncate text-[15px] leading-tight font-medium">
												{item.type}
											</p>
										</div>

										<div class="min-w-0">
											<p class="truncate text-[15px] leading-tight font-medium">
												{item.customer.name}
											</p>
											<p
												class="text-muted-foreground mt-0.5 flex flex-wrap items-center gap-x-2 text-xs"
											>
												<span class="inline-flex items-center gap-1">
													<PhoneIcon class="size-3.5 shrink-0" />
													{item.customer.phone}
												</span>
												<span class="text-border">·</span>
												<span class="truncate">{item.customer.email}</span>
											</p>
										</div>

										<div class="flex flex-wrap items-center gap-x-4 gap-y-2 lg:justify-end">
											<span class="text-muted-foreground inline-flex items-center gap-1.5 text-sm">
												<UserIcon class="size-4 shrink-0" />
												<span class="max-w-32 truncate">{item.assigned.name}</span>
											</span>
											<span class="text-sm font-medium tabular-nums">€ {item.priceLabel}</span>
											<div class="min-w-28">
												<Select.Root
													type="single"
													disabled={item.isUpdating}
													onValueChange={(value) => {
														if (value && value !== item.status) {
															updateAppointmentStatus(item, value);
														}
													}}
												>
													<Select.Trigger
														size="sm"
														class="w-full min-w-25"
														disabled={item.isUpdating}
													>
														{@const StatusIcon = bookingStatusIcons[item.status as BookingStatus]}
														<span class="text-foreground inline-flex items-center gap-1.5">
															{#if item.isUpdating}
																Bezig met bijwerken...
															{:else}
																<StatusIcon
																	size="14"
																	class={bookingStatusColors[item.status as BookingStatus]}
																/>
																{bookingStatusLabels[
																	item.status as keyof typeof bookingStatusLabels
																]}
															{/if}
														</span>
													</Select.Trigger>
													<Select.Content>
														{#each statusTypes as status}
															{@const StatusIcon = bookingStatusIcons[status as BookingStatus]}
															<Select.Item value={status}>
																<span class="inline-flex items-center gap-1.5">
																	<StatusIcon
																		size="14"
																		class={bookingStatusColors[status as BookingStatus]}
																	/>
																	{bookingStatusLabels[status as keyof typeof bookingStatusLabels]}
																</span>
															</Select.Item>
														{/each}
													</Select.Content>
												</Select.Root>
											</div>
										</div>
									</div>
								</div>
							{/each}
						</div>
					</Collapsible.Content>
				</Collapsible.Root>
			{/each}
		</div>
	{:else}
		<Card.Root>
			<Card.Content>
				<div class="flex h-40 flex-col items-center justify-center">
					<CalendarDays class="text-muted-foreground mb-4 h-12 w-12" />
					<p class="text-foreground text-lg font-medium">Geen afspraken voor vandaag en morgen</p>
					<p class="text-muted-foreground max-w-md text-center text-sm">
						Er zijn momenteel geen afspraken gepland voor vandaag en morgen. Probeer het later
						opnieuw.
					</p>
				</div>
			</Card.Content>
		</Card.Root>
	{/if}
</div>

<style>
	@keyframes wave {
		0% {
			transform: rotate(0deg);
		}
		5% {
			transform: rotate(14deg);
		}
		10% {
			transform: rotate(-8deg);
		}
		15% {
			transform: rotate(14deg);
		}
		20% {
			transform: rotate(-4deg);
		}
		25% {
			transform: rotate(10deg);
		}
		30% {
			transform: rotate(0deg);
		}
		100% {
			transform: rotate(0deg);
		}
	}

	.hand {
		display: inline-block;
		animation: wave 8s infinite;
		transform-origin: 70% 70%;
	}
</style>
