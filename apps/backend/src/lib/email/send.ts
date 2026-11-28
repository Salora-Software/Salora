import { isRetryableEmailError, sendEmailWithFailover } from "@salora/mailer";

import type {
  EmailContext,
  EmailTargetAudience,
  EmailTemplateType,
} from "./types";
import { getCredentials } from "./credentials";
import { resolveTemplateEmail } from "./template-email";

const DEFAULT_SENDER = "noreply@salora.app";

export interface SendTemplateEmailParams {
  templateType: EmailTemplateType;
  organizationId: string;
  bookingId: string;
  targets: {
    customerEmail?: string | null;
    employeeEmail?: string | null;
  };
}

export interface SendTestEmailParams {
  templateType: string;
  organizationId: string;
  recipientEmail: string;
  targetAudience?: EmailTargetAudience;
}

const getAudiences = (
  params: SendTemplateEmailParams,
): EmailTargetAudience[] => {
  const audiences: EmailTargetAudience[] = [];
  if (params.targets.customerEmail) audiences.push("CUSTOMER");
  if (params.targets.employeeEmail) audiences.push("EMPLOYEE");
  return audiences;
};

/**
 * Resolves and sends the email(s) for a booking event. Never throws: failures
 * are logged so this can safely be handed to `waitUntil`.
 */
export const sendTemplateEmail = async (
  ctx: EmailContext,
  params: SendTemplateEmailParams,
): Promise<void> => {
  const { db, env, auth, logger } = ctx;
  const logContext = {
    organizationId: params.organizationId,
    bookingId: params.bookingId,
    templateType: params.templateType,
  };

  try {
    const audiences = getAudiences(params);
    if (audiences.length === 0) return;

    const credentials = await getCredentials(db, env, params.organizationId);
    if (credentials.length === 0) {
      logger.error(logContext, "No SMTP credentials available, skipping email");
      return;
    }

    for (const targetAudience of audiences) {
      try {
        const renderedEmail = await resolveTemplateEmail(
          {
            templateType: params.templateType,
            organizationId: params.organizationId,
            bookingId: params.bookingId,
            targetAudience,
          },
          { db, env, auth },
        );

        if (!renderedEmail) {
          logger.info(
            { ...logContext, targetAudience },
            "Email skipped because the template is disabled",
          );
          continue;
        }

        const result = await sendEmailWithFailover({
          senderName: renderedEmail.senderName,
          from: renderedEmail.from || env.MAIL_EMAIL_SENDER || DEFAULT_SENDER,
          to: renderedEmail.to,
          subject: renderedEmail.subject,
          body: renderedEmail.body,
          credentials,
        });

        logger.info(
          { ...logContext, targetAudience, provider: result.provider },
          "Email sent",
        );
      } catch (error) {
        logger.error(
          {
            ...logContext,
            targetAudience,
            retryable: isRetryableEmailError(error),
            error,
          },
          "Email delivery failed",
        );
      }
    }
  } catch (error) {
    logger.error({ ...logContext, error }, "Email dispatch failed");
  }
};

/**
 * Renders the selected template with sample data and sends it to the given
 * address. Throws on failure so the caller can surface the error to the user.
 */
export const sendTestEmail = async (
  ctx: EmailContext,
  params: SendTestEmailParams,
): Promise<void> => {
  const { db, env, auth, logger } = ctx;

  try {
    // Test emails only use the organization's own SMTP so the shared fallback
    // relay can't be used to send arbitrary mail to arbitrary addresses.
    const credentials = await getCredentials(db, env, params.organizationId, {
      includeFallback: false,
    });
    if (credentials.length === 0) {
      throw new Error("smtp_not_configured");
    }

    const renderedEmail = await resolveTemplateEmail(
      {
        templateType: params.templateType,
        organizationId: params.organizationId,
        eventType: "TEST_TEMPLATE",
        targetAudience: params.targetAudience ?? "CUSTOMER",
        recipientEmail: params.recipientEmail,
      },
      { db, env, auth },
    );

    if (!renderedEmail) {
      throw new Error("template_disabled");
    }

    const result = await sendEmailWithFailover({
      senderName: renderedEmail.senderName,
      from: renderedEmail.from || env.MAIL_EMAIL_SENDER || DEFAULT_SENDER,
      to: renderedEmail.to,
      subject: renderedEmail.subject,
      body: renderedEmail.body,
      credentials,
    });

    logger.info(
      {
        organizationId: params.organizationId,
        templateType: params.templateType,
        provider: result.provider,
      },
      "Test email sent",
    );
  } catch (error) {
    logger.error(
      { organizationId: params.organizationId, error },
      "Test email failed",
    );
    throw error;
  }
};
