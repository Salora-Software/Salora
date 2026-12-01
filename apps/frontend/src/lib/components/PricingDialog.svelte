<script lang="ts">
	import * as Dialog from '$lib/components/ui/dialog/index.js';
	import { buttonVariants } from '$lib/components/ui/button/index.js';
	import Check from '@solar-icons/svelte/linear/check-circle';
	import { cn } from '$lib/utils';

	let { open = $bindable(false) }: { open?: boolean } = $props();

	let billing = $state<'yearly' | 'monthly'>('yearly');

	const basisFeatures = [
		'Boekingssysteem',
		'Eigen agenda en klantbeheer',
		'Website-integratie',
		'Installatiehulp',
		'Klantenservice en support'
	];

	const plusFeatures = ['Review systeem', 'Teamleden beheren'];

	const plans = [
		{
			id: 'basis',
			name: 'Basis',
			description: 'Voor zelfstandigen en kleine teams. Ideaal voor starters en freelancers.',
			highlight: 'Max. 3 medewerkers',
			monthly: 25,
			yearlyMonthly: 20,
			yearlyTotal: 240,
			featured: false,
			intro: '',
			features: basisFeatures
		},
		{
			id: 'plus',
			name: 'Plus',
			description: 'Voor salons en studio’s die willen doorgroeien.',
			highlight: 'Onbeperkt aantal medewerkers',
			monthly: 50,
			yearlyMonthly: 40,
			yearlyTotal: 480,
			featured: true,
			intro: 'Alles van Basis, plus:',
			features: plusFeatures
		}
	] as const;

	const price = (plan: (typeof plans)[number]) =>
		billing === 'yearly' ? plan.yearlyMonthly : plan.monthly;
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="max-h-[92dvh] overflow-y-auto p-0 sm:max-w-3xl">
		<div class="p-5">
			<div class="w-full justify-between sm:flex">
				<Dialog.Header>
					<div class="flex items-center gap-2">
						<Dialog.Title class="text-2xl font-semibold tracking-tight">Kies je pakket</Dialog.Title
						>
					</div>
					<Dialog.Description class="text-muted-foreground text-sm">
						Kies het pakket dat bij je past. Je kunt later altijd wisselen.
					</Dialog.Description>
				</Dialog.Header>

				<div class="mt-5 flex justify-center sm:justify-start">
					<div class="border-border bg-muted/40 inline-flex rounded-lg border p-1">
						<button
							type="button"
							class={cn(
								'flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
								billing === 'yearly'
									? 'bg-background text-foreground shadow-sm'
									: 'text-muted-foreground hover:text-foreground'
							)}
							onclick={() => (billing = 'yearly')}
						>
							Jaarlijks
							<span
								class="bg-primary/15 text-primary rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
							>
								Bespaar* 20%
							</span>
						</button>
						<button
							type="button"
							class={cn(
								'rounded-md px-3 py-1.5 text-sm font-medium transition-colors',
								billing === 'monthly'
									? 'bg-background text-foreground shadow-sm'
									: 'text-muted-foreground hover:text-foreground'
							)}
							onclick={() => (billing = 'monthly')}
						>
							Maandelijks
						</button>
					</div>
				</div>
			</div>

			<div class="mt-5 grid gap-4 sm:grid-cols-2">
				{#each plans as plan (plan.id)}
					<div
						class={cn(
							'grid grid-rows-[1fr_auto] rounded-xl border p-5 transition-colors',
							plan.featured ? 'border-primary/40 bg-primary/5' : 'border-border bg-background'
						)}
					>
						<div>
							<div class="h-14">
								<div class="flex items-center justify-between gap-2">
									<h3 class="text-base font-semibold">{plan.name}</h3>
									{#if plan.featured}
										<span
											class="bg-primary text-primary-foreground rounded-full px-2 py-0.5 text-[10px] font-semibold"
										>
											Meest gekozen
										</span>
									{/if}
								</div>

								<p class="text-muted-foreground mt-1 text-xs leading-relaxed">
									{plan.description}
								</p>
							</div>

							<div class="mt-4 flex items-end gap-1">
								<span class="text-3xl font-bold tracking-tight">€ {price(plan)}</span>
								<span class="text-muted-foreground mb-1 text-xs">/m</span>
							</div>
							<p class="text-muted-foreground text-xs">
								{billing === 'yearly' ? `Per jaar €${plan.yearlyTotal}` : 'Maandelijks opzegbaar'}
							</p>

							<p class="text-foreground mt-3 text-sm font-medium">{plan.highlight}</p>

							{#if plan.intro}
								<p class="text-muted-foreground mt-3 text-xs font-medium">{plan.intro}</p>
							{/if}

							<ul class="mt-3 space-y-1.5">
								{#each plan.features as feature (feature)}
									<li class="text-muted-foreground flex items-start gap-2 text-xs">
										<Check class="text-primary mt-0.5 size-3.5 shrink-0" />
										<span>{feature}</span>
									</li>
								{/each}
							</ul>
						</div>
						<a
							href={`https://salora.app/prijzen?plan=${plan.id}&billing=${billing}`}
							target="_blank"
							rel="noopener noreferrer"
							class={cn(
								buttonVariants({ size: 'lg', variant: plan.featured ? 'default' : 'outline' }),
								'mt-4  w-full'
							)}
						>
							Aanmelden
						</a>
					</div>
				{/each}
			</div>

			<div
				class="border-border mt-5 flex flex-col gap-2 border-t pt-4 sm:flex-row sm:items-center sm:justify-between"
			>
				<a
					href="https://salora.app/prijzen"
					target="_blank"
					rel="noopener noreferrer"
					class="text-muted-foreground hover:text-foreground text-xs underline"
				>
					Zie meer informatie
				</a>
				<p class="text-muted-foreground text-xs">
					Meerdere locaties?
					<a
						href="https://salora.app/prijzen"
						target="_blank"
						rel="noopener noreferrer"
						class="hover:text-foreground underline"
					>
						Neem contact met ons op
					</a>
				</p>
			</div>
		</div>
	</Dialog.Content>
</Dialog.Root>
