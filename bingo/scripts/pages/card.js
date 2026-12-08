import { createTickStore, forgetSavedCard, readSavedCard } from "../data/tickStore.js";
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

// The Player's Card in the Game, dealt from the Game's seed and the Player's ID and Seat. store comes from
// connectGame(); game and data are the Game and the Player as loaded. Its Ticks live on the Player in Firestore, so
// every device of the Account shows the same Card.
export async function initCard(store, game, player, data) {
	const { itemPool, instantBingoPool } = poolsOf(game);
	if (data.seat === undefined) {
		throw new Error(`${player.toUpperCase()} has no Seat in this Game.`);
	}

	const seedText = `${game.seed}|${player}`;
	const squares = dealCard(itemPool, seedText);
	const instantBingoItem = dealInstantBingo(instantBingoPool, data.seat, game.seed);
	const ticks = createTickStore(squares);
	ticks.apply(await moveSavedTicks(store, game, player, data, `bingo:${seedText}`, instantBingoItem), game.round);
	const view = buildCardView(player, game.title, squares, game.freeSquare, instantBingoItem, mulberry32(xmur3(seedText)()));
	const sky = createSausageSky();
	const announce = createToast(view.toast);

	document.title = `${player.toUpperCase()} – ${game.title}`;
	renderState(view, ticks.ticked, evaluate(ticks));
	// The Round and Resets the Card has seen, so it notices a Reset by the Boss or a new Round, and whether the stored
	// card is from this Round, so a Tick knows whether to start it.
	let seen = { round: game.round, resets: data.resets ?? 0 };
	let isStoredInRound = data.card?.round === game.round;
	let isReleased = false;
	showLeaderboard(view.leaderboard, store, {
		player,
		onStanding: (standing) => {
			view.ownRank.textContent = `#${standing.rank}`;
		},
		onTickCounts: (counts) => renderTickCounts(view, squares, counts),
		onPlayer: (latest, latestGame) => {
			const isReset = latestGame.round !== seen.round || (latest.resets ?? 0) !== seen.resets;
			const hadTicks = ticks.ticked.size > 1 || ticks.isInstantBingo;
			seen = { round: latestGame.round, resets: latest.resets ?? 0 };
			isStoredInRound = latest.card?.round === latestGame.round;
			ticks.apply(latest.card, latestGame.round);
			const result = evaluate(ticks);
			renderState(view, ticks.ticked, result);
			if (isReset && hadTicks) {
				announce("Card reset by the Boss");
			}
			return result;
		},
		onReleased: () => {
			if (!isReleased) {
				isReleased = true;
				showMessage(`The Boss Released ${player.toUpperCase()}. Reload this page to play again.`);
			}
		}
	});

	const shake = createShake();
	const tick = (toggle) => {
		const before = evaluate(ticks);
		const change = toggle();
		if (!change) {
			return;
		}
		const after = evaluate(ticks);
		renderState(view, ticks.ticked, after);
		celebrate(before, after, sky.rain, announce, shake);
		store.tick(player, ticks.cardIn(seen.round), change, isStoredInRound).catch((error) => {
			console.error(error);
			announce("The Tick wasn't saved");
		});
		isStoredInRound = true;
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

// Moves Ticks this device saved before Accounts onto the Player once, and returns the card to show.
async function moveSavedTicks(store, game, player, data, storageKey, instantBingoItem) {
	if (data.card?.round === game.round || (game.status !== "running" && game.status !== "ended")) {
		return data.card;
	}
	const saved = readSavedCard(storageKey, game.round, data.resets ?? 0, instantBingoItem);
	if (!saved) {
		return data.card;
	}
	try {
		await store.saveCard(player, saved);
		forgetSavedCard(storageKey);
		return saved;
	} catch (error) {
		console.error(error);
		return data.card;
	}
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
