import { SQUARE_COUNT } from "./card.js";

// A Game's Status moves draft → running ⇄ ended → archived. Until phase 3 every Game is Running or Ended.
export const STATUS = { draft: "draft", running: "running", ended: "ended", archived: "archived" };
const MOVES = {
	[STATUS.draft]: [STATUS.running],
	[STATUS.running]: [STATUS.ended],
	[STATUS.ended]: [STATUS.running, STATUS.archived],
	[STATUS.archived]: []
};

export function canMove(from, to) {
	return MOVES[from]?.includes(to) ?? false;
}

// Reset game starts the next Round and leaves the Game Running.
export function canResetGame(status) {
	return status === STATUS.running || status === STATUS.ended;
}

export function canJoin(status) {
	return status === STATUS.running || status === STATUS.ended;
}

// The Game's Item Pool and Instant Bingo Pool without repeated Items. Throws if the Item Pool can't fill a Card or the
// Instant Bingo Pool is empty.
export function poolsOf(game) {
	const itemPool = [...new Set(game.items)];
	if (itemPool.length < SQUARE_COUNT - 1) {
		throw new Error(`The Item Pool needs at least ${SQUARE_COUNT - 1} different Items.`);
	}
	const instantBingoPool = [...new Set(game.instantBingoItems)];
	if (!instantBingoPool.length) {
		throw new Error("The Instant Bingo Pool needs at least one Item.");
	}
	return { itemPool, instantBingoPool };
}
