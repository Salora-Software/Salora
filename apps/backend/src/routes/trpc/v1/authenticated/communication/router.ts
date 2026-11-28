import { z } from 'zod';
import { router as createRouter, privateProcedure } from '@/middleware/trpc';
import { TRPCError } from '@trpc/server';
import { schema } from '@salora/database';
import { eq, and } from 'drizzle-orm';
import {
	getAllowedTemplateVariablePaths,
	validateTemplateRecordVariables,
	validateTemplateVariables
} from '@salora/emails';
import { sendTestEmail } from '@/lib/email';


const getDefaultSubject = (templateType: string): string => {
	switch (templateType) {
		case 'EMAIL_APPROVED':
			return 'Je afspraak is bevestigd';
		case 'EMAIL_CANCELED':
			return 'Je afspraak is geannuleerd';
		case 'EMAIL_DENIED':
			return 'Update over je afspraak';
		case 'EMAIL_CREATED':
			return 'Je afspraakaanvraag is ontvangen';
		default:
			return 'Update over je afspraak';
	}
};

const getDefaultHeading = (templateType: string): string => {
	switch (templateType) {
		case 'EMAIL_APPROVED':
			return 'Afspraak Bevestigd';
		case 'EMAIL_CANCELED':
			return 'Afspraak Geannuleerd';
		case 'EMAIL_DENIED':
			return 'Afspraak Gewijzigd';
		case 'EMAIL_CREATED':
			return 'Afspraak In Behandeling';
		default:
			return 'Afspraak Update';
	}
};

const getDefaultContent = (templateType: string): string => {
	switch (templateType) {
		case 'EMAIL_CREATED':
			return 'Beste {{ customer.name }},\n\nJe afspraakaanvraag is ontvangen en wacht op goedkeuring.';
		case 'EMAIL_CANCELED':
			return 'Beste {{ customer.name }},\n\nJe afspraak is geannuleerd.';
		case 'EMAIL_APPROVED':
			return 'Beste {{ customer.name }},\n\nJe afspraak is bevestigd.';
		default:
			return 'Beste {{ customer.name }},\n\nEr is een update over je afspraak.';
	}
};

const getDefaultTemplateBody = (templateType: string): string => {
	return JSON.stringify({
		companyName: 'Salora Beauty',
		heading: getDefaultHeading(templateType),
		content: getDefaultContent(templateType),
		buttonText: 'Bekijk Afspraak'
	});
};

const parseTemplateBody = (body?: string | null): Record<string, unknown> => {
	if (!body) return {};

	try {
		const parsed = JSON.parse(body) as unknown;
		if (typeof parsed === 'object' && parsed !== null) {
			return parsed as Record<string, unknown>;
		}
	} catch {
		return { content: body };
	}

	return {};
};

const getTemplateVariableWarnings = (
	target: string,
	subject: string,
	bodyRecord: Record<string, unknown>
): string[] => {
	const audience = target === 'EMPLOYEE' ? 'EMPLOYEE' : 'CUSTOMER';
	const allowedPaths = getAllowedTemplateVariablePaths(audience);
	const subjectValidation = validateTemplateVariables(subject, allowedPaths);
	const bodyValidation = validateTemplateRecordVariables(bodyRecord, allowedPaths);
	const unknown = [...new Set([...subjectValidation.unknown, ...bodyValidation.unknown])];

	return unknown.map(
		(path) =>
			`Onbekende variabele: {{ ${path} }}. Gebruik dot-path variabelen zoals {{ customer.name }}.`
	);
};

