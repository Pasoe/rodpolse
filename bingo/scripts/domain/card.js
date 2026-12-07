import { mulberry32, shuffle, xmur3 } from "../util/random.js";
import { normalizeInitials } from "./roster.js";

const SIZE = 5;
export const SQUARE_COUNT = SIZE * SIZE;
export const FREE_INDEX = Math.floor(SQUARE_COUNT / 2);
export const MILESTONES = [
	{ label: "1 Line", isReached: (lineCount) => lineCount >= 1 },
	{ label: "2 Lines", isReached: (lineCount) => lineCount >= 2 },
	{ label: "3 Lines", isReached: (lineCount) => lineCount >= 3 },
	{ label: "Full Card", isReached: (lineCount, isFullCard) => isFullCard }
];
// The Instant Bingo is worth one more Point on top of the Milestones.
export const INSTANT_BINGO_LABEL = "Instant Bingo";
export const MAX_SCORE = MILESTONES.length + 1;
export const LINES = buildLines();

export function dealCard(itemPool, seedText) {
	const squares = shuffle(itemPool, mulberry32(xmur3(seedText)())).slice(0, SQUARE_COUNT - 1);
	squares.splice(FREE_INDEX, 0, null);
	return squares;
}

// The Items on a Card's Ticked Squares, in Card order. The Free Square holds none.
export function tickedItemsOf(squares, ticked) {
	return squares.filter((item, index) => item !== null && ticked.has(index));
}

// Deals the Instant Bingo Pool round the Roster like a deck of cards, shuffled once for the whole game, so every Item
// is used before any is used twice. Players are dealt in Roster order: adding Players at the end changes nothing, but
// removing or reordering Players changes the Items of the Players after them.
export function dealInstantBingo(instantBingoPool, roster, player, salt) {
	const deck = shuffle(instantBingoPool, mulberry32(xmur3(`${salt}|instant-bingo`)()));
	return deck[roster.map(normalizeInitials).indexOf(player) % deck.length];
}

// points holds whether each Point is held: one per Milestone, then the Instant Bingo. tickedItems are published for
// the Tick Counts.
export function evaluate({ ticked, isInstantBingo, tickedItems }) {
	const lines = LINES.filter((line) => line.every((index) => ticked.has(index)));
	const isFullCard = ticked.size === SQUARE_COUNT;
	const milestones = MILESTONES.map((milestone) => milestone.isReached(lines.length, isFullCard));
	const points = [...milestones, isInstantBingo];
	const ticksToGo = ticksToNextMilestone(ticked, lines, milestones.filter(Boolean).length);
	return { lines, isFullCard, isInstantBingo, tickedItems, points, score: points.filter(Boolean).length, ticksToGo };
}

// The fewest Ticks that reach the Card's next Milestone, or null on a Full Card. Every Milestone before the Full Card
// is one more Line, so it takes the Line with the fewest unticked Squares; the Full Card takes every unticked Square.
// The Instant Bingo is left out, as it is always one Tick away.
function ticksToNextMilestone(ticked, lines, milestoneCount) {
	if (milestoneCount === MILESTONES.length) {
		return null;
	}
	if (milestoneCount === MILESTONES.length - 1) {
		return SQUARE_COUNT - ticked.size;
	}
	return Math.min(...LINES.filter((line) => !lines.includes(line)).map((line) => line.filter((index) => !ticked.has(index)).length));
}

function buildLines() {
	const lines = [];
	for (let i = 0; i < SIZE; i++) {
		const row = [];
		const column = [];
		for (let j = 0; j < SIZE; j++) {
			row.push(i * SIZE + j);
			column.push(j * SIZE + i);
		}
		lines.push(row, column);
	}
	const diagonal = [];
	const antiDiagonal = [];
	for (let i = 0; i < SIZE; i++) {
		diagonal.push(i * SIZE + i);
		antiDiagonal.push(i * SIZE + (SIZE - 1 - i));
	}
	lines.push(diagonal, antiDiagonal);
	return lines;
}
