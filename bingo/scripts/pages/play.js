import { connectGame } from "../data/gameStore.js";
import { STATUS, canJoin } from "../domain/game.js";
import { isValidInitials, normalizeInitials } from "../domain/roster.js";
import { playUrl } from "../routes.js";
import { app, element } from "../ui/dom.js";
import { mountGarland } from "../ui/garland.js";
import { showLeaderboard } from "../ui/leaderboard.js";
import { showMessage } from "../ui/page.js";
import { createSausageSky } from "../ui/sausageSky.js";
import { initCard } from "./card.js";

// The play page: the Player's Card for known initials, otherwise the Join page, which opens the Card of known
// initials and asks unknown ones to Join.
export async function initPlay(gameId, initials) {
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
	if (initials && isValidInitials(initials)) {
		const data = await store.loadPlayer(initials);
		if (data) {
			// Claiming may find the Card claimed meanwhile, by another device or this one in another tab.
			const owner = data.uid ?? await store.claim(initials);
			if (owner !== store.uid) {
				showMessage(`${initials.toUpperCase()}'s Card is open on another device. To play it here, ask the Boss to Release it, then reload this page.`);
				return;
			}
			initCard(store, game, initials, { ...data, uid: owner });
			return;
		}
	}
	showJoin(store, game, gameId, initials);
}

// The Join page, with the Leaderboard below. Unknown initials turn the button into a Join button, so a typo doesn't
// Join a new Player by accident.
function showJoin(store, game, gameId, initials) {
	document.body.classList.add("entry");
	document.title = game.title;
	const form = element("form", "entry-form");
	const label = element("label", "", "Initials");
	label.htmlFor = "initials";
	const input = element("input");
	Object.assign(input, { id: "initials", name: "initials", autocomplete: "off", spellcheck: false, required: true });
	const button = element("button");
	const note = element("p", "error");
	note.setAttribute("role", "alert");
	form.append(label, input, button, note);
	const frame = element("div", "frame");
	frame.append(form);
	const leaderboard = element("section", "leaderboard");
	leaderboard.append(element("h2", "leaderboard-title", "Leaderboard"));
	app.replaceChildren(element("h1", "title", game.title), frame, leaderboard);
	mountGarland(frame, createSausageSky());
	showLeaderboard(leaderboard, store);

	// The initials the button Joins as, once asked.
	let joining = null;
	const say = (text, isQuestion = false) => {
		note.textContent = text;
		note.classList.toggle("question", isQuestion);
	};
	const askToJoin = (unknown) => {
		if (!canJoin(game.status)) {
			say(`There is no Player "${unknown.toUpperCase()}" in this Game.`);
			return;
		}
		joining = unknown;
		button.textContent = `Join as ${unknown.toUpperCase()}`;
		say(`There is no Player "${unknown.toUpperCase()}" yet. Join the Game as a new Player?`, true);
	};
	const startOver = () => {
		joining = null;
		button.textContent = "Give me bingo";
		say("");
	};
	const check = (typed) => {
		if (!isValidInitials(typed)) {
			say("Initials can only hold the letters a–z, digits and \"-\".");
			return false;
		}
		return true;
	};

	input.addEventListener("input", startOver);
	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		const typed = normalizeInitials(input.value);
		if (!typed || !check(typed)) {
			return;
		}
		button.disabled = true;
		try {
			if (typed === joining) {
				// If someone else Joined with these initials meanwhile, their Card opens all the same.
				await store.join(typed);
				location.href = playUrl(gameId, typed);
			} else if (await store.loadPlayer(typed)) {
				location.href = playUrl(gameId, typed);
			} else {
				askToJoin(typed);
			}
		} catch (failure) {
			say(failure.message);
		} finally {
			button.disabled = false;
		}
	});

	startOver();
	if (initials) {
		input.value = initials;
		if (check(initials)) {
			askToJoin(initials);
		}
	}
}
