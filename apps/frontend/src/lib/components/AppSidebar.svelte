<script lang="ts">
	import { pageLabels } from '$lib/labels';
	import { getBranchesContext } from '$lib/context/branches-context';
	import * as Sidebar from '$lib/components/ui/sidebar/index.js';
	import { useSidebar } from '$lib/components/ui/sidebar/index.js';
	import House from '@solar-icons/svelte/bold-duotone/house';
	import Calendar from '@solar-icons/svelte/bold-duotone/calendar';
	import Settings from '@solar-icons/svelte/bold-duotone/settings';
	import DuotoneSettings from '@solar-icons/svelte/bold-duotone/settings';
	import ChevronsUpDown from '@solar-icons/svelte/linear/chevrons-up-down';
	import LogOut from '@solar-icons/svelte/linear/logout';
	import Landmark from '@solar-icons/svelte/bold-duotone/bank';
	import LandmarkLinear from '@solar-icons/svelte/linear/bank';
	import Scissors from '@solar-icons/svelte/bold-duotone/scissors';
	import ShoppingCart from '@solar-icons/svelte/bold-duotone/cart-large-2';
	import UsersRound from '@solar-icons/svelte/bold-duotone/users-group-rounded';
	import PlusLinear from '@solar-icons/svelte/linear/add';
	import Check from '@solar-icons/svelte/linear/check';
	import BellDot from '@solar-icons/svelte/bold-duotone/bell';
	import Undo2 from '@solar-icons/svelte/bold-duotone/undo-left';
	import SettingsLinear from '@solar-icons/svelte/linear/settings';
	import MinusLinear from '@solar-icons/svelte/linear/minus';
	import * as Avatar from '$lib/components/ui/avatar/index.js';
	import * as Tooltip from '$lib/components/ui/tooltip/index.js';
	import * as DropdownMenu from '$lib/components/ui/dropdown-menu/index.js';
	import { goto, preloadData } from '$app/navigation';
	import { onMount } from 'svelte';
	import { organization, signOut } from '$lib/auth-client';
	import { trpc } from '$lib/trpc';
	import { Skeleton } from './ui/skeleton/index';
	import {
		type BranchesType,
		type SessionUserType,
		BranchesState,
		SessionUserState
	} from '$lib/runes.svelte';
	import { onboardingStepPath } from '$lib/onboarding';
	import { page } from '$app/state';
	import * as Collapsible from '$lib/components/ui/collapsible';
	import { cn } from '$lib/utils';
	import { env } from '$env/dynamic/public';
	import Rocket from '@solar-icons/svelte/bold-duotone/rocket';
	import PricingDialog from '$lib/components/PricingDialog.svelte';
	import { Debounced, useDebounce } from 'runed';
	let accountSettings = $state(false);
	let upgradeOpen = $state(false);
	let pricingOpen = $state(false);
	const debouncedUpgradeOpen = useDebounce(() => {
		upgradeOpen = false;
	}, 200);

	function openUpgrade() {
		debouncedUpgradeOpen.cancel(); // Annuleert eventuele lopende sluit-timer
		upgradeOpen = true;
	}

	function closeUpgrade() {
		debouncedUpgradeOpen();
	}

	let {
		open = $bindable(false),
		data
	}: {
		open?: boolean;
		data: {
			session: SessionUserType;
			branches: BranchesType;
			sessionState: SessionUserState;
			branchesState: BranchesState;
		};
	} = $props();

	const branchesState = getBranchesContext();
	// Read through BranchesState so switching branches updates the UI reactively.
	const branches = $derived(branchesState.value.branches);
	const activeBranch = $derived(branches.find((branch) => branch.active));
	const appVersion = __APP_VERSION__;

	// Free trial countdown (28 days from account creation).
	const TRIAL_DAYS = 28;
	let now = $state(Date.now());
	const trialDaysLeft = $derived.by(() => {
		const createdAt = data.session?.user?.createdAt;
		if (!createdAt) return TRIAL_DAYS;
		const elapsedDays = Math.floor((now - new Date(createdAt).getTime()) / 86_400_000);
		return Math.max(0, TRIAL_DAYS - elapsedDays);
	});

	onMount(() => {
		const interval = setInterval(() => (now = Date.now()), 60 * 60 * 1000);
		return () => clearInterval(interval);
	});

	// Menu items.
	const items = {
		default: {
			top: [
				{
					id: 'dashboard',
					url: '/',
					icon: House
				},
				{
					id: 'calendar',
					url: '/calendar',
					icon: Calendar
				},
				{
					id: 'customers',
					url: '/customers',
					icon: UsersRound
				},
				{
					id: 'products',
					url: '/products',
					icon: ShoppingCart
				}
			],
			bottom: [
				{
					id: 'upgrade',
					url: '/upgrade',
					icon: Rocket,
					special: true
				},
				{
					id: 'settings',
					url: '/settings/general',
					icon: DuotoneSettings
				}
			]
		},
		settings: {
			top: {
				general: [
					{
						id: 'general',
						url: '/settings/general',
						icon: Settings
					},
					{
						id: 'branch',
						url: '/settings/branch',
						icon: Landmark
					},
					{
						id: 'business-hours',
						url: '/settings/business-hours',
						icon: Calendar
					},
					{
						id: 'employees',
						url: '/settings/employees',
						icon: UsersRound
					},
					{
						id: 'notifications',
						url: '/settings/notifications',
						icon: BellDot
					}
				],
				'my-account': [
					{
						id: 'profile',
						url: '/settings/profile',
						icon: UsersRound
					}
				]
			}
		}
	};
	let logos = {
		Scissors,
		Landmark
	};
	const sidebar = useSidebar();
	onMount(async () => {
		const fetchedBranches = await trpc.v1.authenticated.organization.getBranches.query({});
		if (fetchedBranches.length === 0) {
			// First-run onboarding is enforced by the (app) layout guard.
			return;
		}

		// Preserve the branch the user already has selected (e.g. from the
		// cache_org_active cookie); only fall back to the session/first branch.
		const currentActiveId = branchesState.activeBranchId;
		const activeOrganizationId =
			currentActiveId || data.session?.session.activeOrganizationId || fetchedBranches[0].id;

		branchesState.setBranches(fetchedBranches as BranchesType, activeOrganizationId);

		if (!data.session?.session.activeOrganizationId && !currentActiveId) {
			await organization.setActive({ organizationId: activeOrganizationId });
		}

		// If the active organization has unfinished onboarding, take the user
		// straight back to the step they were on.
		const { data: fullOrganization } = await organization.getFullOrganization();
		if (fullOrganization?.onboardingStep) {
			goto(onboardingStepPath(fullOrganization.onboardingStep));
		}
	});
