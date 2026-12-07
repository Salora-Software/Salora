<script lang="ts">
	import * as Chart from '$lib/components/ui/chart/index.js';
	import { curveMonotoneX } from 'd3-shape';
	import { scaleUtc } from 'd3-scale';
	import { AreaChart } from 'layerchart';

	type MetricKey = 'bookings' | 'revenue' | 'customers' | 'newCustomers';
	type Granularity = 'daily' | 'weekly' | 'monthly' | 'yearly';

	type ChartPoint = {
		date: Date | string;
		end: Date | string;
		label: string;
		isForecast: boolean;
		basis?: 'booked' | 'average';
		bookings: number;
		revenue: number;
		customers: number;
		newCustomers: number;
	};

	type ChartData = {
		granularity: Granularity;
		points: ChartPoint[];
		customerTypes: {
			new: number;
			returning: number;
		};
	};

	type RenderPoint = {
		date: Date | string;
		end: Date | string;
		label: string;
		isForecast: boolean;
		[key: string]: unknown;
	};

	type ChartSeries = {
		key: string;
		label: string;
		color: string;
		value: (point: RenderPoint) => number | null;
		props?: {
			fillOpacity?: number;
			line?: {
				class?: string;
			};
		};
	};

	let {
		data,
		metrics,
		timeZone = 'UTC'
	}: {
		data?: ChartData | null;
		metrics: MetricKey[];
		timeZone?: string;
	} = $props();

	const metricConfig = {
		bookings: { label: 'Afspraken', color: '#3b82f6', kind: 'count' },
		revenue: { label: 'Omzet', color: '#22c55e', kind: 'currency' },
		customers: { label: 'Klanten', color: '#f97316', kind: 'count' },
		newCustomers: { label: 'Nieuwe klanten', color: '#a855f7', kind: 'count' }
	} as const;

	const allMetrics: MetricKey[] = ['bookings', 'revenue', 'customers', 'newCustomers'];

	const activeMetrics = $derived(metrics.length > 0 ? metrics : (['bookings'] as MetricKey[]));
	const multipleMetrics = $derived(activeMetrics.length > 1);
	const hasForecastPoints = $derived((data?.points ?? []).some((point) => point.isForecast));

	const maxByMetric = $derived.by<Record<MetricKey, number>>(() => {
		const result: Record<MetricKey, number> = {
			bookings: 1,
			revenue: 1,
			customers: 1,
			newCustomers: 1
		};

		for (const metric of allMetrics) {
			let max = 0;
			for (const point of data?.points ?? []) {
				max = Math.max(max, point[metric]);
			}
			result[metric] = max > 0 ? max : 1;
		}

		return result;
	});

	const transformValue = (metric: MetricKey, value: number) =>
		multipleMetrics ? (value / maxByMetric[metric]) * 100 : value;

	const chartPoints = $derived.by<RenderPoint[]>(() => {
		const mapped: RenderPoint[] = (data?.points ?? []).map((point) => {
			const transformed: RenderPoint = {
				...point,
				date: point.date,
				end: point.end,
				label: point.label,
				isForecast: point.isForecast
			};

			for (const metric of allMetrics) {
				transformed[`${metric}_actual`] = point.isForecast
					? null
					: transformValue(metric, point[metric]);
				transformed[`${metric}_forecast`] = point.isForecast
					? transformValue(metric, point[metric])
					: null;
			}

			return transformed;
		});

		let lastActualIndex = -1;
		for (let i = 0; i < mapped.length; i++) {
			if (!mapped[i].isForecast) lastActualIndex = i;
		}

		// Connect every dashed forecast line to its last solid point.
		if (
			lastActualIndex >= 0 &&
			mapped.slice(lastActualIndex + 1).some((point) => point.isForecast)
		) {
			for (const metric of allMetrics) {
				mapped[lastActualIndex][`${metric}_forecast`] = mapped[lastActualIndex][`${metric}_actual`];
			}
		}

		return mapped;
	});

	const series = $derived.by<ChartSeries[]>(() => {
		return activeMetrics.flatMap((metric) => {
			const config = metricConfig[metric];
			const items: ChartSeries[] = [
				{
					key: `${metric}_actual`,
					label: config.label,
					color: config.color,
					value: (point) => point[`${metric}_actual`] as number | null
				}
			];

			if (hasForecastPoints) {
				items.push({
					key: `${metric}_forecast`,
					label: `${config.label} verwacht`,
					color: config.color,
					value: (point) => point[`${metric}_forecast`] as number | null,
					props: {
						fillOpacity: 0,
						line: { class: 'stroke-2 [stroke-dasharray:6_4]' }
					}
				});
			}

			return items;
		});
	});

	const chartConfig = $derived(
		Object.fromEntries(
			series.map((item) => [item.key, { label: item.label, color: item.color }])
		) as Chart.ChartConfig
	);

	const formatMetricValue = (metric: MetricKey, value: number) => {
		if (metricConfig[metric].kind === 'currency') {
			return new Intl.NumberFormat('nl-NL', {
				style: 'currency',
				currency: 'EUR',
				notation: 'compact',
				maximumFractionDigits: 1
			}).format(value);
		}

		return new Intl.NumberFormat('nl-NL', {
			notation: 'compact',
			maximumFractionDigits: 1
		}).format(value);
	};

	const formatTooltipValue = (metric: MetricKey, value: number) => {
		if (metricConfig[metric].kind === 'currency') {
			return new Intl.NumberFormat('nl-NL', {
				style: 'currency',
				currency: 'EUR',
				maximumFractionDigits: 2
			}).format(value);
		}

		return new Intl.NumberFormat('nl-NL').format(value);
	};

	const formatAxisValue = (value: number) => {
		if (multipleMetrics) {
			return `${Math.round(value)}%`;
		}

		return formatMetricValue(activeMetrics[0], value);
	};

	// eslint-disable-next-line @typescript-eslint/no-explicit-any
	const formatTooltipValueForItem = (value: unknown, item: any) => {
		const key = typeof item?.key === 'string' ? item.key : '';
		const metric = key.split('_')[0] as MetricKey;

		if (!(metric in metricConfig)) {
			return String(value);
		}

		const original = item?.payload?.[metric];
		const numericValue =
			typeof original === 'number' ? original : typeof value === 'number' ? value : Number(value);

		return formatTooltipValue(metric, numericValue);
	};

	const formatAxisDate = (value: Date | string | number) => {
		const options: Intl.DateTimeFormatOptions =
			data?.granularity === 'yearly'
				? { year: 'numeric' }
				: data?.granularity === 'monthly'
					? { month: 'short', year: 'numeric' }
					: { day: '2-digit', month: 'short' };

		return new Intl.DateTimeFormat('nl-NL', { ...options, timeZone }).format(new Date(value));
	};

	const labelsByTimestamp = $derived(
		new Map((data?.points ?? []).map((point) => [new Date(point.date).getTime(), point.label]))
	);

	const formatTooltipLabel = (value: Date | string | number) =>
		labelsByTimestamp.get(new Date(value).getTime()) ?? formatAxisDate(value);

	const today = new Date();
	const chartStart = $derived(chartPoints.length > 0 ? new Date(chartPoints[0].date).getTime() : 0);
	const chartEnd = $derived(
		chartPoints.length > 0 ? new Date(chartPoints[chartPoints.length - 1].end).getTime() : 0
	);
	const showToday = $derived(
		chartPoints.length > 0 && today.getTime() >= chartStart && today.getTime() <= chartEnd
	);

	const annotations = $derived(
		showToday
			? [
					{
						type: 'line' as const,
						x: today,
						label: 'Vandaag',
						labelPlacement: 'top-right' as const,
						props: {
							line: { class: 'stroke-muted-foreground/40 [stroke-dasharray:4_4]' },
							label: { class: 'fill-muted-foreground text-[10px]' }
						}
					}
				]
			: []
	);
