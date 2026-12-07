export const pageLabels = {
	overview: 'Overzicht',
	bookings: 'Boekingen',
	notes: 'Notities',
	dashboard: 'Overzicht',
	calendar: 'Kalender',
	products: 'Producten',
	customers: 'Klanten',
	settings: 'Instellingen',
	general: 'Algemeen',
	employees: 'Medewerkers',
	notifications: 'Notificaties',
	'business-hours': 'Openingstijden',
	branch: 'Vestiging',
	profile: 'Profiel',
	'my-account': 'Mijn account'
} as const;

export const bookingStatusLabels = {
	CONFIRMED: 'Bevestigd',
	COMPLETED: 'Voltooid',
	CANCELLED: 'Geannuleerd',
	PENDING: 'In afwachting'
} as const;

export const roleLabels = {
	owner: 'Eigenaar',
	admin: 'Manager',
	member: 'Medewerker',
	invited: 'Uitgenodigd',
	declined: 'Geweigerd'
} as const;

export const dayLabels: Record<number, string> = {
	1: 'Maandag',
	2: 'Dinsdag',
	3: 'Woensdag',
	4: 'Donderdag',
	5: 'Vrijdag',
	6: 'Zaterdag',
	7: 'Zondag'
};
