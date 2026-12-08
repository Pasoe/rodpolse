import { MAX_SCORE } from "../domain/card.js";
import { STATUS, canJoin } from "../domain/game.js";
import { connectFirestore } from "./firebase.js";

// The only code that knows how a Game is stored in Firestore.
//
// The Game document games/<gameId> holds { title, freeSquare, items, instantBingoItems, seed, status, round, seats,
// createdBy, createdAt, schemaVersion }: the Item Pool and Instant Bingo Pool, the seed every Card is dealt from, the
// Game Status, the current Round, the next free Seat, and who created the Game and when. A Game without schemaVersion is
// from before phase 1, and isn't ready to be played. The live Game has no createdBy or createdAt, as it was made before
// phase 3. Games made before every Game was listed may still hold a visibility field, which nothing reads.
//
// Each Player has a document games/<gameId>/players/<player>, keyed by the name of the Account that Joined, or by the
// initials of Players from before Accounts. It holds { uid, seat, round, joinedAt, score, ticksToGo, instantBingo,
// reachedAt: { "1": time, ... }, resets, ticked, publishedAt, card: { round, items, instantBingo } }: the Account the
// Player belongs to, their Seat, the Round their Score belongs to, when they Joined, whether the Instant Bingo is
// Ticked, the server time each Score was reached, how many times the Boss has Reset the Player, the Ticked Squares'
// Items for the Tick Counts, when their Score was last published, and their Ticks: the Ticked Items as texts and the
// Instant Bingo's Tick, in a Round. A card from an older Round counts as no Ticks. A Player without uid is unclaimed:
// Released, or from before phase 2.
//
// Games and Players are handed out as plain objects, with times in milliseconds.
export async function connectGame(gameId) {
	const { firestore, db, uid, name } = await connectFirestore();
	const gameDoc = firestore.doc(db, "games", gameId);
	const players = firestore.collection(gameDoc, "players");

	return {
		// The signed-in Account's uid and name.
		uid,
		name,

		// The Game, or null if there is none with this ID.
		async loadGame() {
			return toGame((await firestore.getDoc(gameDoc)).data());
		},

		// The Player with this ID, or null if there is none.
		async loadPlayer(player) {
			const snapshot = await firestore.getDoc(firestore.doc(players, player));
			return snapshot.exists() ? toPlayer(snapshot.data({ serverTimestamps: "estimate" })) : null;
		},

		// The Account's own Player as { id, data }: the one it owns, which may have other initials if it Joined before
		// Accounts, else the one keyed by its name, owned by anyone or nobody. null if there is neither.
		async findOwnPlayer() {
			const owned = (await firestore.getDocs(firestore.query(players, firestore.where("uid", "==", uid)))).docs
				.map((doc) => ({ id: doc.id, data: toPlayer(doc.data({ serverTimestamps: "estimate" })) }))
				.sort((a, b) => (a.id === name ? -1 : b.id === name ? 1 : (a.data.seat ?? 0) - (b.data.seat ?? 0)));
			if (owned.length) {
				return owned[0];
			}
			const named = await this.loadPlayer(name);
			return named ? { id: name, data: named } : null;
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

		// Adds the Account's Player, keyed by its name, in the next free Seat and the current Round. Resolves to false if
		// there was a Player with the name already, which leaves that Player as it is.
		join() {
			const playerDoc = firestore.doc(players, name);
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

		// Claims an unclaimed Player for the Account, which the rules allow only for the Player keyed by its name.
		// Resolves to the uid of the Account the Player belongs to now, which is someone else's if it was already
		// claimed, or null if there is no such Player.
		claim(player) {
			const playerDoc = firestore.doc(players, player);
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

		// Saves a Tick. card is the Player's whole card after it, { round, items, instantBingo }, and change the Tick
		// itself: { item, isTicked } or { instantBingo }. If the stored card is from this Round, only the change is
		// written, so Ticks from another device of the Account at the same time are kept. Otherwise the whole card is,
		// which starts the Round's card.
		tick(player, card, change, isStoredInRound) {
			const playerDoc = firestore.doc(players, player);
			let write = { card };
			if (isStoredInRound && "item" in change) {
				const edit = change.isTicked ? firestore.arrayUnion : firestore.arrayRemove;
				write = { "card.items": edit(change.item) };
			} else if (isStoredInRound) {
				write = { "card.instantBingo": change.instantBingo };
			}
			return firestore.updateDoc(playerDoc, write);
		},

		// Writes the Player's whole card, to move Ticks saved on the device before Accounts over.
		saveCard(player, card) {
			return firestore.updateDoc(firestore.doc(players, player), { card });
		},

		// Returns a function that publishes a Player's evaluate() result in the given Round, given the Player as stored
		// now. Every device of the Account publishes, and they all evaluate the same Ticks, so each write is computed
		// from what is stored: nothing is written if it already holds the result, and a Score already in reachedAt keeps
		// its time. It only acts when the stored card changed, so a Boss's test data stays until the next Tick. A Player
		// stored in another Round starts afresh, without the old reachedAt times.
		createScorePublisher(player, round, onError) {
			const playerDoc = firestore.doc(players, player);
			// The stored card last seen. Called on every snapshot, which already holds this device's own pending writes,
			// so only a changed card is published, and then only if the stored Score differs.
			let seenCard;
			return ({ score, ticksToGo, isInstantBingo, tickedItems }, data) => {
				const card = JSON.stringify(data?.card ?? null);
				if (card === seenCard) {
					return;
				}
				seenCard = card;
				const latest = { score, ticksToGo, instantBingo: isInstantBingo, ticked: tickedItems };
				const isSameRound = data?.round === round;
				const stored = isSameRound
					? { score: data.score ?? 0, ticksToGo: data.ticksToGo, instantBingo: data.instantBingo ?? false, ticked: data.ticked ?? [] }
					: null;
				const storedReached = new Set(Object.keys(data?.reachedAt ?? {}).map(Number));
				const reachedAt = {};
				for (let points = 1; points <= MAX_SCORE; points++) {
					if (points <= score && !(isSameRound && storedReached.has(points))) {
						reachedAt[points] = firestore.serverTimestamp();
					} else if (points > score && storedReached.has(points)) {
						reachedAt[points] = firestore.deleteField();
					}
				}
				const hasReachedAt = Object.keys(reachedAt).length > 0;
				const isSame = (other) => other && Object.keys(latest).every((key) => JSON.stringify(latest[key] ?? null) === JSON.stringify(other[key] ?? null));
				if (isSame(stored) && !hasReachedAt) {
					return;
				}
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
				// { title }, and while Draft { items, instantBingoItems, freeSquare }.
				edit(fields) {
					batch.update(gameDoc, fields);
				},
				// The next Round, which every Card and the Leaderboard take as a Reset of every Player, and Running again.
				resetGame() {
					batch.update(gameDoc, { round: firestore.increment(1), status: STATUS.running });
				},
				// Score back to 0 without the rest of the Score or the Ticks, and resets counted up by one.
				resetPlayer(player) {
					batch.set(firestore.doc(players, player), {
						score: 0,
						ticksToGo: firestore.deleteField(),
						instantBingo: firestore.deleteField(),
						reachedAt: firestore.deleteField(),
						ticked: firestore.deleteField(),
						card: firestore.deleteField(),
						resets: firestore.increment(1)
					}, { merge: true });
				},
				// A Reset that also unclaims the Player, so the Account named like it can claim it, keeping the Seat.
				releasePlayer(player) {
					batch.set(firestore.doc(players, player), {
						score: 0,
						ticksToGo: firestore.deleteField(),
						instantBingo: firestore.deleteField(),
						reachedAt: firestore.deleteField(),
						ticked: firestore.deleteField(),
						card: firestore.deleteField(),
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
		createdAt: toMillis(data.createdAt)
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
