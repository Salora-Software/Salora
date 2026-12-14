import { toast } from 'svelte-sonner';
import type { DateValue } from '@internationalized/date';
import { DateTime, Interval } from 'luxon';
import type { RouterOutput, AppRouter, ORPCClient, ORPCRouterOutput } from '@salora/shared-types';
import type { createTRPCProxyClient } from '@trpc/client';
import { normalizePhoneForSubmit } from '$lib/phone.js';

export type TRPCClient = ReturnType<typeof createTRPCProxyClient<AppRouter>>;

export interface BookingValues {
	appointment: {
		value: string;
		employeeId: string;
	};
	date: {
		loading: boolean;
		placeholder: DateValue | undefined;
		calendarValue: DateValue | undefined;
		timeValue: Interval | undefined;
	};
	contact: {
		firstName: string;
		lastName: string;
		email: string;
		phone: string;
		notes: string;
	};
}

export interface BookingButton {
	icon: any;
	name: string;
	description: string | (() => string);
	active: boolean;
	selected: boolean;
	onNext?: () => Promise<boolean>;
}

// Caches
const occupancyCache = new Map<string, RouterOutput['appointment']['getOccupancy']>();

export async function loadOccupancy(
	orpc: ORPCClient,
	year: number,
	month: number,
	serviceId: string,
	branchId: string,
	timeZone: string
): Promise<RouterOutput['appointment']['getOccupancy'] | undefined> {
	const key = `${year}-${month}-${serviceId}-${branchId}`;
	if (occupancyCache.has(key)) return occupancyCache.get(key);

	const start = DateTime.fromObject({ year, month, day: 1 }, { zone: timeZone }).startOf('month');
	const end = start.endOf('month');

	try {
		const response = await orpc.v1.appointment.getOccupancy({
			branchId: branchId,
			serviceId,
			range: Interval.fromDateTimes(start, end).toISO()
		});
		occupancyCache.set(key, response);
		return response;
	} catch (e) {
		console.error('Failed to load occupancy', e);
		return undefined;
	}
}

export async function loadDayAvailability(
	orpc: ORPCClient,
	date: DateTime,
	serviceId: string,
	branchId: string
): Promise<ORPCRouterOutput['v1']['appointment']['getAvailability'] | undefined> {
	const response = await orpc.v1.appointment.getAvailability({
		branchId,
		serviceId,
		date: date.toISODate()!
	});
	return response;
}

export async function createBooking(
	orpc: ORPCClient,
	values: BookingValues,
	branch: ORPCRouterOutput['v1']['organisation']['getOrganisation']
): Promise<{ success: boolean; employeeId?: string }> {
	const phone = normalizePhoneForSubmit(values.contact.phone || '');

	let date = values.date.timeValue?.start;
	if (!date) {
		toast.error('Please select a valid date and time.');
		return { success: false };
	}
	try {
		const response = await orpc.v1.appointment.createBooking({
			serviceId: values.appointment.value,
			organizationId: branch.id,
			date: date.toJSDate(),
			contact: {
				email: values.contact.email,
				phone,
				firstName: values.contact.firstName,
				lastName: values.contact.lastName,
				notes: values.contact.notes
			}
		});

		return {
			success: true,
			employeeId: response.booking.employeeId!
		};
	} catch (error) {
		return { success: false };
	}
}

export function validateBookingStep(
	stepName: string,
	values: BookingValues,
	requiredFields: string[] = ['firstName', 'lastName', 'email']
): boolean {
	switch (stepName) {
		case 'Afspraak':
			return !!values.appointment.value;
		case 'Datum & Tijd':
			return !!(values.date.calendarValue && values.date.timeValue);
		case 'Jouw informatie':
			return requiredFields.every((field) => {
				const value = values.contact[field as keyof BookingValues['contact']];
				return typeof value === 'string' && value.trim().length > 0;
			});
		default:
			return true;
	}
}

export function saveContactToLocalStorage(contact: BookingValues['contact']): void {
	localStorage.setItem('contact', JSON.stringify(contact));
}

export function loadContactFromLocalStorage(): BookingValues['contact'] | null {
	const storedContact = localStorage.getItem('contact');
	return storedContact ? JSON.parse(storedContact) : null;
}

export function resolveServicePriceForDate(
	service:
		| {
				price: number;
				pendingPrice?: number | null;
				pendingPriceEffectiveAt?: Date | string | null;
		  }
		| null
		| undefined,
	appointmentStart?: Date | string | null
): number {
	if (!service) return 0;

	if (
		service.pendingPrice == null ||
		!service.pendingPriceEffectiveAt ||
		!appointmentStart
	) {
		return service.price;
	}

	const effectiveAt = new Date(service.pendingPriceEffectiveAt).getTime();
	const start = new Date(appointmentStart).getTime();

	return start >= effectiveAt ? service.pendingPrice : service.price;
}
