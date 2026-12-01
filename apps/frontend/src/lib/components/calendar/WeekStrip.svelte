<script lang="ts">
	import type { DateValue } from '@internationalized/date';
	import { formatBookedDuration, occupancyRatio } from './time';
	import type { WeekStripDay } from './types';
	import { cn } from '$lib/utils';

	let {
		days,
		onSelect
	}: {
		days: WeekStripDay[];
		onSelect: (date: DateValue) => void;
	} = $props();
</script>

<div class="grid shrink-0 grid-cols-7">
	{#each days as day (day.dayNumber + '-' + day.weekdayShort)}
		{@const ratio = occupancyRatio(day.bookedMinutes, day.availableMinutes)}
		{@const highlighted = day.isSelected || day.isToday}
		<button
			type="button"
			class={cn(
				'border-border/70 bg-background hover:bg-accent/60 flex h-14 min-w-0 flex-col items-center justify-center gap-1 border-b border-l px-2 transition-colors',
				highlighted && 'bg-primary/5'
			)}
			title={`${formatBookedDuration(day.bookedMinutes)} geboekt`}
			onclick={() => onSelect(day.date)}
		>
			<span class="flex items-center gap-1.5 leading-none">
				<span
					class={cn(
						'text-[10px] font-medium tracking-wide uppercase',
						highlighted ? 'text-primary' : 'text-muted-foreground'
					)}
				>
					{day.weekdayShort}
				</span>
				<span
					class={cn(
						'text-sm font-semibold tabular-nums',
						highlighted ? 'text-primary' : 'text-foreground'
					)}
				>
					{day.dayNumber}
				</span>
			</span>
			<span class="flex w-full max-w-20 items-center gap-1.5">
				<span class="text-muted-foreground text-[9px] leading-none tabular-nums">
					{formatBookedDuration(day.bookedMinutes)}
				</span>
				<span class="bg-muted h-1 flex-1 overflow-hidden rounded-full">
					<span
						class={cn(
							'block h-full rounded-full transition-[width] duration-300',
							day.isSelected ? 'bg-primary' : 'bg-primary/70'
						)}
						style={`width: ${ratio * 100}%`}
					></span>
				</span>
			</span>
		</button>
	{/each}
</div>
