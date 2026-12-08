import { MAX_SCORE } from "../domain/card.js";
import { STATUS, VISIBILITY, canJoin } from "../domain/game.js";
import { connectFirestore } from "./firebase.js";

// The only code that knows how a Game is stored in Firestore.
//
// The Game document games/<gameId> holds { title, freeSquare, items, instantBingoItems, seed, status, round, seats,
// createdBy, createdAt, visibility, schemaVersion }: the Item Pool and Instant Bingo Pool, the seed every Card is dealt
// from, the Game Status, the current Round, the next free Seat, who created the Game and when, and whether the Lobby
// lists it. A Game without schemaVersion is from before phase 1, and isn't ready to be played. The live Game has no
// createdBy, createdAt or visibility, as it was made before phase 3; it counts as unlisted.
//
// Each Player has a document games/<gameId>/players/<initials> holding { uid, seat, round, joinedAt, score, ticksToGo,
// instantBingo, reachedAt: { "1": time, ... }, resets, ticked, publishedAt }: the device that claimed their Card, their
// Seat, the Round their Score belongs to, when they Joined, whether the Instant Bingo is Ticked, the server time each
// Score was reached, how many times the Boss has Reset the Player, the Ticked Squares' Items for the Tick Counts, and
// when their Score was last published. A Player without uid is unclaimed: Released, or from before phase 2.
//
// Games and Players are handed out as plain objects, with times in milliseconds.
export async function connectGame(gameId) {
	const { firestore, db, uid } = await connectFirestore();
	const gameDoc = firestore.doc(db, "games", gameId);
	const players = firestore.collection(gameDoc, "players");

	return {
		// This device's uid.
		uid,

		// The Game, or null if there is none with this ID.
		async loadGame() {
			return toGame((await firestore.getDoc(gameDoc)).data());
		},

		// The Player with these initials, or null if there is none.
		async loadPlayer(initials) {
			const snapshot = await firestore.getDoc(firestore.doc(players, initials));
			return snapshot.exists() ? toPlayer(snapshot.data({ serverTimestamps: "estimate" })) : null;
		},

		// Calls onChange with the Game, or null if there is none, now and whenever it changes.
		watchGame(onChange, onError) {
			return firestore.onSnapshot(gameDoc, (snapshot) => onChange(toGame(snapshot.data({ serverTimestamps: "estimate" }))), onError);
		},

		// Calls onChange with a Map from initials to Player now and whenever a Player changes.
		watchPlayers(onChange, onError) {
			return firestore.onSnapshot(players, (snapshot) => {
				onChange(new Map(snapshot.docs.map((doc) => [doc.id, toPlayer(doc.data({ serverTimestamps: "estimate" }))])));
			}, onError);
		},

		// Adds a Player in the next free Seat and the current Round. Resolves to false if the initials were taken
		// meanwhile, which leaves that Player as it is.
		join(initials) {
			const playerDoc = firestore.doc(players, initials);
			return firestore.runTransaction(db, async (transaction) => {
				const gameSnapshot = await transaction.get(gameDoc);
				const playerSnapshot = await transaction.get(playerDoc);
				if (playerSnapshot.exists()) {
					return false;
				}
				const game = toGame(gameSnapshot.data());
				if (!game?.isMigrated || !canJoin(game.status)) {
					throw new Error("This Game can't be joined.");
				}
				transaction.set(playerDoc, { score: 0, seat: game.seats, round: game.round, joinedAt: firestore.serverTimestamp(), uid });
				transaction.update(gameDoc, { seats: game.seats + 1 });
				return true;
			});
		},

		// Claims an unclaimed Player's Card for this device. Resolves to the uid of the device the Card belongs to now,
		// which is someone else's if it was already claimed, or null if there is no such Player.
		claim(initials) {
			const playerDoc = firestore.doc(players, initials);
			return firestore.runTransaction(db, async (transaction) => {
				const snapshot = await transaction.get(playerDoc);
				if (!snapshot.exists()) {
					return null;
				}
				const owner = snapshot.data().uid;
				if (owner) {
					return owner;
				}
				transaction.update(playerDoc, { uid });
				return uid;
			});
		},

		// Returns a function that publishes a Player's evaluate() result in the given Round, starting from their stored
		// Player data. It writes only what changed since the last write, so a Score's reachedAt time stays the moment it
		// was first reached. A Player stored in another Round starts afresh: the first write replaces the whole Score,
		// without the old reachedAt times.
		createScorePublisher(player, data, round, onError) {
			const playerDoc = firestore.doc(players, player);
			const isSameRound = data?.round === round;
			let published = isSameRound
				? { score: data.score ?? 0, ticksToGo: data.ticksToGo, instantBingo: data.instantBingo ?? false, ticked: data.ticked ?? [] }
				: null;
			const storedReached = Object.keys(data?.reachedAt ?? {}).map(Number);
			const reached = new Set(isSameRound ? storedReached : []);
			let stale = new Set(isSameRound ? [] : storedReached);
			return ({ score, ticksToGo, isInstantBingo, tickedItems }) => {
				const reachedAt = {};
				for (let points = 1; points <= MAX_SCORE; points++) {
					if (points <= score && !reached.has(points)) {
						reached.add(points);
						reachedAt[points] = firestore.serverTimestamp();
					} else if (points > score && (reached.delete(points) || stale.has(points))) {
						reachedAt[points] = firestore.deleteField();
					}
				}
				stale = new Set();
				const latest = { score, ticksToGo, instantBingo: isInstantBingo, ticked: tickedItems };
				const hasReachedAt = Object.keys(reachedAt).length > 0;
				if (published && !hasReachedAt && Object.keys(latest).every((key) => JSON.stringify(latest[key]) === JSON.stringify(published[key]))) {
					return;
				}
				published = latest;
				const write = { ...latest, round, publishedAt: firestore.serverTimestamp() };
				if (hasReachedAt) {
					write.reachedAt = reachedAt;
				}
				firestore.setDoc(playerDoc, write, { merge: true }).catch(onError);
			};
		},

		// Collects the Boss's writes, which commit() then saves all at once.
		batch() {
			const batch = firestore.writeBatch(db);
			return {
				setStatus(status) {
					batch.update(gameDoc, { status });
				},
				// Any of { title, visibility }, and while Draft { items, instantBingoItems, freeSquare }.
				edit(fields) {
					batch.update(gameDoc, fields);
				},
				// The next Round, which every Card and the Leaderboard take as a Reset of every Player, and Running again.
				resetGame() {
					batch.update(gameDoc, { round: firestore.increment(1), status: STATUS.running });
				},
				// Score back to 0 without the rest of the Score, and resets counted up by one.
				resetPlayer(player) {
					batch.set(firestore.doc(players, player), {
						score: 0,
						ticksToGo: firestore.deleteField(),
						instantBingo: firestore.deleteField(),
						reachedAt: firestore.deleteField(),
						ticked: firestore.deleteField(),
						resets: firestore.increment(1)
					}, { merge: true });
				},
				// A Reset that also unclaims the Card, so another device can claim it, keeping the Seat.
				releasePlayer(player) {
					batch.set(firestore.doc(players, player), {
						score: 0,
						ticksToGo: firestore.deleteField(),
						instantBingo: firestore.deleteField(),
						reachedAt: firestore.deleteField(),
						ticked: firestore.deleteField(),
						resets: firestore.increment(1),
						uid: firestore.deleteField()
					}, { merge: true });
				},
				// Replaces what a Card publishes in the given Round, reachedAt and ticked included, but keeps resets.
				// reachedAt times are in milliseconds.
				setTestScore(player, { score, ticksToGo, instantBingo, reachedAt, ticked }, round) {
					const reachedAtTimes = {};
					for (const [points, time] of Object.entries(reachedAt)) {
						reachedAtTimes[points] = firestore.Timestamp.fromMillis(time);
					}
					batch.set(firestore.doc(players, player), {
						score,
						ticksToGo,
						instantBingo,
						reachedAt: reachedAtTimes,
						ticked,
						round,
						publishedAt: firestore.serverTimestamp()
					}, { mergeFields: ["score", "ticksToGo", "instantBingo", "reachedAt", "ticked", "round", "publishedAt"] });
				},
				commit: () => batch.commit()
			};
		}
	};
}

export function toGame(data) {
	if (!data) {
		return null;
	}
	return {
		isMigrated: data.schemaVersion !== undefined,
		title: data.title ?? "",
		freeSquare: data.freeSquare ?? "",
		items: data.items ?? [],
		instantBingoItems: data.instantBingoItems ?? [],
		seed: data.seed ?? "",
		status: data.status ?? STATUS.running,
		round: data.round ?? 0,
		seats: data.seats ?? 0,
		createdBy: data.createdBy ?? null,
		createdAt: toMillis(data.createdAt),
		visibility: data.visibility ?? VISIBILITY.unlisted
	};
}

function toPlayer(data) {
	const player = { ...data };
	if (data.reachedAt) {
		player.reachedAt = {};
		for (const [points, time] of Object.entries(data.reachedAt)) {
			player.reachedAt[points] = toMillis(time);
		}
	}
	for (const key of ["joinedAt", "publishedAt"]) {
		if (key in data) {
			player[key] = toMillis(data[key]);
		}
	}
	return player;
}

function toMillis(time) {
	return typeof time?.toMillis === "function" ? time.toMillis() : null;
}
