export const errors = {
	default: 'Er is iets fout gegaan. Probeer het later opnieuw.',
	USER_NOT_FOUND: 'Gebruiker niet gevonden',
	credentials: 'De e-mail of het wachtwoord is fout',
	INVALID_EMAIL: 'Ongeldig e-mailadres',
	INVALID_EMAIL_OR_PASSWORD: 'Het e-mailadres of wachtwoord is onjuist',
	USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL:
		'Er bestaat al een account met dit e-mailadres. Log in of gebruik een ander e-mailadres.',
	EMAIL_NOT_VERIFIED: 'Je e-mailadres is nog niet geverifieerd. Controleer je inbox.',
	PASSWORD_TOO_SHORT: 'Je wachtwoord moet minimaal 8 tekens bevatten',
	too_small: 'Ingevoerde waarde is te klein',
	'Invalid email': 'Ongeldig e-mailadres',
	employee_not_found: 'Er zijn geen medewerkers gevonden voor deze dienst!',
	too_many_requests: 'Ho! Je gaat te snel! Wacht even voordat je het opnieuw probeert.',
	invalid_phone_number: 'Ongeldig telefoonnummer',
	slot_not_available: 'De ingevoerde tijd is niet beschikbaar',
	max_members_reached: 'Het maximum aantal medewerkers is bereikt',
	invalid_password: 'Ongeldig wachtwoord',
	invalid_link_title: 'Ongeldige link',
	invalid_link_description:
		'Deze link is ongeldig of verlopen. Neem contact op met het bedrijf om je afspraak te annuleren of voor meer informatie.',
	back_to_home: 'Ga terug',
	expired_link_title: 'Verlopen link',
	expired_link_description:
		'Deze link is verlopen. Je moet je e-mailadres opnieuw verifiëren om door te gaan.',
	resend_verification_label: 'E-mailadres opnieuw verifiëren',
	resend_verification_button: 'Verzend verificatie e-mail opnieuw',
	resend_verification_success: 'Verificatie e-mail is verzonden! Controleer je inbox.',
	resend_verification_error: 'Kon verificatie e-mail niet verzenden. Probeer het opnieuw.',
	not_a_member_of_organization: 'Je bent geen lid van deze organisatie.',
	organization_slug_already_exists: 'Er bestaat al een organisatie met deze indentatie.',
	organization_not_found: 'Organisatie niet gevonden',
	branch_not_found: 'Vestiging niet gevonden',
	organization_member_not_found: 'Organisatielid niet gevonden',
	slug_can_not_be_empty: 'URL-identificatie kan niet leeg zijn',
	max_organizations_reached: 'Maximaal aantal organisaties bereikt',
	service_not_found: 'Dienst niet gevonden',
	no_employees_for_service: 'Geen medewerkers beschikbaar voor deze dienst',
	package_not_found: 'Pakket niet gevonden',
	employee_already_exists: 'Medewerker bestaat al',
	start_time_must_be_before_end_time: 'Starttijd moet voor eindtijd zijn',
	customer_not_found: 'Klant niet gevonden',
	calendar_item_not_found: 'Kalenderitem niet gevonden',
	appointment_not_found: 'Afspraak niet gevonden',
	account_not_found: 'Account niet gevonden',
	you_need_to_be_authenticated_to_change_your_name: 'Je moet ingelogd zijn om je naam te wijzigen',
	you_need_to_be_authenticated_to_cancel_an_appointment:
		'Je moet ingelogd zijn om een afspraak te annuleren',
	not_allowed_to_cancel_this_appointment: 'Je mag deze afspraak niet annuleren',
	no_booking_found_for_the_customer: 'Geen boeking gevonden voor de klant',
	failed_to_send_magic_link: 'Kon magic link niet verzenden',
	magic_link_verification_not_found: 'Magic link verificatie niet gevonden',
	file_size_must_be_2mb_or_less: 'Bestandsgrootte moet 2MB of minder zijn',
	uploaded_file_exceeds_2mb_limit_and_has_been_deleted:
		'Geüpload bestand overschrijdt 2MB limiet en is verwijderd',
	template_not_found: 'Sjabloon niet gevonden',
	communication_not_found: 'Communicatie niet gevonden',
	invalid_port: 'Ongeldige poort',
	missing_fields: 'Ontbrekende velden',
	employees_not_found: 'Medewerkers niet gevonden',
	opening_times_not_found: 'Openingstijden niet gevonden',
	invalid_date_range: 'Ongeldig datumbereik',
	note_not_found: 'Notitie niet gevonden',
	not_authorized_to_delete_this_note: 'Niet geautoriseerd om deze notitie te verwijderen',
	for_non_booking_calendar_items_use_a_type_other_than_booking:
		'Voor niet-boekingskalenderitems, gebruik een ander type dan BOOKING',
	regex: {
		'/Unique constraint failed.*email/i': 'Dit e-mailadres is al in gebruik'
	}
} as const;

export function getErrorMessage(error: string | { message: string }): string | undefined {
	let errorMessage: string;

	if (typeof error === 'string') {
		errorMessage = error;
	} else if (error && typeof error.message === 'string') {
		errorMessage = error.message;
	} else {
		return errors.default;
	}

	if (errors[errorMessage as keyof typeof errors]) {
		return errors[errorMessage as keyof typeof errors] as string;
	}

	for (const [pattern, message] of Object.entries(errors.regex)) {
		const regexMatch = pattern.match(/^\/(.+)\/([gimuy]*)$/);
		if (regexMatch) {
			const [, regexPattern, flags] = regexMatch;
			const regex = new RegExp(regexPattern, flags);
			if (regex.test(errorMessage)) {
				return message;
			}
		}
	}

	return;
}
