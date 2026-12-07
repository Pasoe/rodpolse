import { loadJson } from "../data/files.js";
import { createTickStore } from "../data/tickStore.js";
import { INSTANT_BINGO_LABEL, MILESTONES, SQUARE_COUNT, dealCard, dealInstantBingo, evaluate } from "../domain/card.js";
import { findPlayer } from "../domain/roster.js";
import { mulberry32, xmur3 } from "../util/random.js";
import { buildCardView, fitText, renderState, renderTickCounts } from "../ui/cardView.js";
import { observeSize } from "../ui/dom.js";
import { mountGarland } from "../ui/garland.js";
import { showLeaderboard } from "../ui/leaderboard.js";
import { showMessage } from "../ui/page.js";
import { RAIN_SAUSAGES, createSausageSky } from "../ui/sausageSky.js";
import { createShake } from "../ui/shake.js";
import { createToast } from "../ui/toast.js";

export async function initCard(initials) {
	const [game, roster] = await Promise.all([loadJson("game.json"), loadJson("roster.json")]);
	const player = findPlayer(roster, initials);
	if (!player) {
		showMessage(`There is no Player with the initials "${initials.toUpperCase()}".`);
		return;
	}

	const itemPool = [...new Set(game.items)];
	if (itemPool.length < SQUARE_COUNT - 1) {
		throw new Error(`The Item Pool needs at least ${SQUARE_COUNT - 1} different Items.`);
	}
	const instantBingoPool = [...new Set(game.instantBingoItems ?? [])];
	if (!instantBingoPool.length) {
		throw new Error("The Instant Bingo Pool needs at least one Item.");
	}

	const seedText = `${game.salt}|${player}`;
	const squares = dealCard(itemPool, seedText);
	const instantBingoItem = dealInstantBingo(instantBingoPool, roster, player, game.salt);
	const ticks = createTickStore(`bingo:${seedText}`, squares, instantBingoItem);
	const view = buildCardView(player, game.title, squares, game.freeSquare, instantBingoItem, mulberry32(xmur3(seedText)()));
	const sky = createSausageSky();
	const announce = createToast(view.toast);

	document.title = `${player.toUpperCase()} – ${game.title}`;
	renderState(view, ticks.ticked, evaluate(ticks));
	const publishScore = showLeaderboard(view.leaderboard, game.salt, roster, {
		player,
		onStanding: (standing) => {
			view.ownRank.textContent = `#${standing.rank}`;
		},
		onTickCounts: (counts) => renderTickCounts(view, squares, counts),
		onResets: (resets) => {
			if (resets === ticks.resets) {
				return null;
			}
			const hadTicks = ticks.ticked.size > 1 || ticks.isInstantBingo;
			ticks.reset(resets);
			const result = evaluate(ticks);
			renderState(view, ticks.ticked, result);
			if (hadTicks) {
				announce("Card reset by the Boss");
			}
			return result;
		}
	});
	publishScore(evaluate(ticks));

	const shake = createShake();
	const tick = (toggle) => {
		const before = evaluate(ticks);
		toggle();
		const after = evaluate(ticks);
		renderState(view, ticks.ticked, after);
		celebrate(before, after, sky.rain, announce, shake);
		publishScore(after);
	};
	view.card.addEventListener("click", (event) => {
		const square = event.target.closest("button.square");
		if (square) {
			tick(() => ticks.toggle(view.squares.indexOf(square)));
		}
	});
	view.instantBingo.addEventListener("click", () => tick(ticks.toggleInstantBingo));

	mountGarland(view.frame, sky);
	observeSize(view.card, () => view.squares.forEach(fitText));
}

// Celebrates the highest Point the Tick just earned, if any. The Instant Bingo also shakes the page.
function celebrate(before, after, rain, announce, shake) {
	const earned = after.points.findLastIndex((isHeld, index) => isHeld && !before.points[index]);
	if (earned < 0) {
		return;
	}
	if (earned === MILESTONES.length) {
		rain(RAIN_SAUSAGES.instantBingo);
		shake();
		announce(`${INSTANT_BINGO_LABEL}!`);
		return;
	}
	rain(after.isFullCard ? RAIN_SAUSAGES.fullCard : RAIN_SAUSAGES.milestone);
	announce(`${MILESTONES[earned].label}!`);
}
