// Tests bingo/firestore.rules on the Firestore emulator: for every row of design.md's field table and its read rules,
// the role allowed succeeds and everyone else fails. Run with `npm test` (see bingo/_docs/testing.md).
import { after, before, beforeEach, describe, test } from "node:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import {
	Timestamp, arrayRemove, arrayUnion, collection, collectionGroup, deleteDoc, deleteField, doc, getDoc, getDocs, increment, query, runTransaction,
	serverTimestamp, setDoc, setLogLevel, updateDoc, where, writeBatch
} from "firebase/firestore";

// Every refused write would otherwise log its PERMISSION_DENIED.
setLogLevel("silent");

const GAME = "g";
const DRAFT = "d";
const BOSS_PASSWORD = "sausage";
const BIG_BOSS_PASSWORD = "big sausage";
// Same hashes as scripts/data/bosses.js.
const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const bossHash = (gameId, password) => sha256(`bingo-boss|${gameId}|${password}`);
const bigBossHash = (password) => sha256(`bingo-big-boss|${password}`);

// Who the tests act as: Accounts, each named like its uid. The creator unlocked the Game by creating it, alice holds
// Player alice, bob holds Player bob, whose stored uid is carol's from before phase 6, carol has no Player, big is the
// Big Boss.
const CREATOR = "creator";
const ALICE = "alice";
const BOB = "bob";
const CAROL = "carol";
const BIG = "big";
// Same as scripts/domain/account.js.
const ACCOUNT_DOMAIN = "bingo.xn--rdplse-byac.dk";

let env;

// An Account's Firestore.
const as = (uid) => env.authenticatedContext(uid, { email: `${uid}@${ACCOUNT_DOMAIN}`, firebase: { sign_in_provider: "password" } }).firestore();
// A device signed in anonymously, as every device was before Accounts.
const anonymous = (uid) => env.authenticatedContext(uid, { firebase: { sign_in_provider: "anonymous" } }).firestore();
const signedOut = () => env.unauthenticatedContext().firestore();

before(async () => {
	env = await initializeTestEnvironment({
		projectId: "bingo-rules-test",
		firestore: { rules: readFileSync(new URL("../../firestore.rules", import.meta.url), "utf8"), host: "127.0.0.1", port: 8181 }
	});
});

after(() => env.cleanup());

// A Running Game in Round 1 with two Players: alice holding alice's uid, bob holding carol's. And a Draft.
beforeEach(async () => {
	await env.clearFirestore();
	await env.withSecurityRulesDisabled(async (context) => {
		const db = context.firestore();
		const game = {
			title: "Test", freeSquare: "Free", items: ["a"], instantBingoItems: ["b"], seed: "s", status: "running", round: 1,
			seats: 2, createdBy: CREATOR, createdAt: Timestamp.now(), schemaVersion: 1
		};
		await setDoc(doc(db, "games", GAME), game);
		await setDoc(doc(db, "games", DRAFT), { ...game, status: "draft", round: 0, seats: 0 });
		for (const gameId of [GAME, DRAFT]) {
			await setDoc(doc(db, "games", gameId, "secrets", "boss"), { keyHash: bossHash(gameId, BOSS_PASSWORD) });
			await setDoc(doc(db, "games", gameId, "bosses", CREATOR), { uid: CREATOR, keyHash: bossHash(gameId, BOSS_PASSWORD), unlockedAt: Timestamp.now() });
		}
		await setDoc(doc(db, "games", GAME, "players", ALICE), {
			uid: ALICE, score: 1, seat: 0, round: 1, joinedAt: Timestamp.now(), resets: 0, card: { round: 1, items: ["a"], instantBingo: false }
		});
		await setDoc(doc(db, "games", GAME, "players", BOB), { uid: CAROL, score: 0, seat: 1, round: 1 });
		await setDoc(doc(db, "users", ALICE), { name: ALICE, createdAt: Timestamp.now() });
		await setDoc(doc(db, "secrets", "bigBoss"), { keyHash: bigBossHash(BIG_BOSS_PASSWORD) });
		await setDoc(doc(db, "bigBosses", BIG), { keyHash: bigBossHash(BIG_BOSS_PASSWORD) });
	});
});

