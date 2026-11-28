import { ORPCError } from "@orpc/server";
import { DateTime, Interval } from "luxon";
import { schema, type DatabaseType } from "@salora/database";
import { eq } from "drizzle-orm";
import { getIntervalsForDate } from "@salora/availability";
import {
  mapToBlockedPeriods,
  IntervalUtils,
  type BlockedPeriod,
  type ConfiguredEngine,
} from "@salora/scheduler";

export const fetchBookingData = async (
  db: DatabaseType,
  organizationId: string,
  serviceId: string,
  searchSpan: Interval,
) => {
  const [organization, service] = await Promise.all([
    db.query.organization.findFirst({
      where: eq(schema.organization.id, organizationId),
      with: { openingTimes: true },
    }),
    db.query.service.findFirst({
      where: eq(schema.service.id, serviceId),
    }),
  ]);

  if (!organization || !service) {
    throw new ORPCError("NOT_FOUND", {
      message: "Organization or service not found",
    });
  }

  const employees = await db.query.employeeService.findMany({
    where: eq(schema.employeeService.serviceId, serviceId),
    with: {
      member: {
        with: {
          availabilities: true,
          calendarItems: {
            where: (items, { and, lt, gt }) =>
              and(
                lt(items.startTime, searchSpan.end!.toJSDate()),
                gt(items.endTime, searchSpan.start!.toJSDate()),
              ),
          },
        },
      },
    },
  });

  // Cancelled bookings must not block slots, but filtering them in SQL with a
  // `NOT IN (subquery)` would also drop every row whose `bookingId` is NULL
  // (time-off items), because `NULL NOT IN (...)` is never true. Filter in
  // memory instead so time-off entries survive.
  const cancelledBookings = await db.query.booking.findMany({
    where: eq(schema.booking.status, "CANCELLED"),
    columns: { id: true },
  });
  const cancelledBookingIds = new Set(cancelledBookings.map((b) => b.id));

  for (const employee of employees) {
    if (!employee.member?.calendarItems) continue;
    employee.member.calendarItems = employee.member.calendarItems.filter(
      (item) => !item.bookingId || !cancelledBookingIds.has(item.bookingId),
    );
  }

  return { organization, service, employees };
};

export const calculateEmployeeSlots = (
  employees: Array<{ member: any }>,
  engine: ConfiguredEngine<any>,
  searchSpan: Interval,
  orgIntervals: Interval[],
  targetDate: DateTime,
  timeZone: string,
) => {
  return employees.map(({ member }) => {
    const employeeIntervals = getIntervalsForDate(
      member.availabilities,
      targetDate,
      timeZone,
    );
    const workingIntervals = IntervalUtils.intersect(
      orgIntervals,
      employeeIntervals,
    );

    const unavailabilityBlocks: BlockedPeriod[] = IntervalUtils.subtract(
      [searchSpan],
      workingIntervals,
    ).map((interval, idx) => ({
      id: `unavailable-${member.id}-${idx}`,
      interval,
      metadata: { type: "UNAVAILABLE" },
    }));

    const calendarItems = member.calendarItems.map((item: any) => ({
      ...item,
      startTime: item.startTime,
      endTime: item.endTime,
    }));

    const { intervals } = engine.getAvailableSlots({
      searchSpan,
      blockedPeriods: [
        ...unavailabilityBlocks,
        ...mapToBlockedPeriods(calendarItems, "type"),
      ],
    });

    return {
      employeeId: member.id,
      intervals,
      calendarItems: mapToBlockedPeriods(calendarItems, "type").flatMap(
        (period) => period.interval,
      ),
    };
  });
};
