// An Account is a Firebase Auth email/password user. People only ever see and type its name: the email is made up from
// the name and this domain, which nobody receives mail at, and must never be shown.
export const ACCOUNT_DOMAIN = "bingo.xn--rdplse-byac.dk";
export const MAX_NAME_LENGTH = 24;
const NAME = new RegExp(`^[a-z0-9-]{1,${MAX_NAME_LENGTH}}$`);

export function normalizeName(name) {
	return String(name).trim().toLowerCase();
}

// Names follow the rules for initials, as a name is the Player's ID in every Game.
export function isValidName(name) {
	return NAME.test(name);
}

export function nameToEmail(name) {
	return `${name}@${ACCOUNT_DOMAIN}`;
}

// The Account's name, or null for an email that isn't an Account's.
export function emailToName(email) {
	const suffix = `@${ACCOUNT_DOMAIN}`;
	if (typeof email !== "string" || !email.endsWith(suffix)) {
		return null;
	}
	const name = email.slice(0, -suffix.length);
	return isValidName(name) ? name : null;
}
