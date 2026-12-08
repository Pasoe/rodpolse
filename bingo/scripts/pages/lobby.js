import { connectGame } from "../data/gameStore.js";
import { connectGames } from "../data/games.js";
import { STATUS, canJoin } from "../domain/game.js";
import { canCreateGame } from "../domain/permissions.js";
import { LIVE_GAME_ID, newGameUrl, playUrl } from "../routes.js";
import { app, element } from "../ui/dom.js";
import { bossGameEntry } from "../ui/gameList.js";

// The Lobby, /bingo/: the live Game first, then the listed Games that are Running or Ended, newest first, each linking
// to its Join page. Unlisted Games are reached only by their Game link. Below them, My Games: the Games this device is
// a Boss of, each linking to its Boss page, and Create Game.
export async function initLobby() {
	document.title = "Bingo";
	document.body.classList.add("entry");
	const list = element("ul", "game-list");
	const note = element("p", "boss-note");
	note.setAttribute("role", "status");
	const myGames = element("section", "my-games");
	const myList = element("ul", "game-list");
	const myNote = element("p", "boss-note");
	myNote.setAttribute("role", "status");
	myGames.append(element("h2", "leaderboard-title", "My Games"), myList, myNote);
	if (canCreateGame()) {
		const create = element("a", "boss-action create-game", "Create Game");
		create.href = newGameUrl();
		myGames.append(create);
	}
	app.replaceChildren(element("h1", "title", "Bingo"), list, note, myGames);

	const gamesStore = connectGames();
	// The queries' errors link to the indexes they need, so the Big Boss can create them.
	const listOrShow = (listGames, errorNote, what) => gamesStore.then(listGames).catch((error) => {
		console.error(error);
		errorNote.textContent = `${what} unavailable: ${error.message}`;
		return [];
	});
	const [live, listed, mine] = await Promise.all([
		connectGame(LIVE_GAME_ID).then((store) => store.loadGame()).catch(() => null),
		listOrShow((games) => games.listLobby(), note, "The list of Games is"),
		listOrShow((games) => games.listMine(), myNote, "My Games are")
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
	myList.replaceChildren(...mine.map(({ id, game }) => bossGameEntry(id, game)));
	if (!mine.length && !myNote.textContent) {
		myNote.textContent = "Games you create, or unlock with a Boss Password, show up here.";
	}
}