const gameDoc = (db, gameId = GAME) => doc(db, "games", gameId);
const playerDoc = (db, player, gameId = GAME) => doc(db, "games", gameId, "players", player);
const bossDoc = (db, uid, gameId = GAME) => doc(db, "games", gameId, "bosses", uid);

const setStatus = async (status, gameId = GAME) => env.withSecurityRulesDisabled((context) => updateDoc(gameDoc(context.firestore(), gameId), { status }));

const newGame = (db, uid) => {
	const ref = doc(collection(db, "games"));
	return {
		ref,
		data: {
			title: "New", freeSquare: "Free", items: [], instantBingoItems: [], seed: "s", status: "draft", round: 0, seats: 0,
			createdBy: uid, createdAt: serverTimestamp(), schemaVersion: 1
		}
	};
};

// The batch Create Game writes.
const createGame = (db, uid, change = (data) => data) => {
	const { ref, data } = newGame(db, uid);
	const keyHash = bossHash(ref.id, BOSS_PASSWORD);
	const batch = writeBatch(db);
	batch.set(ref, change(data));
	batch.set(doc(ref, "secrets", "boss"), { keyHash });
	batch.set(doc(ref, "bosses", uid), { uid, keyHash, unlockedAt: serverTimestamp() });
	return batch.commit();
};

// The transaction Join runs.
const join = (db, player, change = (data) => data, gameId = GAME) => runTransaction(db, async (transaction) => {
	const game = (await transaction.get(gameDoc(db, gameId))).data();
	transaction.set(playerDoc(db, player, gameId), change({ score: 0, seat: game.seats, round: game.round, joinedAt: serverTimestamp(), uid: db.uid }));
	transaction.update(gameDoc(db, gameId), { seats: game.seats + 1 });
});

const score = (overrides = {}) => ({ score: 2, ticksToGo: 3, instantBingo: true, ticked: ["a"], round: 1, publishedAt: serverTimestamp(), ...overrides });

const resetWrite = (overrides = {}) => ({
	score: 0, ticksToGo: deleteField(), instantBingo: deleteField(), reachedAt: deleteField(), ticked: deleteField(), card: deleteField(),
	resets: increment(1),
	...overrides
});

// Each user's Firestore remembers its uid, for join().
const db = (uid) => Object.assign(as(uid), { uid });

const card = (overrides = {}) => ({ card: { round: 1, items: ["a", "b"], instantBingo: true, ...overrides } });

