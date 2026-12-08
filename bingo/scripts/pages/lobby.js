import { connectGame } from "../data/gameStore.js";
import { connectGames } from "../data/games.js";
import { STATUS, canJoin } from "../domain/game.js";
import { LIVE_GAME_ID, playUrl } from "../routes.js";
import { app, element } from "../ui/dom.js";

// The Lobby, /bingo/: the live Game first, then the listed Games that are Running or Ended, newest first, each linking
// to its Join page. Unlisted Games are reached only by their Game link.
export async function initLobby() {
	document.title = "Bingo";
	document.body.classList.add("entry");
	const list = element("ul", "game-list");
	const note = element("p", "boss-note");
	note.setAttribute("role", "status");
	app.replaceChildren(element("h1", "title", "Bingo"), list, note);

	const [live, listed] = await Promise.all([
		connectGame(LIVE_GAME_ID).then((store) => store.loadGame()).catch(() => null),
		connectGames().then((games) => games.listLobby()).catch((error) => {
			// The query's error links to the composite index it needs, so the Big Boss can create it.
			console.error(error);
			note.textContent = `The list of Games is unavailable: ${error.message}`;
			return [];
		})
	]);
	const shown = listed.filter(({ id }) => id !== LIVE_GAME_ID);
	if (live?.isMigrated && canJoin(live.status)) {
		shown.unshift({ id: LIVE_GAME_ID, game: live });
	}
	list.replaceChildren(...shown.map(({ id, game }) => {
		const link = element("a", "", game.title || "Untitled Game");
		link.href = playUrl(id);
		const item = element("li", "game-entry");
		item.append(link, element("span", "game-status", game.status === STATUS.ended ? "Ended" : "Running"));
		return item;
	}));
	if (!shown.length && !note.textContent) {
		note.textContent = "There are no Games to join right now. Ask your Boss for the Game link.";
	}
}
