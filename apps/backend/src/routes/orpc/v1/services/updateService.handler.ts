import { ORPCError } from "@orpc/server";
import { schema } from "@salora/database";
import { and, eq } from "drizzle-orm";
import type { BatchItem } from "drizzle-orm/batch";
import { protectedBase } from "../../bases/protected";
import {
  isEffectiveDateInPast,
  normalizeServicePricing,
  parseServicePriceEffectiveDate,
} from "@/lib/service-pricing";
import {
  updateServiceInputSchema,
  updateServiceOutputSchema,
} from "./updateService.schema";

export const updateServiceHandler = protectedBase
  .route({ method: "PATCH" })
  .input(updateServiceInputSchema)
  .output(updateServiceOutputSchema)
  .handler(
    async ({
      input,
      context: {
        var: { drizzle: db },
        session,
      },
    }) => {
      // 1. Check toegang tot de organisatie
      const member = await db.query.member.findFirst({
        where: and(
          eq(schema.member.organizationId, input.organizationId),
          eq(schema.member.userId, session.user.id),
        ),
      });

      if (!member) {
        throw new ORPCError("FORBIDDEN", {
          message: "Je hebt geen toegang tot deze organisatie.",
        });
      }

      // 2. Check of de service bestaat en bij deze organisatie hoort
      const existingService = await db.query.service.findFirst({
        where: and(
          eq(schema.service.id, input.id),
          eq(schema.service.organizationId, input.organizationId),
        ),
      });

      if (!existingService) {
        throw new ORPCError("NOT_FOUND", {
          message: "Service niet gevonden.",
        });
      }

      const {
        id,
        organizationId,
        employeeIds,
        pendingPrice: pendingPriceInput,
        pendingPriceEffectiveAt: pendingDateInput,
        ...updateData
      } = input;

      const organization = await db.query.organization.findFirst({
        where: eq(schema.organization.id, organizationId),
      });

      if (!organization) {
        throw new ORPCError("NOT_FOUND", {
          message: "Organisatie niet gevonden.",
        });
      }

      const now = new Date();
      const normalized = normalizeServicePricing(existingService, now);
      const serviceUpdate: {
        name?: string;
        duration?: number;
        price?: number;
        sortingIndex?: number;
        pendingPrice?: number | null;
        pendingPriceEffectiveAt?: Date | null;
      } = { ...updateData };

      // Persist a pending change that has already become due.
      if (
        normalized.price !== existingService.price ||
        normalized.pendingPrice !== existingService.pendingPrice ||
        normalized.pendingPriceEffectiveAt !== existingService.pendingPriceEffectiveAt
      ) {
        serviceUpdate.price = normalized.price;
        serviceUpdate.pendingPrice = normalized.pendingPrice;
        serviceUpdate.pendingPriceEffectiveAt =
          normalized.pendingPriceEffectiveAt;
      }

      const hasPendingInput =
        pendingPriceInput !== undefined || pendingDateInput !== undefined;

      if (hasPendingInput) {
        const nextPendingPrice = pendingPriceInput ?? null;
        const nextPendingDate = pendingDateInput ?? null;

        if ((nextPendingPrice === null) !== (nextPendingDate === null)) {
          throw new ORPCError("BAD_REQUEST", {
            message: "Vul zowel de nieuwe prijs als de ingangsdatum in.",
          });
        }

        if (nextPendingPrice === null) {
          serviceUpdate.pendingPrice = null;
          serviceUpdate.pendingPriceEffectiveAt = null;
        } else {
          const effectiveAt = parseServicePriceEffectiveDate(
            nextPendingDate!,
            organization.timeZone,
          );

          if (!effectiveAt) {
            throw new ORPCError("BAD_REQUEST", {
              message: "Ongeldige ingangsdatum.",
            });
          }

          if (isEffectiveDateInPast(effectiveAt, now, organization.timeZone)) {
            throw new ORPCError("BAD_REQUEST", {
              message: "De ingangsdatum kan niet in het verleden liggen.",
            });
          }

          // A change scheduled for today applies immediately.
          if (effectiveAt.getTime() <= now.getTime()) {
            serviceUpdate.price = nextPendingPrice;
            serviceUpdate.pendingPrice = null;
            serviceUpdate.pendingPriceEffectiveAt = null;
          } else {
            serviceUpdate.pendingPrice = nextPendingPrice;
            serviceUpdate.pendingPriceEffectiveAt = effectiveAt;
          }
        }
      }

      // 3. Update service en synchroniseer employee-koppelingen.
      // D1 does not support interactive transactions (BEGIN/SAVEPOINT);
      // `batch` runs the statements atomically in a single implicit transaction.
      const statements: BatchItem<"sqlite">[] = [];

      if (Object.keys(serviceUpdate).length > 0) {
        statements.push(
          db
            .update(schema.service)
            .set(serviceUpdate)
            .where(eq(schema.service.id, id)),
        );
      }

      if (employeeIds !== undefined) {
        // Verwijder oude koppelingen
        statements.push(
          db
            .delete(schema.employeeService)
            .where(eq(schema.employeeService.serviceId, id)),
        );

        // Voeg nieuwe koppelingen toe
        if (employeeIds.length > 0) {
          statements.push(
            db.insert(schema.employeeService).values(
              employeeIds.map((memberId) => ({
                serviceId: id,
                memberId,
              })),
            ),
          );
        }
      }

      if (statements.length > 0) {
        await db.batch(
          statements as [BatchItem<"sqlite">, ...BatchItem<"sqlite">[]],
        );
      }

      // 4. Haal de bijgewerkte service op voor de output
      const updatedService = await db.query.service.findFirst({
        where: eq(schema.service.id, id),
        with: {
          employeeServices: {
            with: {
              member: {
                with: {
                  user: true,
                },
              },
            },
          },
        },
      });

      if (!updatedService) {
        throw new ORPCError("INTERNAL_SERVER_ERROR", {
          message: "Bijgewerkte service kon niet worden opgehaald.",
        });
      }

      const { employeeServices, ...rest } = updatedService;
      const outputPricing = normalizeServicePricing(updatedService);

      return {
        ...rest,
        price: outputPricing.price,
        pendingPrice: outputPricing.pendingPrice,
        pendingPriceEffectiveAt: outputPricing.pendingPriceEffectiveAt,
        employees: employeeServices.map((es) => ({
          id: es.member.id,
          name: es.member.user?.name ?? "",
        })),
      };
    },
  );