</script>

<Sidebar.Root collapsible="icon" class="[--solar-color:var(--icon-primary)]">
	<Sidebar.Header class="border-border flex h-16 items-center justify-center border-b">
		<Sidebar.Menu>
			{#if page.url.pathname.split('/')[1] === 'settings'}
				<Sidebar.MenuItem>
					<Sidebar.MenuButton>
						{#snippet child({ props })}
							<a
								{...props}
								class={cn(props?.class || '', 'text-foreground !h-12 cursor-pointer font-semibold')}
								onclick={() => {
									goto('/');
								}}
							>
								<Undo2 class="size-6" />
								<span class="truncate">{pageLabels.settings}</span>
							</a>
						{/snippet}
					</Sidebar.MenuButton>
				</Sidebar.MenuItem>
			{:else}
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						<Sidebar.MenuItem>
							<Sidebar.MenuButton>
								{#snippet child({ props })}
									<a
										{...props}
										class={(open
											? (props.class as String)
											: (typeof props.class === 'string' ? props.class.replace('!p-2', '') : '') +
												' !p-0') + ' !h-12 cursor-pointer '}
									>
										{#if activeBranch}
											<div class="bg-muted flex h-8 min-w-8 items-center justify-center rounded-md">
												{#if activeBranch.logo}
													<img
														src={env.PUBLIC_CDN_URL + activeBranch.logo}
														alt="@shadcn"
														class="h-full w-full rounded-md"
													/>
												{:else}
													<Landmark size="20" />
												{/if}
											</div>
											<div class="flex max-w-36.25 flex-col gap-1">
												<h3 class="text-foreground truncate text-sm font-semibold">
													{activeBranch.name}
												</h3>
												<h4 class="text-muted-foreground truncate text-xs">
													{activeBranch.location}
												</h4>
											</div>
											<Sidebar.MenuBadge>
												<ChevronsUpDown size="16" />
											</Sidebar.MenuBadge>
										{:else}
											<Skeleton class="bg-muted h-8 w-8 rounded-md"></Skeleton>
											<div class="flex max-w-36.25 flex-col gap-1">
												<Skeleton class="bg-muted h-5 w-37.5"></Skeleton>
												<Skeleton class="bg-muted h-4 w-25"></Skeleton>
											</div>
										{/if}
									</a>
								{/snippet}
							</Sidebar.MenuButton>
						</Sidebar.MenuItem>
					</DropdownMenu.Trigger>
					<DropdownMenu.Content
						class="w-[--bits-dropdown-menu-anchor-width] min-w-[239.2px] rounded-lg"
						align="start"
						side="bottom"
						sideOffset={4}
					>
						<DropdownMenu.Label class="text-muted-foreground flex justify-between gap-2 text-xs">
							<p>Vestigingen</p>
							<Tooltip.Provider delayDuration={0}>
								<Tooltip.Root>
									<Tooltip.Trigger class="text-muted-foreground flex items-center font-normal">
										{branches.length}/1
									</Tooltip.Trigger>
									<Tooltip.Content class="w-31.25">
										<p class=" text-xs">Maximum aantal vestigingen</p>
									</Tooltip.Content>
								</Tooltip.Root>
							</Tooltip.Provider>
						</DropdownMenu.Label>
						{#if branches}
							{#each branches as branch (branch.name)}
								<DropdownMenu.Item
									onSelect={async () => {
										await branchesState.switchTo(branch.id);

										if (branch.onboardingStep) {
											goto(onboardingStepPath(branch.onboardingStep));
										}
									}}
									class="gap-2 p-2"
								>
									<div class="grid w-full grid-cols-[auto_1fr_auto] items-center gap-2">
										<div class="flex size-6 items-center justify-center rounded-sm border">
											{#if branch.logo}
												<img
													src={env.PUBLIC_CDN_URL + branch.logo}
													alt="@shadcn"
													class="h-full w-full rounded-md"
												/>
											{:else}
												<LandmarkLinear size="20" />
											{/if}
										</div>
										<div class="flex min-w-0 flex-col">
											<span class="truncate">{branch.name}</span>
											{#if branch.onboardingStep}
												<span class="text-muted-foreground text-[10px]"
													>Onboarding niet afgerond</span
												>
											{/if}
										</div>
										{#if branch.active}
											<Check class="text-primary-500" />
										{/if}
									</div>
								</DropdownMenu.Item>
							{/each}
						{/if}
						<DropdownMenu.Separator />
						<DropdownMenu.Item
							class="gap-2 p-2"
							onclick={() => {
								goto('/onboarding/company?new=1');
							}}
						>
							<div class=" flex size-6 items-center justify-center rounded-md border">
								<PlusLinear class="size-4" />
							</div>
							<div class="text-muted-foreground font-medium">Maak een vestiging</div>
						</DropdownMenu.Item>
						<DropdownMenu.Item
							onclick={() => {
								goto('/settings/branch');
							}}
							onmouseenter={() => {
								preloadData('/settings/branch');
							}}
							class="gap-2 p-2"
						>
							<div class=" flex size-6 items-center justify-center">
								<SettingsLinear class="size-4" />
							</div>
							<div class="text-muted-foreground font-medium">Vestiging instellingen</div>
						</DropdownMenu.Item>
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			{/if}
		</Sidebar.Menu>
	</Sidebar.Header>
	<Sidebar.Content class="h-full">
		<Sidebar.Group class="h-full">
			<Sidebar.GroupContent class="h-full">
				<div class="grid h-full grid-rows-[1fr_auto]">
					{#each Object.entries(items[page.url.pathname.split('/')[1] as keyof typeof items] || items.default) as [key, value], i}
						{#if Array.isArray(value)}
							<Sidebar.Menu>
								<!-- {#each (items[page.url.pathname.split('/')[1] as keyof typeof items] || items.default)[key] as item} -->
								{#each value as item}
									{@const isSpecial = 'special' in item && Boolean(item.special)}
									{#if isSpecial}
										{#if false}
											<Sidebar.MenuItem>
												<Collapsible.Root
													bind:open={upgradeOpen}
													class="group/upgrade bg-primary/5 border-primary/20 rounded-md border group-data-[collapsible=icon]:size-8!"
													onmouseenter={() => openUpgrade()}
													onmouseleave={() => closeUpgrade()}
												>
													<Collapsible.Trigger>
														{#snippet child({ props })}
															<Sidebar.MenuButton
																{...props}
																class={cn(
																	props?.class || '',
																	'text-foreground cursor-pointer bg-transparent hover:bg-transparent'
																)}
																onclick={() => (pricingOpen = true)}
															>
																<item.icon
																	color="var(--primary)"
																	secondaryColor="color-mix(in oklab, var(--primary) 70%, var(--background))"
																	class="size-4 shrink-0"
																/>
																<span
																	class="text-sm font-semibold group-data-[collapsible=icon]:hidden"
																>
																	Kies je pakket
																</span>
															</Sidebar.MenuButton>
														{/snippet}
													</Collapsible.Trigger>
													<Collapsible.Content forceMount>
														<div
															class="grid transition-[grid-template-rows,opacity] duration-200 ease-out group-data-[collapsible=icon]:hidden {upgradeOpen
																? 'grid-rows-[1fr] opacity-100'
																: 'grid-rows-[0fr] opacity-0'}"
														>
															<div class="overflow-hidden">
																<button
																	type="button"
																	class="block w-full px-2 pb-1.5 text-left"
																	onclick={() => (pricingOpen = true)}
																>
																	<p class="text-foreground/70 text-xs leading-tight">
																		Je hebt nog geen pakket gekozen. Kies een pakket en behou je
																		gegevens en afspraken.
																	</p>
																	<p
																		class="text-foreground -mt-2.5 text-right text-xs font-semibold"
																	>
																		{trialDaysLeft > 0
																			? `Nog ${trialDaysLeft} dagen`
																			: 'Proefperiode verlopen'}
																	</p>
																</button>
															</div>
														</div>
													</Collapsible.Content>
												</Collapsible.Root>
											</Sidebar.MenuItem>
										{/if}
									{:else}
										<Sidebar.MenuItem
											class={(() => {
												const current = page.url.pathname;
												// Find the length of the matching prefix between current and item.url
												const matchLength = (a: string, b: string) => {
													let i = 0;
													while (i < a.length && i < b.length && a[i] === b[i]) i++;
													return i;
												};
												// Get all menu items for this group
												const groupItems = value;
												// Find the item with the longest matching prefix
												let bestMatch = groupItems.reduce(
													(acc, cur) => {
														const len = matchLength(current, cur.url);
														return len > acc.len ? { len, url: cur.url } : acc;
													},
													{ len: 0, url: '' }
												);
												const isBest =
													item.url === bestMatch.url &&
													bestMatch.len > 0 &&
													current.includes(item.url);
												return isBest
													? 'bg-secondary outline-border rounded-md'
													: '' + key === 'bottom'
														? `flex h-full flex-col items-end`
														: '';
											})()}
										>
											<Sidebar.MenuButton>
												{#snippet child({ props })}
													<Tooltip.Provider delayDuration={0} disabled={sidebar.open}>
														<Tooltip.Root>
															<Tooltip.Trigger class="w-full">
																<a href={item.url} {...props} class={'w-full ' + props.class}>
																	<item.icon />
																	<span
																		>{pageLabels[item.id as keyof typeof pageLabels] || item.id}
																	</span>
																</a>
															</Tooltip.Trigger>
															<Tooltip.Content side="right">
																<p>{pageLabels[item.id as keyof typeof pageLabels] || item.id}</p>
															</Tooltip.Content>
														</Tooltip.Root>
													</Tooltip.Provider>
												{/snippet}
											</Sidebar.MenuButton>
										</Sidebar.MenuItem>
									{/if}
								{/each}
							</Sidebar.Menu>
						{:else}
							<div>
								{#each Object.entries(value) as [key, innerValue]}
									<Sidebar.Menu>
										<Collapsible.Root open class="group/collapsible">
											<Sidebar.MenuItem>
												<Collapsible.Trigger>
													{#snippet child({ props })}
														<Tooltip.Provider delayDuration={0} disabled={sidebar.open}>
															<Tooltip.Root>
																<Tooltip.Trigger class="flex w-full items-center justify-between">
																	<Sidebar.MenuButton
																		{...props}
																		class={cn(props?.class || '', 'flex justify-between')}
																	>
																		<span>{pageLabels[key as keyof typeof pageLabels] || key}</span>
																		<MinusLinear size="16" />
																	</Sidebar.MenuButton>
																</Tooltip.Trigger>
																<Tooltip.Content side="right">
																	<p>{pageLabels[key as keyof typeof pageLabels] || key}</p>
																</Tooltip.Content>
															</Tooltip.Root>
														</Tooltip.Provider>
													{/snippet}
												</Collapsible.Trigger>
												<Collapsible.Content>
													<Sidebar.MenuSub>
														{#each innerValue as any[] as item}
															{@const isSpecial = 'special' in item && Boolean(item.special)}
															<Sidebar.MenuItem
																class={isSpecial
																	? 'bg-primary/10 rounded-md'
																	: page.url.pathname == item.url
																		? 'bg-secondary outline-border rounded-md '
																		: ''}
															>
																<Sidebar.MenuButton>
																	{#snippet child({ props })}
																		<Tooltip.Provider delayDuration={0} disabled={sidebar.open}>
																			<Tooltip.Root>
																				<Tooltip.Trigger class="w-full">
																					<a
																						href={item.url}
																						{...props}
																						class={'w-full ' + props.class}
																					>
																						<item.icon
																							color={isSpecial ? 'var(--primary)' : undefined}
																							secondaryColor={isSpecial
																								? 'color-mix(in oklab, var(--primary) 70%, var(--background))'
																								: undefined}
																						/>
																						<span
																							>{pageLabels[item.id as keyof typeof pageLabels] ||
																								item.id}
																						</span>
																					</a>
																				</Tooltip.Trigger>
																				<Tooltip.Content side="right">
																					<p>
																						{pageLabels[item.id as keyof typeof pageLabels] ||
																							item.id}
																					</p>
																				</Tooltip.Content>
																			</Tooltip.Root>
																		</Tooltip.Provider>
																	{/snippet}
																</Sidebar.MenuButton>
															</Sidebar.MenuItem>
														{/each}
													</Sidebar.MenuSub>
												</Collapsible.Content>
											</Sidebar.MenuItem>
										</Collapsible.Root>
									</Sidebar.Menu>
								{/each}
							</div>
						{/if}
					{/each}
				</div>
			</Sidebar.GroupContent>
		</Sidebar.Group>
	</Sidebar.Content>
	<Sidebar.Footer>
		<Sidebar.Menu>
			<DropdownMenu.Root>
				<DropdownMenu.Trigger>
					<Sidebar.MenuItem>
						<Sidebar.MenuButton>
							{#snippet child({ props })}
								<a
									{...props}
									class={(open
										? (props.class as String)
										: (typeof props.class === 'string' ? props.class.replace('!p-2', '') : '') +
											' !p-0') + ' !h-12 cursor-pointer'}
								>
									<Avatar.Root class="h-8 w-8 rounded-md">
										<Avatar.Image
											src={env.PUBLIC_CDN_URL + data.session?.user?.image}
											alt="@shadcn"
										/>

										<Avatar.Fallback>
											<img src="/images/placeholder-small.svg" alt="" />
										</Avatar.Fallback>
									</Avatar.Root>
									<div class="flex max-w-36.25 flex-col gap-1">
										<h3 class="text-foreground truncate text-sm font-semibold">
											{data.session?.user?.name}
										</h3>
										<h4 class="text-muted-foreground truncate text-xs">
											{data.session?.user?.email}
										</h4>
									</div>
									<Sidebar.MenuBadge>
										<ChevronsUpDown size="16" />
									</Sidebar.MenuBadge>
								</a>
							{/snippet}
						</Sidebar.MenuButton>
					</Sidebar.MenuItem>
				</DropdownMenu.Trigger>
				<DropdownMenu.Content
					class="w-[--bits-dropdown-menu-anchor-width] min-w-[239.2px] rounded-lg"
					side={sidebar.isMobile ? 'bottom' : 'right'}
					align="end"
					sideOffset={4}
				>
					<DropdownMenu.Label class="p-0 font-normal">
						<div class="flex items-center gap-2 px-1 py-1.5 text-left text-sm">
							<Avatar.Root class="h-8 w-8 rounded-md">
								<Avatar.Image src={env.PUBLIC_CDN_URL + data.session?.user?.image} alt="@shadcn" />
								<Avatar.Fallback>CN</Avatar.Fallback>
							</Avatar.Root>
							<div class="grid flex-1 text-left text-sm leading-tight">
								<span class="truncate font-semibold">{data.session?.user?.name}</span>
								<span class="truncate text-xs">{data.session?.user?.email}</span>
							</div>
						</div>
					</DropdownMenu.Label>
					<DropdownMenu.Separator />
					<DropdownMenu.Group>
						<DropdownMenu.Item
							onclick={() => {
								// accountSettings = true;
								goto('/settings/profile');
							}}
						>
							<SettingsLinear />
							Account instellingen
						</DropdownMenu.Item>
					</DropdownMenu.Group>

					<DropdownMenu.Separator />
					<DropdownMenu.Item
						onclick={async () => {
							await signOut({
								fetchOptions: {
									onSuccess: () => {
										goto('/login', { invalidateAll: true });
									}
								}
							});
						}}
					>
						<LogOut />
						Afmelden
					</DropdownMenu.Item>
				</DropdownMenu.Content>
			</DropdownMenu.Root>
		</Sidebar.Menu>
		<p
			class="text-muted-foreground mb-1 truncate text-center text-xs whitespace-nowrap"
			title={`Versie - V${appVersion}`}
		>
			{sidebar.state === 'collapsed' && !sidebar.isMobile
				? `V${appVersion}`
				: `Versie - V${appVersion}`}
		</p>
	</Sidebar.Footer>
</Sidebar.Root>

<PricingDialog bind:open={pricingOpen} />