describe("Accounts", () => {
	test("anonymous and signed-out users read and write nothing", async () => {
		for (const [who, user] of [["anonymous", () => anonymous(BOB)], ["signed out", signedOut]]) {
			const attempts = {
				"get a Game": () => getDoc(gameDoc(user())),
				"list Games": () => getDocs(collection(user(), "games")),
				"get a Player": () => getDoc(playerDoc(user(), ALICE)),
				"list Players": () => getDocs(collection(user(), "games", GAME, "players")),
				"read a user": () => getDoc(doc(user(), "users", ALICE)),
				"create a user": () => setDoc(doc(user(), "users", BOB), { name: BOB, createdAt: serverTimestamp() }),
				"create a Game": () => createGame(Object.assign(user(), { uid: BOB }), BOB),
				"Join": () => join(Object.assign(user(), { uid: BOB }), BOB),
				"Tick": () => updateDoc(playerDoc(user(), BOB), card()),
				"unlock": () => setDoc(bossDoc(user(), BOB), { uid: BOB, keyHash: bossHash(GAME, BOSS_PASSWORD), unlockedAt: serverTimestamp() }),
				"unlock as the Big Boss": () => setDoc(doc(user(), "bigBosses", BOB), { keyHash: bigBossHash(BIG_BOSS_PASSWORD) })
			};
			for (const [what, attempt] of Object.entries(attempts)) {
				await assertFails(attempt(), `${who}: ${what}`);
			}
		}
	});

	test("an anonymous user's own Player and unlock no longer let it in", async () => {
		await assertFails(updateDoc(playerDoc(anonymous(ALICE), ALICE), card()));
		await assertFails(getDoc(bossDoc(anonymous(CREATOR), CREATOR)));
	});

	test("an email outside the Account domain is no Account", async () => {
		const outsider = env.authenticatedContext(BOB, { email: "bob@example.com", firebase: { sign_in_provider: "password" } }).firestore();
		await assertFails(getDoc(gameDoc(outsider)));
	});

	test("an Account writes its own name once, and every Account reads it", async () => {
		await assertSucceeds(getDoc(doc(as(BOB), "users", ALICE)));
		await assertFails(setDoc(doc(as(BOB), "users", BOB), { name: ALICE, createdAt: serverTimestamp() }));
		await assertFails(setDoc(doc(as(BOB), "users", CAROL), { name: CAROL, createdAt: serverTimestamp() }));
		await assertFails(setDoc(doc(as(BOB), "users", BOB), { name: BOB, createdAt: Timestamp.fromMillis(0) }));
		await assertFails(setDoc(doc(as(BOB), "users", BOB), { name: BOB, createdAt: serverTimestamp(), extra: 1 }));
		await assertSucceeds(setDoc(doc(as(BOB), "users", BOB), { name: BOB, createdAt: serverTimestamp() }));
		await assertFails(updateDoc(doc(as(ALICE), "users", ALICE), { name: "alicia" }));
		await assertFails(deleteDoc(doc(as(ALICE), "users", ALICE)));
	});
});

describe("Games", () => {
	test("any Account creates a Draft, with its Boss Password and themselves as Boss", async () => {
		await assertSucceeds(createGame(db(BOB), BOB));
	});

	test("a new Game must be a Draft made by its creator now", async () => {
		await assertFails(createGame(db(BOB), BOB, (data) => ({ ...data, createdBy: ALICE })));
		await assertFails(createGame(db(BOB), BOB, (data) => ({ ...data, status: "running" })));
		await assertFails(createGame(db(BOB), BOB, (data) => ({ ...data, seats: 1 })));
		await assertFails(createGame(db(BOB), BOB, (data) => ({ ...data, createdAt: Timestamp.fromMillis(0) })));
	});

	test("signed-out users create nothing", async () => {
		const { ref, data } = newGame(signedOut(), null);
		await assertFails(setDoc(ref, data));
	});

	test("nobody changes createdBy, createdAt, seed or schemaVersion", async () => {
		for (const fields of [{ createdBy: BOB }, { createdAt: Timestamp.fromMillis(0) }, { seed: "x" }, { schemaVersion: 2 }]) {
			await assertFails(updateDoc(gameDoc(as(CREATOR), DRAFT), fields));
			await assertFails(updateDoc(gameDoc(as(BIG), DRAFT), fields));
		}
	});

	test("a Boss edits the Pools and Free Square only while Draft", async () => {
		await assertSucceeds(updateDoc(gameDoc(as(CREATOR), DRAFT), { items: ["x"], instantBingoItems: ["y"], freeSquare: "F" }));
		await assertSucceeds(updateDoc(gameDoc(as(BIG), DRAFT), { items: ["z"] }));
		await assertFails(updateDoc(gameDoc(as(CREATOR)), { items: ["x"] }));
		await assertFails(updateDoc(gameDoc(as(BOB), DRAFT), { items: ["x"] }));
	});

	test("a Boss changes the title and Status, and Resets the game", async () => {
		await assertSucceeds(updateDoc(gameDoc(as(CREATOR)), { title: "New title" }));
		await assertSucceeds(updateDoc(gameDoc(as(CREATOR)), { status: "ended" }));
		await assertSucceeds(updateDoc(gameDoc(as(BIG)), { round: 2, status: "running" }));
		await assertSucceeds(updateDoc(gameDoc(as(CREATOR), DRAFT), { status: "running" }));
	});

	test("nobody else changes the title, Status or Round", async () => {
		await assertFails(updateDoc(gameDoc(as(BOB)), { title: "Mine" }));
		await assertFails(updateDoc(gameDoc(as(BOB)), { status: "ended" }));
		await assertFails(updateDoc(gameDoc(as(BOB)), { round: 2, status: "running" }));
	});

	test("Status moves only draft → running ⇄ ended → archived", async () => {
		await assertFails(updateDoc(gameDoc(as(CREATOR)), { status: "archived" }));
		await assertFails(updateDoc(gameDoc(as(CREATOR), DRAFT), { status: "ended" }));
		await assertFails(updateDoc(gameDoc(as(CREATOR)), { round: 3, status: "running" }));
		await setStatus("ended");
		await assertSucceeds(updateDoc(gameDoc(as(CREATOR)), { status: "archived" }));
	});

	test("seats only count up by one", async () => {
		await assertSucceeds(updateDoc(gameDoc(as(BOB)), { seats: 3 }));
		await assertFails(updateDoc(gameDoc(as(BOB)), { seats: 5 }));
	});

	test("every Account reads and lists Games", async () => {
		await assertSucceeds(getDoc(gameDoc(as(BOB))));
		await assertSucceeds(getDocs(collection(as(BOB), "games")));
	});
});

