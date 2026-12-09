import { TRPCError } from "@trpc/server";

import { schema } from "@salora/database";
import {
  and,
  count,
  countDistinct,
  eq,
  exists,
  gte,
  isNotNull,
  lt,
  lte,
  ne,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { DateTime } from "luxon";
import type { GetDashboardStatsInput } from "./get-dashboard-stats.schema";
import { type PrivateContext } from "@/middleware/trpc";

type Granularity = "daily" | "weekly" | "monthly" | "yearly";

type Bucket = {
  start: DateTime;
  end: DateTime;
  label: string;
  isForecast: boolean;
};

type BucketStats = {
  bookings: number;
  revenue: number;
  customers: Set<string>;
  newCustomers: number;
};

const createBucketStats = (count: number): BucketStats[] =>
  Array.from({ length: count }, () => ({
    bookings: 0,
    revenue: 0,
    customers: new Set<string>(),
    newCustomers: 0,
  }));

const getGranularity = (totalDays: number): Granularity => {
  if (totalDays <= 31) return "daily";
  if (totalDays <= 120) return "weekly";
  if (totalDays <= 730) return "monthly";
  return "yearly";
};

const formatBucketLabel = (
  start: DateTime,
  end: DateTime,
  granularity: Granularity,
): string => {
  const startLocal = start.setLocale("nl");
  const endLocal = end.setLocale("nl");

  if (granularity === "daily") {
    return startLocal.toFormat("d MMM");
  }

  if (granularity === "weekly") {
    if (startLocal.hasSame(endLocal, "day")) {
      return startLocal.toFormat("d MMM");
    }

    const sameMonth =
      startLocal.month === endLocal.month && startLocal.year === endLocal.year;

    return sameMonth
      ? `${startLocal.toFormat("d")}–${endLocal.toFormat("d MMM")}`
      : `${startLocal.toFormat("d MMM")} – ${endLocal.toFormat("d MMM")}`;
  }

  if (granularity === "monthly") {
    return startLocal.toFormat("MMM yyyy");
  }

  return startLocal.toFormat("yyyy");
};

const buildBuckets = (
  start: DateTime,
  end: DateTime,
  granularity: Granularity,
): Bucket[] => {
  const buckets: Bucket[] = [];

  if (granularity === "daily") {
    let cursor = start.startOf("day");

    while (cursor <= end) {
      const bucketEnd = cursor.endOf("day");
      buckets.push({
        start: cursor,
        end: bucketEnd,
        label: formatBucketLabel(cursor, bucketEnd, granularity),
        isForecast: false,
      });
      cursor = cursor.plus({ days: 1 }).startOf("day");
    }

    return buckets;
  }

  if (granularity === "weekly") {
    let cursor = start.startOf("day");

    while (cursor <= end) {
      let bucketEnd = cursor.plus({ days: 6 }).endOf("day");
      if (bucketEnd > end) bucketEnd = end;

      buckets.push({
        start: cursor,
        end: bucketEnd,
        label: formatBucketLabel(cursor, bucketEnd, granularity),
        isForecast: false,
      });
      cursor = cursor.plus({ days: 7 }).startOf("day");
    }

    return buckets;
  }

  if (granularity === "monthly") {
    let cursor = start.startOf("month");

    while (cursor <= end) {
      const bucketStart = cursor < start ? start : cursor;
      const monthEnd = cursor.endOf("month");
      const bucketEnd = monthEnd > end ? end : monthEnd;

      buckets.push({
        start: bucketStart,
        end: bucketEnd,
        label: formatBucketLabel(cursor, bucketEnd, granularity),
        isForecast: false,
      });
      cursor = cursor.plus({ months: 1 }).startOf("month");
    }

    return buckets;
  }

  let cursor = start.startOf("year");

  while (cursor <= end) {
    const bucketStart = cursor < start ? start : cursor;
    const yearEnd = cursor.endOf("year");
    const bucketEnd = yearEnd > end ? end : yearEnd;

    buckets.push({
      start: bucketStart,
      end: bucketEnd,
      label: formatBucketLabel(cursor, bucketEnd, granularity),
      isForecast: false,
    });
    cursor = cursor.plus({ years: 1 }).startOf("year");
  }

  return buckets;
};

const buildForecastBuckets = (
  after: DateTime,
  granularity: Granularity,
  count = 3,
): Bucket[] => {
  const buckets: Bucket[] = [];
  let cursor: DateTime;

  if (granularity === "daily" || granularity === "weekly") {
    cursor = after.plus({ days: 1 }).startOf("day");
  } else if (granularity === "monthly") {
    cursor = after.plus({ months: 1 }).startOf("month");
  } else {
    cursor = after.plus({ years: 1 }).startOf("year");
  }

  for (let i = 0; i < count; i++) {
    let bucketEnd: DateTime;

    if (granularity === "daily") {
      bucketEnd = cursor.endOf("day");
    } else if (granularity === "weekly") {
      bucketEnd = cursor.plus({ days: 6 }).endOf("day");
    } else if (granularity === "monthly") {
      bucketEnd = cursor.endOf("month");
    } else {
      bucketEnd = cursor.endOf("year");
    }

    buckets.push({
      start: cursor,
      end: bucketEnd,
      label: formatBucketLabel(cursor, bucketEnd, granularity),
      isForecast: true,
    });

    if (granularity === "daily") {
      cursor = cursor.plus({ days: 1 }).startOf("day");
    } else if (granularity === "weekly") {
      cursor = cursor.plus({ days: 7 }).startOf("day");
    } else if (granularity === "monthly") {
      cursor = cursor.plus({ months: 1 }).startOf("month");
    } else {
      cursor = cursor.plus({ years: 1 }).startOf("year");
    }
  }

  return buckets;
};

const findBucketIndex = (buckets: Bucket[], date: DateTime): number => {
  // Buckets are contiguous and ordered, so binary search instead of scanning
  // every bucket for every appointment, which matters when a period has many rows.
  let low = 0;
  let high = buckets.length - 1;

  while (low <= high) {
    const middle = (low + high) >> 1;
    const bucket = buckets[middle];

    if (date < bucket.start) {
      high = middle - 1;
    } else if (date > bucket.end) {
      low = middle + 1;
    } else {
      return middle;
    }
  }

  return -1;
};

export const getDashboardStatsHandler = async ({
  input,
  ctx: { session, db },
}: {
  input: GetDashboardStatsInput;
  ctx: PrivateContext;
}) => {
  const organizationId =
    input.organizationId || session.session.activeOrganizationId;
  const branch = await db.query.organization.findFirst({
    where: (org, { eq }) => eq(org.id, organizationId!),
  });

  if (!branch) {
    throw new TRPCError({
      code: "NOT_FOUND",
      message: "branch_not_found",
    });
  }

  const now = DateTime.now().setZone(branch.timeZone);

  let startOfPeriod: DateTime;
  let endOfPeriod: DateTime;
  let startOfLastPeriod: DateTime;
  let endOfLastPeriod: DateTime;

  if (input.startDate && input.endDate) {
    startOfPeriod = DateTime.fromISO(input.startDate)
      .setZone(branch.timeZone)
      .startOf("day");
    endOfPeriod = DateTime.fromISO(input.endDate)
      .setZone(branch.timeZone)
      .endOf("day");

    if (endOfPeriod < startOfPeriod) {
      endOfPeriod = startOfPeriod.endOf("day");
    }

    const periodLength = endOfPeriod.diff(startOfPeriod, "days").days;
    endOfLastPeriod = startOfPeriod.minus({ days: 1 }).endOf("day");
    startOfLastPeriod = endOfLastPeriod
      .minus({ days: periodLength })
      .startOf("day");
  } else {
    startOfPeriod = now.startOf("month");
    endOfPeriod = now.endOf("month");
    startOfLastPeriod = startOfPeriod.minus({ months: 1 });
    endOfLastPeriod = endOfPeriod.minus({ months: 1 });
  }

  const startOfPeriodUTC = startOfPeriod.toJSDate();
  const endOfPeriodUTC = endOfPeriod.toJSDate();
  const startOfLastPeriodUTC = startOfLastPeriod.toJSDate();
  const endOfLastPeriodUTC = endOfLastPeriod.toJSDate();

  const totalDays = Math.ceil(endOfPeriod.diff(startOfPeriod, "days").days) + 1;
  const granularity = getGranularity(totalDays);

  const actualBuckets = buildBuckets(startOfPeriod, endOfPeriod, granularity);
  const lastActualBucket = actualBuckets[actualBuckets.length - 1];
  const shouldForecast = endOfPeriod.startOf("day") >= now.startOf("day");
  const forecastBuckets =
    shouldForecast && lastActualBucket
      ? buildForecastBuckets(lastActualBucket.end, granularity)
      : [];

  const buckets = [
    ...actualBuckets.map((bucket) => ({
      ...bucket,
      isForecast: bucket.start > now,
    })),
    ...forecastBuckets,
  ];

  const lastBucket = buckets[buckets.length - 1];
  const chartStartUTC = startOfPeriodUTC;
  const chartEndUTC = lastBucket ? lastBucket.end.toJSDate() : endOfPeriodUTC;

  const loadAppointments = (start: Date, end: Date) =>
    db.query.calendarItem.findMany({
      where: (calendarItem, { and, eq, gte, isNotNull, lte }) =>
        and(
          eq(calendarItem.organizationId, organizationId!),
          eq(calendarItem.type, "BOOKING"),
          isNotNull(calendarItem.bookingId),
          gte(calendarItem.startTime, start),
          lte(calendarItem.startTime, end),
        ),
      // Only fetch the columns the chart actually aggregates. The previous
      // version pulled every calendarItem and booking column (plus the full
      // customer row) for up to 5000 rows, which is what made the request
      // payload/memory usage blow up.
      columns: {
        id: true,
        bookingId: true,
        startTime: true,
      },
      with: {
        booking: {
          columns: {
            id: true,
            serviceId: true,
            status: true,
            customerId: true,
          },
          with: {
            service: {
              columns: {
                price: true,
              },
            },
          },
        },
      },
      orderBy: (calendarItem, { asc }) => [asc(calendarItem.startTime)],
      limit: 5000,
    });

  // The previous period is only used for the headline cards, so aggregate it
  // in SQL instead of downloading another full set of appointment rows.
  const loadPreviousPeriodSummary = () =>
    db
      .select({
        appointments: count(),
        revenue: sql<number>`coalesce(sum(case when ${schema.booking.status} in ('CONFIRMED', 'COMPLETED') then ${schema.service.price} else 0 end), 0)`,
        customers: countDistinct(schema.booking.customerId),
      })
      .from(schema.calendarItem)
      .innerJoin(
        schema.booking,
        eq(schema.calendarItem.bookingId, schema.booking.id),
      )
      .leftJoin(schema.service, eq(schema.booking.serviceId, schema.service.id))
      .where(
        and(
          eq(schema.calendarItem.organizationId, organizationId!),
          eq(schema.calendarItem.type, "BOOKING"),
          eq(schema.booking.organizationId, organizationId!),
          gte(schema.calendarItem.startTime, startOfLastPeriodUTC),
          lte(schema.calendarItem.startTime, endOfLastPeriodUTC),
          ne(schema.booking.status, "CANCELLED"),
        ),
      )
      .then((rows) => rows[0] ?? { appointments: 0, revenue: 0, customers: 0 });

  const [
    chartAppointments,
    previousPeriodSummary,
    newCustomersThisPeriod,
    newCustomersLastPeriod,
  ] = await Promise.all([
    loadAppointments(chartStartUTC, chartEndUTC),
    loadPreviousPeriodSummary(),
    db.query.customer.findMany({
      where: (customer, { and, eq, gte, lte }) =>
        and(
          eq(customer.organizationId, organizationId!),
          gte(customer.createdAt, startOfPeriodUTC),
          lte(customer.createdAt, endOfPeriodUTC),
        ),
      columns: {
        id: true,
        createdAt: true,
      },
    }),
    db
      .select({ count: count() })
      .from(schema.customer)
      .where(
        and(
          eq(schema.customer.organizationId, organizationId!),
          gte(schema.customer.createdAt, startOfLastPeriodUTC),
          lte(schema.customer.createdAt, endOfLastPeriodUTC),
        ),
      )
      .then((rows) => rows[0]?.count ?? 0),
  ]);

  const currentPeriodAppointments = chartAppointments.filter(
    (appointment) => appointment.startTime <= endOfPeriodUTC,
  );

  const activeCurrentAppointments = currentPeriodAppointments.filter(
    (appointment) => appointment.booking?.status !== "CANCELLED",
  );

  const currentPeriodRevenue = activeCurrentAppointments
    .filter(
      (appointment) =>
        appointment.booking?.status === "CONFIRMED" ||
        appointment.booking?.status === "COMPLETED",
    )
    .reduce(
      (sum, appointment) => sum + (appointment.booking?.service?.price ?? 0),
      0,
    );

  const currentCustomerIds = Array.from(
    new Set(
      activeCurrentAppointments
        .map((appointment) => appointment.booking?.customerId)
        .filter((customerId): customerId is string => Boolean(customerId)),
    ),
  );

  const totalCustomersThisPeriod = currentCustomerIds.length;
  const totalCustomersLastPeriod = previousPeriodSummary.customers;

  // Count returning customers with a correlated EXISTS instead of sending one
  // bound parameter per customer. D1 rejects queries with more than 100 bound
  // parameters ("too many SQL variables"), which made this fail as soon as a
  // period had a few hundred customers.
  const priorCalendarItem = alias(schema.calendarItem, "prior_calendar_item");
  const priorBooking = alias(schema.booking, "prior_booking");

  const returningCustomers = await db
    .select({ count: countDistinct(schema.booking.customerId) })
    .from(schema.calendarItem)
    .innerJoin(
      schema.booking,
      eq(schema.calendarItem.bookingId, schema.booking.id),
    )
    .where(
      and(
        eq(schema.calendarItem.organizationId, organizationId!),
        eq(schema.calendarItem.type, "BOOKING"),
        gte(schema.calendarItem.startTime, startOfPeriodUTC),
        lte(schema.calendarItem.startTime, endOfPeriodUTC),
        ne(schema.booking.status, "CANCELLED"),
        isNotNull(schema.booking.customerId),
        exists(
          db
            .select({ matched: sql`1` })
            .from(priorCalendarItem)
            .innerJoin(
              priorBooking,
              eq(priorCalendarItem.bookingId, priorBooking.id),
            )
            .where(
              and(
                eq(priorCalendarItem.organizationId, organizationId!),
                eq(priorCalendarItem.type, "BOOKING"),
                lt(priorCalendarItem.startTime, startOfPeriodUTC),
                ne(priorBooking.status, "CANCELLED"),
                eq(priorBooking.customerId, schema.booking.customerId),
              ),
            ),
        ),
      ),
    )
    .then((rows) => rows[0]?.count ?? 0);

  const appointmentChange =
    previousPeriodSummary.appointments > 0
      ? ((activeCurrentAppointments.length -
          previousPeriodSummary.appointments) /
          previousPeriodSummary.appointments) *
        100
      : 100;
  const revenueChange =
    previousPeriodSummary.revenue > 0
      ? ((currentPeriodRevenue - previousPeriodSummary.revenue) /
          previousPeriodSummary.revenue) *
        100
      : 100;
  const customerChange =
    totalCustomersLastPeriod > 0
      ? ((totalCustomersThisPeriod - totalCustomersLastPeriod) /
          totalCustomersLastPeriod) *
        100
      : 100;
  const newCustomerChange =
    newCustomersLastPeriod > 0
      ? ((newCustomersThisPeriod.length - newCustomersLastPeriod) /
          newCustomersLastPeriod) *
        100
      : 100;

  const bucketStats = createBucketStats(buckets.length);

  for (const appointment of chartAppointments) {
    if (!appointment.booking || appointment.booking.status === "CANCELLED") {
      continue;
    }

    const appointmentDate = DateTime.fromJSDate(appointment.startTime).setZone(
      branch.timeZone,
    );
    const bucketIndex = findBucketIndex(buckets, appointmentDate);

    if (bucketIndex === -1) continue;

    const stats = bucketStats[bucketIndex];
    const bucket = buckets[bucketIndex];

    stats.bookings++;
    if (appointment.booking.customerId) {
      stats.customers.add(appointment.booking.customerId);
    }

    if (bucket.isForecast) {
      stats.revenue += appointment.booking.service?.price ?? 0;
    } else if (
      appointment.booking.status === "CONFIRMED" ||
      appointment.booking.status === "COMPLETED"
    ) {
      stats.revenue += appointment.booking.service?.price ?? 0;
    }
  }

  for (const customer of newCustomersThisPeriod) {
    const customerDate = DateTime.fromJSDate(customer.createdAt).setZone(
      branch.timeZone,
    );
    const bucketIndex = findBucketIndex(buckets, customerDate);
    const bucket = bucketIndex === -1 ? undefined : buckets[bucketIndex];

    if (bucket && !bucket.isForecast) {
      bucketStats[bucketIndex].newCustomers++;
    }
  }

  const actualBucketStats = bucketStats.filter(
    (_, index) => !buckets[index].isForecast,
  );
  const lookback = actualBucketStats.slice(-4);
  const fallback = {
    bookings:
      lookback.length > 0
        ? Math.round(
            lookback.reduce((sum, stats) => sum + stats.bookings, 0) /
              lookback.length,
          )
        : 0,
    revenue:
      lookback.length > 0
        ? Math.round(
            (lookback.reduce((sum, stats) => sum + stats.revenue, 0) /
              lookback.length) *
              100,
          ) / 100
        : 0,
    customers:
      lookback.length > 0
        ? Math.round(
            lookback.reduce((sum, stats) => sum + stats.customers.size, 0) /
              lookback.length,
          )
        : 0,
    newCustomers:
      lookback.length > 0
        ? Math.round(
            lookback.reduce((sum, stats) => sum + stats.newCustomers, 0) /
              lookback.length,
          )
        : 0,
  };

  const points = buckets.map((bucket, index) => {
    const stats = bucketStats[index];
    const hasBookedAppointments = stats.bookings > 0;
    const useAverage = bucket.isForecast && !hasBookedAppointments;

    return {
      date: bucket.start.toUTC().toJSDate(),
      end: bucket.end.toUTC().toJSDate(),
      label: bucket.label,
      isForecast: bucket.isForecast,
      basis: bucket.isForecast
        ? hasBookedAppointments
          ? ("booked" as const)
          : ("average" as const)
        : undefined,
      bookings: useAverage ? fallback.bookings : stats.bookings,
      revenue: useAverage ? fallback.revenue : stats.revenue,
      customers: useAverage ? fallback.customers : stats.customers.size,
      newCustomers: bucket.isForecast
        ? fallback.newCustomers
        : stats.newCustomers,
    };
  });

  return {
    organizationId,
    timeZone: branch.timeZone,
    currentLocalTime: now.toISO(),
    dateRange: {
      start: startOfPeriod.toISO(),
      end: endOfPeriod.toISO(),
    },
    stats: {
      appointments: {
        current: activeCurrentAppointments.length,
        change: Math.round(appointmentChange),
      },
      revenue: {
        current: currentPeriodRevenue,
        change: Math.round(revenueChange),
      },
      customers: {
        current: totalCustomersThisPeriod,
        change: Math.round(customerChange),
      },
      newCustomers: {
        current: newCustomersThisPeriod.length,
        change: Math.round(newCustomerChange),
      },
    },
    chartData: {
      granularity,
      points,
      customerTypes: {
        new: newCustomersThisPeriod.length,
        returning: returningCustomers,
      },
    },
  };
};
