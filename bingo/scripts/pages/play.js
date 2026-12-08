import { connectGame } from "../data/gameStore.js";
import { STATUS, canJoin } from "../domain/game.js";
import { app, element } from "../ui/dom.js";
import { mountGarland } from "../ui/garland.js";
import { showLeaderboard } from "../ui/leaderboard.js";
import { showMessage } from "../ui/page.js";
import { createSausageSky } from "../ui/sausageSky.js";
import { initCard } from "./card.js";

// The play page: the Account's own Player's Card, otherwise the Join page, which Joins the Account by its name.
export async function initPlay(gameId) {
	const store = await connectGame(gameId);
	const game = await store.loadGame();
	if (!game) {
		showMessage("There is no Game at this link.");
		return;
	}
	if (!game.isMigrated) {
		showMessage("This Game isn't ready yet.");
		return;
	}
	if (game.status === STATUS.draft) {
		showMessage(`${game.title || "This Game"} hasn't started yet. Try again once the Boss starts it.`);
		return;
	}
	if (game.status === STATUS.archived) {
		showMessage(`${game.title || "This Game"} is over and has been archived.`);
		return;
	}
	const own = await store.findOwnPlayer();
	if (!own) {
		showJoin(store, game);
		return;
	}
	// Claiming may find the Player claimed meanwhile, by another Account.
	const owner = own.data.uid ?? await store.claim(own.id);
	if (owner !== store.uid) {
		showMessage(`${own.id.toUpperCase()} belongs to another Account. To play it, ask the Boss to Release ${own.id.toUpperCase()}, then reload this page.`);
		return;
	}
	await initCard(store, game, own.id, { ...own.data, uid: owner });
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
	mountGarland(frame, createSausageSky());
	showLeaderboard(leaderboard, store);

	if (!canJoin(game.status)) {
		button.hidden = true;
		note.textContent = `${name} isn't playing in this Game, and it can't be joined any more.`;
		return;
	}
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		button.disabled = true;
		try {
			// If the Player was added meanwhile, the reload opens or claims it all the same.
			await store.join();
			location.reload();
		} catch (failure) {
			note.textContent = failure.message;
			button.disabled = false;
		}
	});
}