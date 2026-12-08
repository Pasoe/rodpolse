import { createTickStore } from "../data/tickStore.js";
import { INSTANT_BINGO_LABEL, MILESTONES, dealCard, dealInstantBingo, evaluate } from "../domain/card.js";
import { poolsOf } from "../domain/game.js";
import { mulberry32, xmur3 } from "../util/random.js";
import { buildCardView, fitText, renderState, renderTickCounts } from "../ui/cardView.js";
import { observeSize } from "../ui/dom.js";
import { mountGarland } from "../ui/garland.js";
import { showLeaderboard } from "../ui/leaderboard.js";
import { showMessage } from "../ui/page.js";
import { RAIN_SAUSAGES, createSausageSky } from "../ui/sausageSky.js";
import { createShake } from "../ui/shake.js";
import { createToast } from "../ui/toast.js";

// The Player's Card in the Game, dealt from the Game's seed and the Player's initials and Seat. store comes from
// connectGame(); game and data are the Game and the Player as loaded.
export function initCard(store, game, player, data) {
	const { itemPool, instantBingoPool } = poolsOf(game);
	if (data.seat === undefined) {
		throw new Error(`${player.toUpperCase()} has no Seat in this Game.`);
	}

	const seedText = `${game.seed}|${player}`;
	const squares = dealCard(itemPool, seedText);
	const instantBingoItem = dealInstantBingo(instantBingoPool, data.seat, game.seed);
	const ticks = createTickStore(`bingo:${seedText}`, squares, instantBingoItem);
	const view = buildCardView(player, game.title, squares, game.freeSquare, instantBingoItem, mulberry32(xmur3(seedText)()));
	const sky = createSausageSky();
	const announce = createToast(view.toast);

	// A Reset of the Player or a new Round clears the Card, whether it happened while the Card was open or closed.
	const syncCard = ({ round, resets }) => {
		if (round === ticks.round && resets === ticks.resets) {
			return null;
		}
		const hadTicks = ticks.ticked.size > 1 || ticks.isInstantBingo;
		ticks.reset({ round, resets });
		const result = evaluate(ticks);
		renderState(view, ticks.ticked, result);
		if (hadTicks) {
			announce("Card reset by the Boss");
		}
		return result;
	};

	document.title = `${player.toUpperCase()} – ${game.title}`;
	syncCard({ round: game.round, resets: data.resets ?? 0 });
	renderState(view, ticks.ticked, evaluate(ticks));
	let isReleased = false;
	const publishScore = showLeaderboard(view.leaderboard, store, {
		player,
		onStanding: (standing) => {
			view.ownRank.textContent = `#${standing.rank}`;
		},
		onTickCounts: (counts) => renderTickCounts(view, squares, counts),
		syncCard,
		onReleased: () => {
			if (!isReleased) {
				isReleased = true;
				showMessage(`The Boss Released ${player.toUpperCase()}'s Card from this device. Reload this page to play it here again.`);
			}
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
