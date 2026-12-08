import { connectBosses } from "../data/bosses.js";
import { connectGame } from "../data/gameStore.js";
import { LIVE_GAME_ID, bossUrl } from "../routes.js";
import { app, element } from "../ui/dom.js";
import { askPassword } from "../ui/passwordForm.js";

// The Big Boss page, /bingo/boss/ without a Game. Asks for the Big Boss Password unless this device is already the
// Big Boss, then shows the live Game with its Boss page and a way to set its Boss Password. Phase 3 lists every Game.
export async function initBigBoss() {
	document.title = "Big Boss";
	const bosses = await connectBosses();
	if (!(await bosses.isBigBoss())) {
		await askPassword("Big Boss Password", (password) => bosses.unlockBigBoss(password),
			"Only the site owner knows the Big Boss Password.");
	}

	const header = element("header", "header");
	header.append(element("h1", "player", "Big Boss"));
	const game = await (await connectGame(LIVE_GAME_ID)).loadGame();
	const link = element("a", "", game?.title || LIVE_GAME_ID);
	link.href = bossUrl(LIVE_GAME_ID);
	const gameLink = element("p", "game-link", "Live Game: ");
	gameLink.append(link);
	const setPassword = element("button", "boss-action", "Set Boss Password");
	setPassword.type = "button";
	const note = element("p", "boss-note");
	note.setAttribute("role", "status");
	app.replaceChildren(header, gameLink, setPassword, note);

	// Boss pages already unlocked with an old Boss Password stay unlocked.
	setPassword.addEventListener("click", async () => {
		const password = prompt("Boss Password for the live Game. Boss pages already unlocked stay unlocked.");
		if (!password?.trim()) {
			return;
		}
		note.textContent = "Working…";
		try {
			await bosses.setBossPassword(LIVE_GAME_ID, password);
			note.textContent = "Set the Boss Password.";
		} catch (error) {
			note.textContent = `Could not set the Boss Password: ${error.message}`;
		}
	});
}