export const router = createRouter({
	getTemplates: privateProcedure
		.input(z.object({ organizationId: z.string() }))
		.query(async ({ ctx: { db }, input }) => {
			const templates = await db
				.select()
				.from(schema.template)
				.where(eq(schema.template.organizationId, input.organizationId));
			return templates;
		}),
	updateTemplateStatus: privateProcedure
		.input(
			z.object({
				type: z.string(),
				target: z.string(),
				enabled: z.boolean()
			})
		)
		.output(z.any())
		.mutation(async ({ ctx: { db, session }, input }) => {
			const orgId = session.session.activeOrganizationId!;
			const updated = await db
				.update(schema.template)
				.set({ enabled: input.enabled })
				.where(
					and(
						eq(schema.template.type, input.type),
						eq(schema.template.target, input.target),
						eq(schema.template.organizationId, orgId)
					)
				)
				.returning();

			if (updated.length === 0) {
				const [created] = await db
					.insert(schema.template)
					.values({
						id: crypto.randomUUID(),
						type: input.type,
						target: input.target,
						organizationId: orgId,
						subject: getDefaultSubject(input.type),
						body: getDefaultTemplateBody(input.type),
						enabled: input.enabled,
						updatedAt: new Date()
					})
					.returning();

				if (!created) {
					throw new TRPCError({
						code: 'INTERNAL_SERVER_ERROR',
						message: 'template_create_failed'
					});
				}

				return [created];
			}

			return updated;
		}),
	upsertTemplate: privateProcedure
		.input(
			z.object({
				type: z.string(),
				subject: z.string(),
				body: z.string(),
				target: z.string()
			})
		)
		.output(z.any())
		.mutation(async ({ ctx: { db, session }, input }) => {
			// Upsert template by (type, target, organizationId)
			const parsedBody = parseTemplateBody(input.body);
			const warnings = getTemplateVariableWarnings(input.target, input.subject, parsedBody);
			const orgId = session.session.activeOrganizationId!;

			const existingTemplate = await db.query.template.findFirst({
				where: and(
					eq(schema.template.type, input.type),
					eq(schema.template.target, input.target),
					eq(schema.template.organizationId, orgId)
				)
			});

			if (existingTemplate) {
				await db
					.update(schema.template)
					.set({
						subject: input.subject,
						body: input.body,
						updatedAt: new Date()
					})
					.where(eq(schema.template.id, existingTemplate.id));
			} else {
				await db.insert(schema.template).values({
					id: crypto.randomUUID(),
					type: input.type,
					target: input.target,
					organizationId: orgId,
					subject: input.subject,
					body: input.body,
					enabled: true,
					updatedAt: new Date()
				});
			}

			return {
				success: true,
				warnings
			};
		}),
	sendTestEmail: privateProcedure
		.input(
			z.object({
				organizationId: z.string().optional(),
				templateType: z.string(),
				target: z.enum(['CUSTOMER', 'EMPLOYEE']).optional(),
				email: z.string().email()
			})
		)
		.output(z.any())
		.mutation(async ({ ctx: { db, session, env, auth, logger }, input }) => {
			const organizationId = input.organizationId ?? session.session.activeOrganizationId;
			if (!organizationId) {
				throw new TRPCError({
					code: 'BAD_REQUEST',
					message: 'organization_required'
				});
			}

			const organization = await db.query.organization.findFirst({
				where: eq(schema.organization.id, organizationId)
			});
			if (!organization) {
				throw new TRPCError({
					code: 'NOT_FOUND',
					message: 'branch_not_found'
				});
			}

			try {
				await sendTestEmail(
					{ db, env, auth, logger },
					{
						templateType: input.templateType,
						organizationId,
						recipientEmail: input.email,
						targetAudience: input.target
					}
				);
			} catch (error) {
				const message = error instanceof Error ? error.message : 'email_send_failed';
				throw new TRPCError({
					code: 'PRECONDITION_FAILED',
					message
				});
			}

			return { success: true };
		}),
	getCommunications: privateProcedure
		.input(z.object({}))
		.output(
			z.array(
				z
					.object({
						enabled: z.boolean(),
						type: z.string(),
						smtpServer: z.string().optional(),
						smtpPort: z.number().optional(),
						smtpUsername: z.string().optional(),
						smtpPassword: z.string().optional(),
						smsProvider: z.string().optional(),
						smsApiKey: z.string().optional(),
						smtpEmail: z.string().optional()
					})
					.refine((data) => {
						if (data.type === 'email') {
							return (
								data.smtpServer?.trim() &&
								(data.smtpPort === undefined || data.smtpPort) &&
								data.smtpUsername?.trim() &&
								data.smtpPassword?.trim()
							);
						}
						if (data.type === 'sms') {
							return data.smsProvider && data.smsApiKey;
						}
						return true;
					})
			)
		)
		//@ts-ignore
		.query(async ({ ctx: { db, session } }) => {
			const organizationId = session.session.activeOrganizationId!;
			const communications = await db
				.select()
				.from(schema.communicationSetting)
				.where(eq(schema.communicationSetting.organizationId, organizationId));

			return communications.map((communication) => {
				const settings = communication.settings;
				return {
					enabled: !!communication.enabled,
					type: communication.type,
					smtpServer: settings.smtpServer,
					smtpPort: settings.smtpPort,
					smtpUsername: settings.smtpUsername,
					smtpPassword: settings.smtpPassword,
					smsProvider: settings.smsProvider,
					smsApiKey: settings.smsApiKey,
					smtpEmail: settings.smtpEmail
				};
			});
		}),
	saveCommunications: privateProcedure
		.input(
			z.object({
				organizationId: z.string(),
				communications: z.array(
					z
						.object({
							enabled: z.boolean(),
							type: z.string(),
							smtpServer: z.string().optional(),
							smtpPort: z
								.number()
								.optional()
								.refine((port) => !port || (port > 0 && port <= 65535), {
									message: 'invalid_port'
								}),
							smtpUsername: z.string().optional(),
							smtpPassword: z.string().optional(),
							smsProvider: z.string().optional(),
							smsApiKey: z.string().optional(),
							smtpEmail: z.string().optional()
						})
						.refine(
							(data) => {
								if (data.type === 'email') {
									return (
										data.smtpServer?.trim() &&
										(data.smtpPort === undefined || data.smtpPort) &&
										data.smtpUsername?.trim() &&
										data.smtpPassword?.trim()
									);
								}
								if (data.type === 'sms') {
									return data.smsProvider && data.smsApiKey;
								}
								return true;
							},
							{
								message: 'missing_fields'
							}
						)
				)
			})
		)
		.output(z.any())
		.mutation(async ({ input, ctx: { db, session } }) => {
			const orgId = session.session.activeOrganizationId!;

			const batchQueries = input.communications.map((communication) => {
				const { type, enabled, ...rest } = communication;

				return db
					.insert(schema.communicationSetting)
					.values({
						id: crypto.randomUUID(),
						type: type,
						organizationId: orgId,
						enabled,
						settings: rest,
						updatedAt: new Date()
					})
					.onConflictDoUpdate({
						target: [schema.communicationSetting.type, schema.communicationSetting.organizationId],
						set: {
							enabled,
							settings: rest,
							updatedAt: new Date()
						}
					})
					.returning();
			});

			const results = await db.batch(batchQueries);
			return results;
		})
});
