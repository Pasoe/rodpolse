import { LOBBY_STATUSES, STATUS } from "../domain/game.js";
import { bossKeyHash } from "./bosses.js";
import { connectFirestore } from "./firebase.js";
import { toGame } from "./gameStore.js";

// Games as a collection: creating them and listing them. data/gameStore.js says how one Game is stored.
// Games are handed out as { id, game }, with game as from connectGame().loadGame().
export async function connectGames() {
	const { firestore, db, uid, name } = await connectFirestore();
	const games = firestore.collection(db, "games");
	const listOf = async (ref) => (await firestore.getDocs(ref)).docs
		.map((snapshot) => ({ id: snapshot.id, game: toGame(snapshot.data({ serverTimestamps: "estimate" })) }));

	return {
		// The Lobby's Games: Running or Ended, newest first. Firestore needs a composite index on status and createdAt
		// for this query; until it has one, the query fails with a link that creates it.
		listLobby() {
			return listOf(firestore.query(games,
				firestore.where("status", "in", LOBBY_STATUSES),
				firestore.orderBy("createdAt", "desc")));
		},

		// Every Game, Archived included, newest first, and those from before phase 3 (without createdAt) last.
		async listAll() {
			return newestFirst(await listOf(games));
		},

		// My Games: those this Account is a Boss of, Drafts and Archived included, newest first. Firestore needs a
		// collection-group index on bosses.uid for this query; until it has one, the query fails with a link that
		// creates it.
		async listMine() {
			const unlocks = await firestore.getDocs(firestore.query(firestore.collectionGroup(db, "bosses"), firestore.where("uid", "==", uid)));
			const mine = await Promise.all(unlocks.docs.map(async (unlock) => {
				const gameDoc = unlock.ref.parent.parent;
				const game = toGame((await firestore.getDoc(gameDoc)).data({ serverTimestamps: "estimate" }));
				return game && { id: gameDoc.id, game };
			}));
			return newestFirst(mine.filter(Boolean));
		},

		// Played Games: those this Account has Joined, newest first. Found by a scan, one get of players/{name} per Game,
		// which is fine while there are tens of Games. Drafts are skipped, as nobody can Join one, and Archived Games
		// are kept only for their Bosses and the Big Boss. A Game whose gets fail is left out, so it doesn't hide the
		// rest.
		async listPlayed() {
			const [all, isBigBoss] = await Promise.all([
				this.listAll(),
				firestore.getDoc(firestore.doc(db, "bigBosses", uid)).then((snapshot) => snapshot.exists(), () => false)
			]);
			const isShown = async ({ id, game }) => game.status !== STATUS.archived || isBigBoss
				|| (await firestore.getDoc(firestore.doc(games, id, "bosses", uid))).exists();
			const played = await Promise.all(all.filter(({ game }) => game.status !== STATUS.draft).map(async (entry) => {
				try {
					const [isPlayer, shown] = await Promise.all([
						firestore.getDoc(firestore.doc(games, entry.id, "players", name)).then((snapshot) => snapshot.exists()),
						isShown(entry)
					]);
					return isPlayer && shown ? entry : null;
				} catch (error) {
					console.error(`Couldn't check for a Player in ${entry.id}`, error);
					return null;
				}
			}));
			return played.filter(Boolean);
		},

		// Creates a Draft Game with a new ID and seed, sets its Boss Password, and makes this Account its Boss, all in
		// one batch. fields holds { title, freeSquare, items, instantBingoItems, skin }, skin null for the default Skin.
		// Resolves to the new ID.
		async createGame(fields, bossPassword) {
			const gameDoc = firestore.doc(games);
			const keyHash = await bossKeyHash(gameDoc.id, bossPassword);
			const batch = firestore.writeBatch(db);
			batch.set(gameDoc, {
				...fields,
				seed: randomSeed(),
				status: STATUS.draft,
				round: 0,
				seats: 0,
				createdBy: uid,
				createdAt: firestore.serverTimestamp(),
				schemaVersion: 1
			});
			batch.set(firestore.doc(gameDoc, "secrets", "boss"), { keyHash });
			batch.set(firestore.doc(gameDoc, "bosses", uid), { uid, keyHash, unlockedAt: firestore.serverTimestamp() });
			await batch.commit();
			return gameDoc.id;
		}
	};
}

// Games from before phase 3 have no createdAt, and go last.
function newestFirst(list) {
	return list.sort((a, b) => (b.game.createdAt ?? 0) - (a.game.createdAt ?? 0));
}

// 128 random bits as hex, which every Card of the Game is dealt from.
function randomSeed() {
	return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
