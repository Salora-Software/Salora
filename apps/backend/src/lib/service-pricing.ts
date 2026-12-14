import { DateTime } from "luxon";

export type ServicePricing = {
  price: number;
  pendingPrice: number | null;
  pendingPriceEffectiveAt: Date | null;
};

export type NormalizedServicePricing = {
  price: number;
  pendingPrice: number | null;
  pendingPriceEffectiveAt: Date | null;
};

/**
 * Collapses a pending price change into `price` once its effective date has
 * passed. This is computed on read so no cron job is needed.
 */
export const normalizeServicePricing = (
  service: ServicePricing,
  now: Date = new Date(),
): NormalizedServicePricing => {
  const effectiveAt = service.pendingPriceEffectiveAt;

  if (
    service.pendingPrice != null &&
    effectiveAt &&
    effectiveAt.getTime() <= now.getTime()
  ) {
    return {
      price: service.pendingPrice,
      pendingPrice: null,
      pendingPriceEffectiveAt: null,
    };
  }

  return {
    price: service.price,
    pendingPrice: service.pendingPrice ?? null,
    pendingPriceEffectiveAt: effectiveAt ?? null,
  };
};

/**
 * Resolves the price that applies to a booking based on the appointment
 * start time. The current price applies until the pending change is effective.
 */
export const resolveServicePriceForDate = (
  service: ServicePricing,
  appointmentStart: Date,
  now: Date = new Date(),
): number => {
  const normalized = normalizeServicePricing(service, now);

  if (
    normalized.pendingPrice != null &&
    normalized.pendingPriceEffectiveAt &&
    appointmentStart.getTime() >= normalized.pendingPriceEffectiveAt.getTime()
  ) {
    return normalized.pendingPrice;
  }

  return normalized.price;
};

/**
 * Parses an admin supplied `YYYY-MM-DD` date into the start of that day in the
 * organization timezone.
 */
export const parseServicePriceEffectiveDate = (
  value: string,
  timeZone: string,
): Date | null => {
  const parsed = DateTime.fromISO(value, { zone: timeZone }).startOf("day");
  return parsed.isValid ? parsed.toJSDate() : null;
};

/**
 * A date in the past would reprice nothing (existing bookings keep their
 * price) but would be confusing, so scheduled changes must start today or
 * later.
 */
export const isEffectiveDateInPast = (
  effectiveAt: Date,
  now: Date = new Date(),
  timeZone: string,
): boolean => {
  const startOfToday = DateTime.fromJSDate(now)
    .setZone(timeZone)
    .startOf("day")
    .toJSDate();

  return effectiveAt.getTime() < startOfToday.getTime();
};
