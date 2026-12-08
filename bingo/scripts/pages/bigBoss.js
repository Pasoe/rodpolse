import { connectBosses } from "../data/bosses.js";
import { connectGames } from "../data/games.js";
import { STATUS } from "../domain/game.js";
import { bossUrl, newGameUrl, playUrl } from "../routes.js";
import { app, element } from "../ui/dom.js";
import { askPassword } from "../ui/passwordForm.js";

const STATUS_TEXT = { [STATUS.draft]: "Draft", [STATUS.running]: "Running", [STATUS.ended]: "Ended", [STATUS.archived]: "Archived" };

// The Big Boss page, /bingo/boss/ without a Game. Asks for the Big Boss Password unless this device is already the
// Big Boss, then lists every Game, Archived ones included, with its Boss page, its Game link and a way to set its Boss
// Password, and links to Create Game.
export async function initBigBoss() {
	document.title = "Big Boss";
	const bosses = await connectBosses();
	if (!(await bosses.isBigBoss())) {
		await askPassword("Big Boss Password", (password) => bosses.unlockBigBoss(password),
			"Only the site owner knows the Big Boss Password.");
	}

	const header = element("header", "header");
	header.append(element("h1", "player", "Big Boss"));
	const create = element("a", "boss-action create-game", "Create Game");
	create.href = newGameUrl();
	const list = element("ul", "game-list");
	const note = element("p", "boss-note", "Loading…");
	note.setAttribute("role", "status");
	app.replaceChildren(header, create, list, note);

	// Boss pages already unlocked with an old Boss Password stay unlocked.
	const setPassword = async (id, title) => {
		const password = prompt(`Boss Password for ${title}. Boss pages already unlocked stay unlocked.`);
		if (!password?.trim()) {
			return;
		}
		note.textContent = "Working…";
		try {
			await bosses.setBossPassword(id, password);
			note.textContent = `Set the Boss Password for ${title}.`;
		} catch (error) {
			note.textContent = `Could not set the Boss Password: ${error.message}`;
		}
	};

	const games = await (await connectGames()).listAll();
	note.textContent = games.length ? "" : "There are no Games yet.";
	list.replaceChildren(...games.map(({ id, game }) => {
		const title = game.title || id;
		const bossLink = element("a", "", title);
		bossLink.href = bossUrl(id);
		const playLink = element("a", "", "Game link");
		playLink.href = playUrl(id);
		const passwordButton = element("button", "reset", "Set Boss Password");
		passwordButton.type = "button";
		passwordButton.addEventListener("click", () => setPassword(id, title));
		const item = element("li", "game-entry");
		item.append(bossLink, element("span", "game-status", STATUS_TEXT[game.status] ?? game.status), playLink, passwordButton);
		return item;
	}));
}
