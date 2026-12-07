// The Roster is a list of initials; returns the matching Player's initials in lowercase.
export function findPlayer(roster, initials) {
	return roster.map(normalizeInitials).find((player) => player === normalizeInitials(initials));
}

export function normalizeInitials(initials) {
	return String(initials).trim().toLowerCase();
}
