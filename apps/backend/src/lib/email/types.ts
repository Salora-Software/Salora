import type { DatabaseType } from "@salora/database";

import type { AuthInstance } from "@/lib/factory";
import type { Env } from "@/lib/env";
import type { Logger } from "@/lib/log";

export type EmailTemplateType =
  "EMAIL_APPROVED" | "EMAIL_DENIED" | "EMAIL_CANCELED" | "EMAIL_CREATED";

export type EmailTargetAudience = "CUSTOMER" | "EMPLOYEE";

export interface TemplateEmailRequest {
  templateType: string;
  organizationId: string;
  bookingId?: string;
  targetAudience?: EmailTargetAudience;
  eventType?: "TEST_TEMPLATE" | string;
  /** Overrides the recipient for test templates. */
  recipientEmail?: string;
}

export interface EmailContext {
  db: DatabaseType;
  env: Env;
  auth: AuthInstance;
  logger: Logger;
}
