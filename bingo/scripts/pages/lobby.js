import { connectFirestore, signOut } from "../data/firebase.js";
import { connectGame } from "../data/gameStore.js";
import { connectGames } from "../data/games.js";
import { LOBBY_STATUSES, STATUS } from "../domain/game.js";
import { canCreateGame } from "../domain/permissions.js";
import { LIVE_GAME_ID, newGameUrl, playUrl, skinUrl } from "../routes.js";
import { app, element } from "../ui/dom.js";
import { bossGameEntry, playedGameEntry } from "../ui/gameList.js";

// The Lobby, /bingo/: the live Game first, then every Game that is Running or Ended, newest first, each linking to its
// Join page. Below them, My Games: the Games you are a Boss of, each linking to its Boss page, Create Game and the Skin
// creator. Then Played Games: the Games you have Joined, Archived included, each linking to your Card. Last, the
// Account you are signed in as, and Sign out.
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
	const skinCreator = element("a", "boss-action create-game skin-link", "Make a Skin");
	skinCreator.href = skinUrl();
	myGames.append(skinCreator);
	const playedGames = element("section", "played-games");
	const playedList = element("ul", "game-list");
	const playedNote = element("p", "boss-note");
	playedNote.setAttribute("role", "status");
	playedGames.append(element("h2", "leaderboard-title", "Played Games"), playedList, playedNote);
	const { name } = await connectFirestore();
	const account = element("p", "account");
	const signOutButton = element("button", "account-sign-out", "Sign out");
	signOutButton.type = "button";
	signOutButton.addEventListener("click", () => {
		signOutButton.disabled = true;
		signOut();
	});
	account.append(`Signed in as ${name.toUpperCase()} `, signOutButton);
	app.replaceChildren(element("h1", "title", "Bingo"), list, note, myGames, playedGames, account);

	const gamesStore = connectGames();
	// The queries' errors link to the indexes they need, so the Big Boss can create them.
	const listOrShow = (listGames, errorNote, what) => gamesStore.then(listGames).catch((error) => {
		console.error(error);
		errorNote.textContent = `${what} unavailable: ${error.message}`;
		return [];
	});
	const [live, listed, mine, played] = await Promise.all([
		connectGame(LIVE_GAME_ID).then((store) => store.loadGame()).catch(() => null),
		listOrShow((games) => games.listLobby(), note, "The list of Games is"),
		listOrShow((games) => games.listMine(), myNote, "My Games are"),
		listOrShow((games) => games.listPlayed(), playedNote, "Played Games are")
	]);
	const shown = listed.filter(({ id }) => id !== LIVE_GAME_ID);
	// The live Game has no createdAt, so the Lobby query misses it; it is the oldest, so it goes last.
	if (live && LOBBY_STATUSES.includes(live.status)) {
		shown.push({ id: LIVE_GAME_ID, game: live });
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
	playedList.replaceChildren(...played.map(({ id, game }) => playedGameEntry(id, game)));
	if (!played.length && !playedNote.textContent) {
		playedNote.textContent = "Games you join show up here.";
	}
}
