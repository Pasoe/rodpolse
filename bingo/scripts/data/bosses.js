import { connectFirestore } from "./firebase.js";

// Bosses unlock with passwords, checked by firestore.rules against hashes no client can read:
// - games/<gameId>/secrets/boss { keyHash } holds the hash of a Game's Boss Password.
// - secrets/bigBoss { keyHash } holds the hash of the Big Boss Password, created by hand in the Firebase console.
// Unlocking writes games/<gameId>/bosses/<uid> { uid, keyHash } or bigBosses/<uid> { keyHash } with the hash of what
// was typed, which the rules allow only if it matches. The document then marks this device as a Boss for good.
// The hash prefixes must match set-password.ps1.
export async function connectBosses() {
	const { firestore, db, uid } = await connectFirestore();
	const bossDoc = (gameId) => firestore.doc(db, "games", gameId, "bosses", uid);
	const bigBossDoc = firestore.doc(db, "bigBosses", uid);

	// Writes an unlock document, resolving to false if the rules refuse it, which means the password was wrong.
	const unlock = async (ref, data) => {
		try {
			await firestore.setDoc(ref, data);
			return true;
		} catch (error) {
			if (error.code === "permission-denied") {
				return false;
			}
			throw error;
		}
	};

	return {
		uid,

		// What this device has unlocked for the Game: { isBoss, isBigBoss }.
		async roleIn(gameId) {
			const [boss, bigBoss] = await Promise.all([firestore.getDoc(bossDoc(gameId)), firestore.getDoc(bigBossDoc)]);
			return { isBoss: boss.exists(), isBigBoss: bigBoss.exists() };
		},

		async isBigBoss() {
			return (await firestore.getDoc(bigBossDoc)).exists();
		},

		// Resolves to whether the Boss Password was right.
		async unlockGame(gameId, password) {
			return unlock(bossDoc(gameId), { uid, keyHash: await bossKeyHash(gameId, password) });
		},

		// Resolves to whether the Big Boss Password was right.
		async unlockBigBoss(password) {
			return unlock(bigBossDoc, { keyHash: await hashPassword("bingo-big-boss|", password) });
		},

		// Sets or changes a Game's Boss Password; only a Boss of the Game or the Big Boss may. Devices that unlocked
		// with the old one stay unlocked.
		async setBossPassword(gameId, password) {
			const keyHash = await bossKeyHash(gameId, password);
			await firestore.setDoc(firestore.doc(db, "games", gameId, "secrets", "boss"), { keyHash });
		}
	};
}

// The hash a Game's Boss Password is stored and unlocked with.
export function bossKeyHash(gameId, password) {
	return hashPassword(`bingo-boss|${gameId}|`, password);
}

// SHA-256 hex of the prefix and the trimmed password.
async function hashPassword(prefix, password) {
	const bytes = new TextEncoder().encode(prefix + password.trim());
	const hash = await crypto.subtle.digest("SHA-256", bytes);
	return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
