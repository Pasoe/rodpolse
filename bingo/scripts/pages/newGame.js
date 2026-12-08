import { connectBosses } from "../data/bosses.js";
import { connectGames } from "../data/games.js";
import { loadTemplates } from "../data/templates.js";
import { bossUrl } from "../routes.js";
import { app, element } from "../ui/dom.js";
import { createGameForm } from "../ui/gameForm.js";
import { createItemPicker } from "../ui/itemPicker.js";

// Create Game, /bingo/new/: any Account creates Games. The new Game starts as a Draft, with this Account as its first
// Boss, and opens on its Boss page, where the Pools can still be edited until it is started. Pools can be copied from a
// Template or from a Game this Account is a Boss of; the Big Boss can copy from any Game. Single Items can be picked
// from those and from the Lobby's Games too.
export async function initNewGame() {
	document.title = "Create Game";
	document.body.classList.add("boss");
	const [bosses, games] = await Promise.all([connectBosses(), connectGames()]);
	const isBigBoss = await bosses.isBigBoss();
	const logAndSkip = (error) => {
		console.error(error);
		return [];
	};
	const [templates, existing, lobby] = await Promise.all([
		loadTemplates().catch(logAndSkip),
		(isBigBoss ? games.listAll() : games.listMine()).catch(logAndSkip),
		games.listLobby().catch(logAndSkip)
	]);
	const sources = new Map([
		...templates.map((template) => [`template:${template.id}`, template]),
		...existing.map(({ id, game }) => [`game:${id}`, game])
	]);

	const header = element("header", "header");
	header.append(element("h1", "player", "Create Game"));
	const form = element("form", "game-editor");
	const copyFrom = element("select");
	copyFrom.id = "copy-from";
	copyFrom.append(element("option", "", "Copy the Pools from…"));
	const group = (label, entries) => {
		if (!entries.length) {
			return;
		}
		const optgroup = element("optgroup");
		optgroup.label = label;
		entries.forEach(([value, text]) => {
			const option = element("option", "", text);
			option.value = value;
			optgroup.append(option);
		});
		copyFrom.append(optgroup);
	};
	group("Templates", templates.map((template) => [`template:${template.id}`, template.title]));
	group("Games", existing.map(({ id, game }) => [`game:${id}`, game.title || id]));
	copyFrom.value = "";
	const copyLabel = element("label", "visually-hidden", "Copy the Pools from a Template or a Game");
	copyLabel.htmlFor = copyFrom.id;
	const gameForm = createGameForm();
	const pickable = new Map([...existing, ...lobby].map(({ id, game }) => [id, { ...game, title: game.title || id }]));
	const picker = createItemPicker([...templates, ...pickable.values()], (pool, items) => gameForm.addItems(pool, items));
	const passwordLabel = element("label", "", "Boss Password, for the Bosses who will run the Game");
	const password = element("input");
	Object.assign(password, { id: "boss-password", type: "password", autocomplete: "new-password", required: true });
	passwordLabel.htmlFor = password.id;
	gameForm.element.append(...(picker ? [picker] : []), passwordLabel, password);
	const create = element("button", "boss-action", "Create Game");
	const note = element("p", "boss-note");
	note.setAttribute("role", "status");
	form.append(copyLabel, copyFrom, gameForm.element, create, note);
	app.replaceChildren(header, form);
	gameForm.focus();

	copyFrom.addEventListener("change", () => {
		const source = sources.get(copyFrom.value);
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
