import { FREE_INDEX, INSTANT_BINGO_LABEL, MILESTONES } from "../domain/card.js";
import { STATUS, canTick } from "../domain/game.js";
import { app, element, image } from "./dom.js";

const MIN_FONT_PX = 7;
const SQUEEZED_MIN_FONT_PX = 4.5;
const MAX_FONT_PX = 18;

export function buildCardView(player, title, squares, freeSquareText, instantBingoItem, random) {
	const header = element("header", "header");
	const pips = element("ol", "pips");
	MILESTONES.forEach((milestone) => pips.append(element("li", "pip", milestone.label)));
	pips.append(element("li", "pip instant-bingo-pip", INSTANT_BINGO_LABEL));
	header.append(element("p", "title", title), element("h1", "player", player.toUpperCase()), pips);

	const card = element("div", "card");
	card.setAttribute("role", "group");
	card.setAttribute("aria-label", "Bingo Card");
	const squareElements = squares.map((item, index) => {
		const isFree = index === FREE_INDEX;
		const square = element(isFree ? "div" : "button", isFree ? "square free" : "square");
		if (!isFree) {
			square.type = "button";
		}
		square.style.setProperty("--dauber-x", `${Math.round((random() - 0.5) * 10)}%`);
		square.style.setProperty("--dauber-y", `${Math.round((random() - 0.5) * 10)}%`);
		square.style.setProperty("--dauber-turn", `${Math.round(random() * 360)}deg`);
		square.style.setProperty("--dauber-flip", random() < 0.5 ? "-1" : "1");
		square.append(element("span", "text", isFree ? freeSquareText : item));
		if (!isFree) {
			const tickCount = element("span", "tick-count");
			tickCount.setAttribute("aria-hidden", "true");
			tickCount.hidden = true;
			square.append(tickCount);
		}
		card.append(square);
		return square;
	});
	[...pips.children].forEach((pip) => pip.style.setProperty("--candle-turn", `${Math.round((random() - 0.5) * 30)}deg`));

	const frame = element("div", "frame");
	frame.append(card);
	const instantBingo = element("button", "instant-bingo");
	instantBingo.type = "button";
	instantBingo.append(
		image("golden-thumb.png", "instant-bingo-thumb"),
		element("span", "instant-bingo-label", `${INSTANT_BINGO_LABEL}!`),
		element("span", "instant-bingo-item", instantBingoItem)
	);
	const leaderboard = element("details", "leaderboard");
	const summary = element("summary", "leaderboard-title", "Leaderboard");
	const ownRank = element("span", "own-rank");
	summary.append(ownRank);
	leaderboard.append(summary);
	const toast = element("p", "toast");
	toast.setAttribute("role", "status");
	const endedNote = element("p", "ended-note card-ended-note");
	endedNote.hidden = true;
	app.replaceChildren(header, endedNote, frame, instantBingo, leaderboard, toast);

	return { header, card, frame, instantBingo, leaderboard, ownRank, toast, endedNote, pips: [...pips.children], squares: squareElements };
}

// Only a Running Game's Card can be Ticked; otherwise its Squares and Instant Bingo are disabled and a note says why:
// the game has ended, or is archived.
export function setTickable(view, status) {
	const isTickable = canTick(status);
	view.squares.forEach((square) => {
		if (square instanceof HTMLButtonElement) {
			square.disabled = !isTickable;
		}
	});
	view.instantBingo.disabled = !isTickable;
	view.endedNote.textContent = status === STATUS.archived
		? "The game is archived, so the Card can't be Ticked."
		: "The game has ended, so the Card can't be Ticked.";
	view.endedNote.hidden = isTickable;
}

export function renderState(view, ticked, result) {
	const squaresInLines = new Set(result.lines.flat());
	view.squares.forEach((square, index) => {
		square.classList.toggle("ticked", ticked.has(index));
		square.classList.toggle("in-line", squaresInLines.has(index));
		if (index !== FREE_INDEX) {
			square.setAttribute("aria-pressed", String(ticked.has(index)));
		}
	});
	view.instantBingo.classList.toggle("ticked", result.isInstantBingo);
	view.instantBingo.setAttribute("aria-pressed", String(result.isInstantBingo));
	view.pips.forEach((pip, index) => pip.classList.toggle("reached", result.points[index]));
}

// Shows each Square's Tick Count in its corner. The Square's title says it in words, for screen readers and hovering.
// A Square nobody has Ticked shows none.
export function renderTickCounts(view, squares, counts) {
	view.squares.forEach((square, index) => {
		const badge = square.querySelector(".tick-count");
		if (!badge) {
			return;
		}
		const count = counts.get(squares[index]) ?? 0;
		badge.textContent = String(count);
		badge.hidden = count === 0;
		if (count) {
			square.title = `Ticked by ${count} ${count === 1 ? "Player" : "Players"}`;
		} else {
			square.removeAttribute("title");
		}
	});
}

// Shrinks an Item's text until it fits its Square. An Item that doesn't fit at the normal minimum size gets
// "squeezed": tighter spacing, broken words and an even smaller minimum, so it always shows in full.
export function fitText(square) {
	const text = square.firstElementChild;
	let maxHeight = 0;
	const measure = () => {
		const style = getComputedStyle(square);
		maxHeight = square.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
	};
	const fits = (size) => {
		text.style.fontSize = `${size}px`;
		return text.scrollWidth <= text.clientWidth && text.offsetHeight <= maxHeight;
	};

	square.classList.remove("squeeze");
	measure();
	let low = MIN_FONT_PX;
	if (!fits(MIN_FONT_PX)) {
		square.classList.add("squeeze");
		measure();
		low = SQUEEZED_MIN_FONT_PX;
	}
	let high = Math.max(MIN_FONT_PX, Math.min(MAX_FONT_PX, square.clientWidth * 0.24));
	if (fits(high)) {
		return;
	}
	while (high - low > 0.25) {
		const middle = (low + high) / 2;
		if (fits(middle)) {
			low = middle;
		} else {
			high = middle;
		}
	}
	fits(low);
}
