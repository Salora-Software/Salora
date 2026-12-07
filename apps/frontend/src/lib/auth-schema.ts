import { z } from 'zod';

// `_password` starts with an underscore so Better Auth / SvelteKit never
// sends the submitted password back to the client (e.g. when re-rendering
// the form after a failed no-JS submission).
const email = z
	.string()
	.trim()
	.toLowerCase()
	.min(1, 'Vul je e-mailadres in')
	.pipe(z.email({ message: 'Vul een geldig e-mailadres in' }));

export const loginSchema = z.object({
	email,
	_password: z.string().min(1, 'Vul je wachtwoord in'),
	redirectTo: z.string().optional()
});

export const registerSchema = z.object({
	name: z.string().trim().min(2, 'Vul je naam in (minimaal 2 tekens)'),
	email,
	_password: z.string().min(8, 'Je wachtwoord moet minimaal 8 tekens bevatten'),
	redirectTo: z.string().optional()
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