describe("Secrets and unlocks", () => {
	test("nobody reads a secret", async () => {
		await assertFails(getDoc(doc(as(CREATOR), "games", GAME, "secrets", "boss")));
		await assertFails(getDoc(doc(as(BIG), "secrets", "bigBoss")));
	});

	test("a Boss or the Big Boss sets the Boss Password; nobody else", async () => {
		const keyHash = bossHash(GAME, "new");
		await assertSucceeds(setDoc(doc(as(CREATOR), "games", GAME, "secrets", "boss"), { keyHash }));
		await assertSucceeds(setDoc(doc(as(BIG), "games", GAME, "secrets", "boss"), { keyHash }));
		await assertFails(setDoc(doc(as(BOB), "games", GAME, "secrets", "boss"), { keyHash }));
		await assertFails(setDoc(doc(as(CREATOR), "games", GAME, "secrets", "boss"), { keyHash: "not a hash" }));
	});

	test("unlocking needs the right Boss Password, for one's own uid", async () => {
		const unlock = (uid, owner, password) => setDoc(bossDoc(as(uid), owner), { uid: owner, keyHash: bossHash(GAME, password), unlockedAt: serverTimestamp() });
		await assertFails(unlock(BOB, BOB, "wrong"));
		await assertFails(unlock(BOB, ALICE, BOSS_PASSWORD));
		await assertSucceeds(unlock(BOB, BOB, BOSS_PASSWORD));
	});

	test("unlocks from before phase 4 have no unlockedAt", async () => {
		await assertSucceeds(setDoc(bossDoc(as(BOB), BOB), { uid: BOB, keyHash: bossHash(GAME, BOSS_PASSWORD) }));
	});

	test("unlocking as the Big Boss needs the Big Boss Password", async () => {
		await assertFails(setDoc(doc(as(BOB), "bigBosses", BOB), { keyHash: bigBossHash("wrong") }));
		await assertFails(setDoc(doc(as(BOB), "bigBosses", ALICE), { keyHash: bigBossHash(BIG_BOSS_PASSWORD) }));
		await assertSucceeds(setDoc(doc(as(BOB), "bigBosses", BOB), { keyHash: bigBossHash(BIG_BOSS_PASSWORD) }));
	});

	test("a Boss removes Bosses; nobody else", async () => {
		await assertFails(deleteDoc(bossDoc(as(BOB), CREATOR)));
		await assertSucceeds(deleteDoc(bossDoc(as(BIG), CREATOR)));
	});

	test("an unlock is read by its uid and the Game's Bosses, who also list them", async () => {
		await assertSucceeds(getDoc(bossDoc(as(CREATOR), CREATOR)));
		await assertSucceeds(getDocs(collection(as(CREATOR), "games", GAME, "bosses")));
		await assertSucceeds(getDocs(collection(as(BIG), "games", GAME, "bosses")));
		await assertFails(getDoc(bossDoc(as(BOB), CREATOR)));
		await assertFails(getDocs(collection(as(BOB), "games", GAME, "bosses")));
	});

	test("My Games lists only one's own unlocks", async () => {
		await assertSucceeds(getDocs(query(collectionGroup(as(CREATOR), "bosses"), where("uid", "==", CREATOR))));
		await assertFails(getDocs(query(collectionGroup(as(BOB), "bosses"), where("uid", "==", CREATOR))));
	});

	test("a Big Boss unlock is read only by its uid", async () => {
		await assertSucceeds(getDoc(doc(as(BIG), "bigBosses", BIG)));
		await assertFails(getDoc(doc(as(BOB), "bigBosses", BIG)));
	});
});

