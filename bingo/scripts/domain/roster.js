// Initials name a Player within a Game, and appear in the Player's Firestore path and Card link.
const INITIALS = /^[a-z0-9-]+$/;

export function normalizeInitials(initials) {
	return String(initials).trim().toLowerCase();
}

export function isValidInitials(initials) {
	return INITIALS.test(initials);
}

// The Roster: every Player's initials in Seat order. players maps initials to Players.
export function rosterOf(players) {
	return [...players]
		.sort(([a, x], [b, y]) => (x.seat ?? Infinity) - (y.seat ?? Infinity) || a.localeCompare(b))
		.map(([initials]) => initials);
}

// The Players whose Scores belong to the Game's current Round. Players from older Rounds are left out, as if they had
// no Score yet.
export function inRound(players, round) {
	return new Map([...players].filter(([, player]) => (player.round ?? 0) === round));
}
