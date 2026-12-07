import { MAX_SCORE } from "../domain/card.js";
import { connectFirestore } from "./firebase.js";

// The only code that knows how a game is stored in Firestore. The game document games/<gameId> holds { ended }, true
// while the Boss has ended the game. Each Player has a document games/<gameId>/players/<initials> holding
// { score, ticksToGo, instantBingo, reachedAt: { "1": time, ... }, resets, ticked }, with whether the Instant Bingo is
// Ticked, the server time each Score was reached, how many times the Boss has Reset the Player and the Ticked Squares'
// Items, for the Tick Counts. Players are handed out as plain objects, with each reachedAt time in milliseconds.
export async function connectGame(gameId) {
	const { firestore, db } = await connectFirestore();
	const gameDoc = firestore.doc(db, "games", gameId);
	const players = firestore.collection(gameDoc, "players");

	return {
		// Calls onChange with { isEnded } now and whenever the game changes.
		watchGame(onChange, onError) {
			return firestore.onSnapshot(gameDoc, (snapshot) => onChange({ isEnded: snapshot.data()?.ended === true }), onError);
		},

		// Calls onChange with a Map from initials to Player now and whenever a Player changes.
		watchPlayers(onChange, onError) {
			return firestore.onSnapshot(players, (snapshot) => {
				onChange(new Map(snapshot.docs.map((doc) => [doc.id, toPlayer(doc.data({ serverTimestamps: "estimate" }))])));
			}, onError);
		},

		// Returns a function that publishes a Player's evaluate() result, starting from their stored Player data.
		// It writes only what changed since the last write, so a Score's reachedAt time stays the moment it was first reached.
		createScorePublisher(player, data, onError) {
			const playerDoc = firestore.doc(players, player);
			let published = { score: data?.score ?? 0, ticksToGo: data?.ticksToGo, instantBingo: data?.instantBingo ?? false, ticked: data?.ticked ?? [] };
			const reached = new Set(Object.keys(data?.reachedAt ?? {}).map(Number));
			return ({ score, ticksToGo, isInstantBingo, tickedItems }) => {
				const reachedAt = {};
				for (let points = 1; points <= MAX_SCORE; points++) {
					if (points <= score && !reached.has(points)) {
						reached.add(points);
						reachedAt[points] = firestore.serverTimestamp();
					} else if (points > score && reached.delete(points)) {
						reachedAt[points] = firestore.deleteField();
					}
				}
				const latest = { score, ticksToGo, instantBingo: isInstantBingo, ticked: tickedItems };
				const hasReachedAt = Object.keys(reachedAt).length > 0;
				if (Object.keys(latest).every((key) => JSON.stringify(latest[key]) === JSON.stringify(published[key])) && !hasReachedAt) {
					return;
				}
				published = latest;
				firestore.setDoc(playerDoc, hasReachedAt ? { ...latest, reachedAt } : latest, { merge: true }).catch(onError);
			};
		},

		// Collects the Boss's writes, which commit() then saves all at once.
		batch() {
			const batch = firestore.writeBatch(db);
			return {
				setEnded(isEnded) {
					batch.set(gameDoc, { ended: isEnded }, { merge: true });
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
				// Replaces what a Card publishes, reachedAt and ticked included, but keeps resets. reachedAt times are in
				// milliseconds.
				setTestScore(player, { score, ticksToGo, instantBingo, reachedAt, ticked }) {
					const reachedAtTimes = {};
					for (const [points, time] of Object.entries(reachedAt)) {
						reachedAtTimes[points] = firestore.Timestamp.fromMillis(time);
					}
					batch.set(firestore.doc(players, player), {
						score,
						ticksToGo,
						instantBingo,
						reachedAt: reachedAtTimes,
						ticked
					}, { mergeFields: ["score", "ticksToGo", "instantBingo", "reachedAt", "ticked"] });
				},
				commit: () => batch.commit()
			};
		}
	};
}

function toPlayer(data) {
	if (!data.reachedAt) {
		return data;
	}
	const reachedAt = {};
	for (const [points, time] of Object.entries(data.reachedAt)) {
		reachedAt[points] = typeof time?.toMillis === "function" ? time.toMillis() : null;
	}
	return { ...data, reachedAt };
}
