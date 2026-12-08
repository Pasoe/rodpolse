import { connectBosses } from "../data/bosses.js";
import { connectGames } from "../data/games.js";
import { canCreateGame } from "../domain/permissions.js";
import { bossUrl } from "../routes.js";
import { app, element } from "../ui/dom.js";
import { createGameForm } from "../ui/gameForm.js";
import { askPassword } from "../ui/passwordForm.js";

// Create Game, /bingo/new/: only the Big Boss until phase 4. Asks for the Big Boss Password unless this device is
// already the Big Boss. The new Game starts as a Draft, with this device as its Boss, and opens on its Boss page, where
// the Pools can still be edited until it is started. Pools can be copied from an existing Game.
export async function initNewGame() {
	document.title = "Create Game";
	document.body.classList.add("boss");
	const bosses = await connectBosses();
	if (!canCreateGame({ isBigBoss: await bosses.isBigBoss() })) {
		await askPassword("Big Boss Password", (password) => bosses.unlockBigBoss(password),
			"Only the Big Boss creates Games.");
	}
	const games = await connectGames();
	const existing = await games.listAll();

	const header = element("header", "header");
	header.append(element("h1", "player", "Create Game"));
	const form = element("form", "game-editor");
	const copyFrom = element("select");
	copyFrom.id = "copy-from";
	copyFrom.append(element("option", "", "Copy the Pools from…"));
	existing.forEach(({ id, game }) => {
		const option = element("option", "", game.title || id);
		option.value = id;
		copyFrom.append(option);
	});
	copyFrom.value = "";
	const copyLabel = element("label", "visually-hidden", "Copy the Pools from a Game");
	copyLabel.htmlFor = copyFrom.id;
	const gameForm = createGameForm();
	const passwordLabel = element("label", "", "Boss Password, for the Bosses who will run the Game");
	const password = element("input");
	Object.assign(password, { id: "boss-password", type: "password", autocomplete: "new-password", required: true });
	passwordLabel.htmlFor = password.id;
	gameForm.element.append(passwordLabel, password);
	const create = element("button", "boss-action", "Create Game");
	const note = element("p", "boss-note");
	note.setAttribute("role", "status");
	form.append(copyLabel, copyFrom, gameForm.element, create, note);
	app.replaceChildren(header, form);
	gameForm.focus();

	copyFrom.addEventListener("change", () => {
		const source = existing.find(({ id }) => id === copyFrom.value)?.game;
		if (source) {
			gameForm.fill({ freeSquare: source.freeSquare, items: source.items, instantBingoItems: source.instantBingoItems });
		}
	});

	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		const fields = gameForm.read();
		if (!fields.title || !password.value.trim()) {
			note.textContent = "The Game needs a title and a Boss Password.";
			return;
		}
		create.disabled = true;
		note.textContent = "Working…";
		try {
			location.href = bossUrl(await games.createGame(fields, password.value));
		} catch (error) {
			note.textContent = `Could not create the Game: ${error.message}`;
			create.disabled = false;
		}
	});
}
