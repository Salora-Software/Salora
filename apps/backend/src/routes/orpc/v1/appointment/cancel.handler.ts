import { ORPCError } from "@orpc/server";
import { DateTime } from "luxon";
import { schema } from "@salora/database";
import { eq } from "drizzle-orm";

import { protectedBase } from "../../bases/protected";
import { sendTemplateEmail } from "@/lib/email";

import { cancelAppointmentInputSchema } from "./booking.schema";

export const cancelAppointmentHandler = protectedBase
  .route({ method: "POST" })
  .input(cancelAppointmentInputSchema)
  .handler(
    async ({
      input: { appointmentId, branchId },
      context: {
        var: { drizzle: db, auth, env, logger, waitUntil },
        session,
      },
    }) => {
      const customer = await db.query.customer.findFirst({
        where: (customerTable, { eq }) =>
          eq(customerTable.userId, session.user.id),
      });

      const organization = await db.query.organization.findFirst({
        where: (organizationTable, { eq }) =>
          eq(organizationTable.id, branchId),
      });

      if (!organization) {
        throw new ORPCError("NOT_FOUND", { message: "branch_not_found" });
      }

      const calendarItem = await db.query.calendarItem.findFirst({
        where: (calendarItemTable, { eq }) =>
          eq(calendarItemTable.id, appointmentId),
        with: {
          booking: {
            with: {
              customer: true,
              employee: {
                with: {
                  user: true,
                },
              },
            },
          },
        },
      });

      if (!calendarItem || !calendarItem.booking) {
        throw new ORPCError("NOT_FOUND", { message: "appointment_not_found" });
      }

      const booking = calendarItem.booking;

      const isOwnerById = Boolean(
        customer?.id && booking.customerId === customer.id,
      );
      const isOwnerByEmail = Boolean(
        session.user?.email && booking.customer?.email === session.user.email,
      );

      if (!isOwnerById && !isOwnerByEmail) {
        throw new ORPCError("FORBIDDEN", {
          message: "not_allowed_to_cancel_this_appointment",
        });
      }

      const endTime = DateTime.fromJSDate(calendarItem.endTime);
      const now = DateTime.now();
      if (endTime < now) {
        throw new ORPCError("BAD_REQUEST", {
          message: "cannot_cancel_past_appointment",
        });
      }

      await db
        .update(schema.booking)
        .set({ status: "CANCELLED" })
        .where(eq(schema.booking.id, calendarItem.bookingId!));

      waitUntil(
        sendTemplateEmail(
          { db, env, auth, logger },
          {
            templateType: "EMAIL_CANCELED",
            organizationId: branchId,
            bookingId: booking.id,
            targets: {
              customerEmail: booking.customer?.email,
              employeeEmail: booking.employee?.user?.email,
            },
          },
        ),
      );

      return { success: true };
    },
  );
