<script lang="ts">
	import { Label } from '$lib/components/ui/label/index.js';
	import * as Select from '$lib/components/ui/select';
	import type { BookingValues } from '$lib/booking-utils.js';
	import type { RouterOutput } from '@salora/shared-types';

	interface Props {
		bookingState: BookingValues;
		branch: RouterOutput['v1']['getBranch'];
		onServiceChange?: (serviceId: string) => void;
	}

	let { bookingState = $bindable(), branch, onServiceChange }: Props = $props();

	const hasPendingPrice = (service: { pendingPrice?: number | null }) =>
		service.pendingPrice != null;

	const displayPrice = (service: { price: number; pendingPrice?: number | null }) =>
		service.pendingPrice != null ? Math.min(service.price, service.pendingPrice) : service.price;
</script>

<Label class="widget-content-text mb-2">Soort afspraak *</Label>
<Select.Root
	type="single"
	bind:value={bookingState.appointment.value}
	onValueChange={(v) => {
		if (onServiceChange && v) {
			onServiceChange(v);
		}
	}}
>
	<Select.Trigger class="widget-input w-full border">
		<p class="widget-content-text">
			{branch.services.find((service: any) => service.id === bookingState.appointment.value)
				?.name || ''}
		</p>
	</Select.Trigger>
	<Select.Content class="focus-override z-110 widget-input w-full border">
		{#each branch.services as service}
			<Select.Item value={service.id}>
				<div class="flex w-full justify-between">
					<p class="widget-content-text">
						{service.name}
					</p>
					<p class="widget-accent-text">
						{service.duration} min - {hasPendingPrice(service) ? 'vanaf ' : ''}€ {displayPrice(
							service
						).toFixed(2)}
					</p>
				</div>
			</Select.Item>
		{/each}
	</Select.Content>
</Select.Root>
