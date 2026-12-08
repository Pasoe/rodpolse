// Mirrors firestore.rules, so pages only show what this device may do. The rules are the security boundary.
// role says what this device has unlocked: { isBoss } for one Game's Boss Password, { isBigBoss } for the Big Boss
// Password.

// Bosses and the Big Boss manage a Game: its Status, Round, Players and Boss Password.
export function canManage(role) {
	return Boolean(role.isBoss || role.isBigBoss);
}

// Only the Big Boss creates Games until phase 4 opens it to every device.
export function canCreateGame(role) {
	return Boolean(role.isBigBoss);
}
