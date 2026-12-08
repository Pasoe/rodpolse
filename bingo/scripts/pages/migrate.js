import { loadJson } from "../data/files.js";
import { STATUS, poolsOf } from "../domain/game.js";
import { isValidInitials, normalizeInitials } from "../domain/roster.js";

// Phase 1 only, removed once the live Game is migrated: adds to the Boss's batch the writes that move the live Game
// from game.json and roster.json into Firestore. Its salt becomes the seed and the Roster's order the Seats, so every
// Card deals the same Squares and Instant Bingo as before, and its Ticks still match. game is the Game as stored
// before Migrate (null if it has no document), and players every Player that has a document.
export async function addMigrate(batch, gameId, game, players) {
	const [legacy, rosterFile] = await Promise.all([loadJson("game.json"), loadJson("roster.json")]);
	if (legacy.salt !== gameId) {
		throw new Error(`game.json holds the Game "${legacy.salt}", not this one.`);
	}
	const definition = {
		title: legacy.title,
		freeSquare: legacy.freeSquare,
		items: legacy.items,
		instantBingoItems: legacy.instantBingoItems,
		seed: legacy.salt,
		status: game?.status ?? STATUS.running
	};
	poolsOf(definition);
	const roster = rosterFile.map(normalizeInitials);
	const invalid = roster.find((initials) => !isValidInitials(initials));
	if (invalid !== undefined) {
		throw new Error(`roster.json holds invalid initials "${invalid}".`);
	}
	if (new Set(roster).size !== roster.length) {
		throw new Error("roster.json holds the same initials twice.");
	}
	batch.migrate(definition, roster, new Set(players.keys()));
}
