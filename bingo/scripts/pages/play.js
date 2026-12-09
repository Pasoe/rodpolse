import { connectBosses } from "../data/bosses.js";
import { connectGame } from "../data/gameStore.js";
import { STATUS, canJoin } from "../domain/game.js";
import { canManage } from "../domain/permissions.js";
import { hasGarland } from "../domain/skin.js";
import { bossUrl } from "../routes.js";
import { app, element } from "../ui/dom.js";
import { mountGarland } from "../ui/garland.js";
import { showLeaderboard } from "../ui/leaderboard.js";
import { showBossLink, showMessage } from "../ui/page.js";
import { createSausageSky } from "../ui/sausageSky.js";
import { applySkin } from "../ui/skin.js";
import { initCard } from "./card.js";

// The play page: the Account's own Player's Card, otherwise the Join page, which Joins the Account by its name. An
// Archived Game is there only for its Bosses and the Big Boss: their Player's Card read-only, or a note that it is
// archived. Everyone else is told there is no Game at the link.
export async function initPlay(gameId) {
	const store = await connectGame(gameId);
	const game = await store.loadGame();
	if (!game) {
		showMessage("There is no Game at this link.");
		return;
	}
	if (game.status === STATUS.archived && !(await isBossOf(gameId))) {
		showMessage("There is no Game at this link.");
		return;
	}
	applySkin(game.skin);
	if (game.status === STATUS.draft) {
		showMessage(`${game.title || "This Game"} hasn't started yet. Try again once the Boss starts it.`);
		return;
	}
	if (game.status === STATUS.archived) {
		// An Archived Game's Card is read-only, like an Ended one's; without a Player there is nothing to look back on.
		const own = await store.findOwnPlayer();
		if (!own) {
			showMessage(`${game.title || "This Game"} is over and has been archived.`);
			return;
		}
		offerBossPage(gameId);
		await initCard(store, game, own.id, own.data);
		return;
	}
	offerBossPage(gameId);
	const own = await store.findOwnPlayer();
	if (!own) {
		showJoin(store, game);
		return;
	}
	await initCard(store, game, own.id, own.data);
}

// Whether this Account is a Boss of the Game or the Big Boss. A failed check counts as no.
async function isBossOf(gameId) {
	try {
		return canManage(await (await connectBosses()).roleIn(gameId));
	} catch (error) {
		console.warn("Couldn't check the Boss role", error);
		return false;
	}
}

// Links Bosses and the Big Boss to the Boss page, without holding up the Card or Join page.
async function offerBossPage(gameId) {
	try {
		const bosses = await connectBosses();
		if (canManage(await bosses.roleIn(gameId))) {
			showBossLink(bossUrl(gameId));
		}
	} catch (error) {
		console.warn("Couldn't check the Boss role", error);
	}
}

// The Join page, with the Leaderboard below: one button that Joins the Account as a new Player under its name.
function showJoin(store, game) {
	const name = store.name.toUpperCase();
	document.body.classList.add("entry");
	document.title = game.title;
	const form = element("form", "entry-form");
	const button = element("button", "", `Join as ${name}`);
	const note = element("p", "error");
	note.setAttribute("role", "alert");
	form.append(button, note);
	const frame = element("div", "frame");
	frame.append(form);
	const leaderboard = element("section", "leaderboard");
	leaderboard.append(element("h2", "leaderboard-title", "Leaderboard"));
	app.replaceChildren(element("h1", "title", game.title), frame, leaderboard);
	if (hasGarland(game.skin)) {
		mountGarland(frame, createSausageSky());
	}
	showLeaderboard(leaderboard, store);

	if (!canJoin(game.status)) {
		button.hidden = true;
		note.textContent = `The game has ended, so ${name} can't join it.`;
		return;
	}
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		button.disabled = true;
		try {
			// If the Player was added meanwhile, the reload opens it all the same.
			await store.join();
			location.reload();
		} catch (failure) {
			note.textContent = failure.message;
			button.disabled = false;
		}
	});
}