describe("Players", () => {
	test("every Account reads the Players", async () => {
		await assertSucceeds(getDocs(collection(as(BOB), "games", GAME, "players")));
	});

	test("Join takes the next Seat in the current Round, under the Account's name", async () => {
		await assertSucceeds(join(db(CAROL), CAROL, ({ uid, ...data }) => data));
	});

	test("Join from code before phase 6 also sends the Account's own uid", async () => {
		await assertSucceeds(join(db(CAROL), CAROL));
	});

	test("Join is refused with a wrong Seat, Round, uid or name, a Card, or outside Running and Ended", async () => {
		await assertFails(join(db(CAROL), CAROL, (data) => ({ ...data, seat: 5 })));
		await assertFails(join(db(CAROL), CAROL, (data) => ({ ...data, round: 0 })));
		await assertFails(join(db(CAROL), CAROL, (data) => ({ ...data, uid: ALICE })));
		await assertFails(join(db(CAROL), "cc"));
		await assertFails(join(db(CAROL), CAROL, (data) => ({ ...data, ...card() })));
		await assertFails(join(db(CAROL), CAROL, (data) => data, DRAFT));
	});

	test("Join is allowed while Ended", async () => {
		await setStatus("ended");
		await assertSucceeds(join(db(CAROL), CAROL));
	});

	test("seat and joinedAt are set once", async () => {
		await assertFails(updateDoc(playerDoc(as(ALICE), ALICE), { seat: 7 }));
		await assertFails(updateDoc(playerDoc(as(CREATOR), ALICE), { joinedAt: serverTimestamp() }));
	});

	test("nobody changes a Player's uid", async () => {
		await assertFails(updateDoc(playerDoc(as(BOB), BOB), { uid: BOB }));
		await assertFails(updateDoc(playerDoc(as(CAROL), BOB), { uid: ALICE }));
		await assertFails(updateDoc(playerDoc(as(CREATOR), ALICE), { uid: BOB }));
	});

	test("the Account named like the Player Ticks while Running or Ended, in the current Round", async () => {
		await assertSucceeds(updateDoc(playerDoc(as(ALICE), ALICE), card()));
		await assertSucceeds(updateDoc(playerDoc(as(ALICE), ALICE), { "card.items": arrayUnion("c") }));
		await assertSucceeds(updateDoc(playerDoc(as(ALICE), ALICE), { "card.items": arrayRemove("a") }));
		await assertSucceeds(updateDoc(playerDoc(as(ALICE), ALICE), { "card.instantBingo": false }));
		await setStatus("ended");
		await assertSucceeds(updateDoc(playerDoc(as(ALICE), ALICE), card()));
		await setStatus("archived");
		await assertFails(updateDoc(playerDoc(as(ALICE), ALICE), card()));
	});

	test("the Account named like the Player Ticks also when the stored uid is another's", async () => {
		await assertSucceeds(updateDoc(playerDoc(as(BOB), BOB), card()));
	});

	test("nobody else Ticks, not even a Boss or the Account whose uid the Player holds", async () => {
		await assertFails(updateDoc(playerDoc(as(BOB), ALICE), card()));
		await assertFails(updateDoc(playerDoc(as(CREATOR), ALICE), card()));
		await assertFails(updateDoc(playerDoc(as(CAROL), BOB), card()));
	});

	test("a Card is refused in another Round, malformed, or with other fields", async () => {
		await assertFails(updateDoc(playerDoc(as(ALICE), ALICE), card({ round: 0 })));
		await assertFails(updateDoc(playerDoc(as(ALICE), ALICE), card({ items: Array.from({ length: 25 }, (_, i) => `${i}`) })));
		await assertFails(updateDoc(playerDoc(as(ALICE), ALICE), card({ instantBingo: "yes" })));
		await assertFails(updateDoc(playerDoc(as(ALICE), ALICE), card({ extra: 1 })));
		await assertFails(updateDoc(playerDoc(as(ALICE), ALICE), { card: { round: 1, items: [] } }));
		await assertFails(updateDoc(playerDoc(as(ALICE), ALICE), { ...card(), score: 3 }));
	});

	test("the Account named like the Player publishes the Score while Running, in the current Round, whatever uid it holds", async () => {
		await assertSucceeds(setDoc(playerDoc(as(ALICE), ALICE), score(), { merge: true }));
		await assertSucceeds(setDoc(playerDoc(as(BOB), BOB), score(), { merge: true }));
	});

	test("nobody else publishes a Player's Score, not even the Account whose uid it holds", async () => {
		await assertFails(setDoc(playerDoc(as(BOB), ALICE), score(), { merge: true }));
		await assertFails(setDoc(playerDoc(as(CAROL), BOB), score(), { merge: true }));
	});

	test("a Score is refused in another Round, while Ended, or without publishedAt", async () => {
		await assertFails(setDoc(playerDoc(as(ALICE), ALICE), score({ round: 0 }), { merge: true }));
		await assertFails(setDoc(playerDoc(as(ALICE), ALICE), score({ publishedAt: Timestamp.fromMillis(0) }), { merge: true }));
		const { publishedAt, ...withoutTime } = score();
		await assertFails(setDoc(playerDoc(as(ALICE), ALICE), withoutTime, { merge: true }));
		await setStatus("ended");
		await assertFails(setDoc(playerDoc(as(ALICE), ALICE), score(), { merge: true }));
	});

	test("a Score outside 0–5 is refused", async () => {
		await assertFails(setDoc(playerDoc(as(ALICE), ALICE), score({ score: 6 }), { merge: true }));
	});

	test("a Boss writes test Scores", async () => {
		await assertSucceeds(setDoc(playerDoc(as(CREATOR), ALICE), score(), { merge: true }));
	});

	test("a Boss Resets a Player, also while Ended; nobody else", async () => {
		await assertFails(setDoc(playerDoc(as(ALICE), ALICE), resetWrite(), { merge: true }));
		await assertFails(setDoc(playerDoc(as(BOB), ALICE), resetWrite(), { merge: true }));
		await assertSucceeds(setDoc(playerDoc(as(CREATOR), ALICE), resetWrite(), { merge: true }));
		await setStatus("ended");
		await assertSucceeds(setDoc(playerDoc(as(BIG), ALICE), resetWrite(), { merge: true }));
	});

	test("a Reset must delete the Card", async () => {
		const { card: _, ...keepCard } = resetWrite();
		await assertFails(setDoc(playerDoc(as(CREATOR), ALICE), keepCard, { merge: true }));
	});

	test("a Reset doesn't touch uid", async () => {
		await assertFails(setDoc(playerDoc(as(CREATOR), ALICE), resetWrite({ uid: deleteField() }), { merge: true }));
		await assertFails(setDoc(playerDoc(as(CREATOR), ALICE), resetWrite({ uid: BOB }), { merge: true }));
	});
});
