// Mirrors firestore.rules, so pages only show what this device may do. The rules are the security boundary.
// role says what this device has unlocked: { isBoss } for one Game's Boss Password, { isBigBoss } for the Big Boss
// Password.

// Bosses and the Big Boss manage a Game: its Status, Round, Players and Boss Password.
export function canManage(role) {
	return Boolean(role.isBoss || role.isBigBoss);
}

// Any device creates Games, as every device is signed in, and becomes their first Boss.
export function canCreateGame() {
	return true;
}
