import { connectBosses } from "../data/bosses.js";
import { connectGames } from "../data/games.js";
import { connectSkins } from "../data/skins.js";
import { loadTemplates } from "../data/templates.js";
import { LOBBY_STATUSES } from "../domain/game.js";
import { bossUrl } from "../routes.js";
import { app, element } from "../ui/dom.js";
import { createGameForm } from "../ui/gameForm.js";
import { createItemPicker } from "../ui/itemPicker.js";

// Create Game, /bingo/new/: any Account creates Games. The new Game starts as a Draft, with this Account as its first
// Boss, and opens on its Boss page, where the Pools can still be edited until it is started. Items can be picked from
// the Templates, and the Running or Ended Games this Account is a Boss of (any Game for the Big Boss) or in the Lobby.
// The Skin is picked from the Skins pool; Create Game itself keeps the default Skin.
export async function initNewGame() {
	document.title = "Create Game";
	document.body.classList.add("boss");
	const [bosses, games] = await Promise.all([connectBosses(), connectGames()]);
	const isBigBoss = await bosses.isBigBoss();
	const logAndSkip = (error) => {
		console.error(error);
		return [];
	};
	const [templates, existing, lobby, skins] = await Promise.all([
		loadTemplates().catch(logAndSkip),
		(isBigBoss ? games.listAll() : games.listMine()).catch(logAndSkip),
		games.listLobby().catch(logAndSkip),
		connectSkins().then((pool) => pool.list()).catch(logAndSkip)
	]);

	const header = element("header", "header");
	header.append(element("h1", "player", "Create Game"));
	const form = element("form", "game-editor");
	const gameForm = createGameForm();
	gameForm.setSkins(skins);
	const pickable = new Map(
		[...existing, ...lobby]
			.filter(({ game }) => LOBBY_STATUSES.includes(game.status))
			.map(({ id, game }) => [id, { ...game, title: game.title || id }])
	);
	const picker = createItemPicker([...templates, ...pickable.values()], (pool, items) => gameForm.addItems(pool, items));
	const passwordLabel = element("label", "", "Boss Password, for the Bosses Boss page for Bossing Bingo");
	const password = element("input");
	Object.assign(password, { id: "boss-password", type: "password", autocomplete: "new-password", required: true });
	passwordLabel.htmlFor = password.id;
	gameForm.element.append(...(picker ? [picker] : []), passwordLabel, password);
	const create = element("button", "boss-action", "Create Game");
	const note = element("p", "boss-note");
	note.setAttribute("role", "status");
	form.append(gameForm.element, create, note);
	app.replaceChildren(header, form);
	gameForm.focus();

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
