import { connectFirestore } from "./firebase.js";

// Bosses unlock with passwords, checked by firestore.rules against hashes no client can read:
// - games/<gameId>/secrets/boss { keyHash } holds the hash of a Game's Boss Password.
// - secrets/bigBoss { keyHash } holds the hash of the Big Boss Password, created by hand in the Firebase console.
// Unlocking writes games/<gameId>/bosses/<uid> { uid, keyHash, unlockedAt } or bigBosses/<uid> { keyHash } with the
// hash of what was typed, which the rules allow only if it matches. The document then marks this Account as a Boss until
// a Boss of the Game removes it. Unlocks from before phase 4 have no unlockedAt.
// The hash prefixes must match set-password.ps1.
export async function connectBosses() {
	const { firestore, db, uid } = await connectFirestore();
	const bossDoc = (gameId, bossUid = uid) => firestore.doc(db, "games", gameId, "bosses", bossUid);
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

		// What this Account has unlocked for the Game: { isBoss, isBigBoss }.
		async roleIn(gameId) {
			const [boss, bigBoss] = await Promise.all([firestore.getDoc(bossDoc(gameId)), firestore.getDoc(bigBossDoc)]);
			return { isBoss: boss.exists(), isBigBoss: bigBoss.exists() };
		},

		async isBigBoss() {
			return (await firestore.getDoc(bigBossDoc)).exists();
		},

		// Resolves to whether the Boss Password was right.
		async unlockGame(gameId, password) {
			return unlock(bossDoc(gameId), { uid, keyHash: await bossKeyHash(gameId, password), unlockedAt: firestore.serverTimestamp() });
		},

		// Resolves to whether the Big Boss Password was right.
		async unlockBigBoss(password) {
			return unlock(bigBossDoc, { keyHash: await hashPassword("bingo-big-boss|", password) });
		},

		// Sets or changes a Game's Boss Password; only a Boss of the Game or the Big Boss may. Accounts that unlocked
		// with the old one stay unlocked.
		async setBossPassword(gameId, password) {
			const keyHash = await bossKeyHash(gameId, password);
			await firestore.setDoc(firestore.doc(db, "games", gameId, "secrets", "boss"), { keyHash });
		},

		// Calls onChange with the Game's Bosses, [{ uid, unlockedAt }] oldest first, now and whenever they change. Only
		// a Boss of the Game or the Big Boss may; an Account removed meanwhile gets onError instead.
		watchBosses(gameId, onChange, onError) {
			return firestore.onSnapshot(firestore.collection(db, "games", gameId, "bosses"), (snapshot) => {
				const list = snapshot.docs.map((doc) => {
					const data = doc.data({ serverTimestamps: "estimate" });
					return { uid: doc.id, unlockedAt: typeof data.unlockedAt?.toMillis === "function" ? data.unlockedAt.toMillis() : null };
				});
				onChange(list.sort((a, b) => (a.unlockedAt ?? 0) - (b.unlockedAt ?? 0)));
			}, onError);
		},

		// Takes the Boss controls from an Account, which can unlock again with the Boss Password.
		removeBoss(gameId, bossUid) {
			return firestore.deleteDoc(bossDoc(gameId, bossUid));
		},

		// The name of the Account with the uid, from users/<uid>, or null for a uid from before Accounts.
		async accountName(accountUid) {
			const snapshot = await firestore.getDoc(firestore.doc(db, "users", accountUid));
			return snapshot.exists() ? snapshot.data().name ?? null : null;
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
