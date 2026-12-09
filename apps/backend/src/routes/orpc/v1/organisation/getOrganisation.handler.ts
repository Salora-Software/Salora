import { ORPCError } from "@orpc/server";
import { schema, parseRequiredBookingFields } from "@salora/database";
import { eq } from "drizzle-orm";

import { base } from "../../bases/public";
import { normalizeServicePricing } from "@/lib/service-pricing";
import {
  getOrganizationInputSchema,
  getOrganizationOutputSchema,
} from "./getOrganisation.schema";

export const getOrganizationHandler = base
  .route({ method: "GET" })
  .input(getOrganizationInputSchema)
  .output(getOrganizationOutputSchema)
  .handler(
    async ({
      input: { id },
      context: {
        var: { drizzle: db },
      },
    }) => {
      const organization = await db.query.organization.findFirst({
        where: eq(schema.organization.id, id),
        with: {
          services: true,
          members: {
            with: {
              user: true,
            },
          },
        },
      });

      if (!organization) {
        throw new ORPCError("NOT_FOUND", { message: "Organization not found" });
      }

      return {
        id: organization.id,
        name: organization.name,
        email: organization.email,
        phone: organization.phone,
        timeZone: organization.timeZone,
        location: organization.location,
        minimumBookingTime: organization.minimumBookingTime ?? 0,
        bookingPeriod: organization.bookingPeriod ?? 30,
        logo: organization.logo,
        website: organization.website,
        requiredBookingFields: parseRequiredBookingFields(
          organization.requiredBookingFields,
        ),
        services: (organization.services || []).map((service) => {
          const pricing = normalizeServicePricing(service);

          return {
            id: service.id,
            name: service.name,
            price: pricing.price,
            pendingPrice: pricing.pendingPrice,
            pendingPriceEffectiveAt: pricing.pendingPriceEffectiveAt,
            description: service.description,
            duration: service.duration,
          };
        }),
        members: organization.members || [],
      };
    },
  );