</script>

{#if chartPoints.length === 0}
	<div class="text-muted-foreground flex h-72 items-center justify-center text-sm">
		Nog geen data voor deze periode.
	</div>
{:else}
	<Chart.Container config={chartConfig} class="h-72 w-full sm:h-80">
		<AreaChart
			data={chartPoints}
			x="date"
			xScale={scaleUtc()}
			{series}
			legend={false}
			{annotations}
			props={{
				xAxis: {
					ticks: Math.min(Math.max(chartPoints.length, 2), 7),
					format: formatAxisDate
				},
				yAxis: {
					ticks: 4,
					format: formatAxisValue
				},
				grid: {
					x: false
				},
				area: {
					curve: curveMonotoneX,
					'fill-opacity': 0.16,
					line: { class: 'stroke-2' },
					motion: 'tween'
				}
			}}
		>
			{#snippet tooltip()}
				<Chart.Tooltip
					labelFormatter={formatTooltipLabel}
					indicator="line"
					filter={(item) => !String(item.key ?? '').endsWith('_forecast')}
				>
					{#snippet formatter({ value, name, item })}
						<div class="flex w-full items-center justify-between gap-3">
							<span class="text-muted-foreground">{name}</span>
							<span class="text-foreground font-mono font-medium tabular-nums">
								{formatTooltipValueForItem(value, item)}
							</span>
						</div>
					{/snippet}
				</Chart.Tooltip>
			{/snippet}
		</AreaChart>
	</Chart.Container>
{/if}
