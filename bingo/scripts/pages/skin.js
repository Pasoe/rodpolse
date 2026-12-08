import { connectBosses } from "../data/bosses.js";
import { connectFirestore } from "../data/firebase.js";
import { connectSkins } from "../data/skins.js";
import { loadTemplates } from "../data/templates.js";
import { FREE_INDEX, LINES, SQUARE_COUNT, dealCard, evaluate, tickedItemsOf } from "../domain/card.js";
import { COLOR_VARIABLES, DEFAULT_SKIN, FONTS, MAX_SKIN_NAME_LENGTH } from "../domain/skin.js";
import { mulberry32, xmur3 } from "../util/random.js";
import { buildCardView, fitText, renderState, renderTickCounts } from "../ui/cardView.js";
import { app, element, observeSize } from "../ui/dom.js";
import { mountGarland } from "../ui/garland.js";
import { createSausageSky } from "../ui/sausageSky.js";
import { applySkin } from "../ui/skin.js";

// A sample Card's Squares to try a Skin on, when there are no Templates to deal from.
const SAMPLE_ITEMS = Array.from({ length: SQUARE_COUNT - 1 }, (_, index) => `Sample Item ${index + 1}`);
// The sample Card starts with a Line, a few stray Ticks and some Tick Counts, so every colour shows somewhere.
const SAMPLE_TICKS = [...LINES[0], 7, 13, 21];

// The Skin creator, /bingo/skin/: any Account makes a Skin, starting from the default or a Skin in the pool, with a
// colour picker per colour variable, the two fonts and the garland, and saves it to the pool under a name. Every change
// shows at once on the whole page, with a sample Card. The owner of a Skin can save over and delete it; the Big Boss can
// delete any.
export async function initSkin() {
	document.title = "Skin creator";
	const [{ name: account }, skins, isBigBoss, templates] = await Promise.all([
		connectFirestore(),
		connectSkins(),
		connectBosses().then((bosses) => bosses.isBigBoss()).catch(() => false),
		loadTemplates().catch(() => [])
	]);

	const preview = buildPreview(account, templates[0]?.items);

	const form = element("form", "game-editor skin-editor");
	const fields = element("div", "game-form");
	const startFrom = field(fields, "Start from", element("select"));
	const nameInput = field(fields, "Name", element("input"));
	Object.assign(nameInput, { maxLength: MAX_SKIN_NAME_LENGTH, required: true, autocomplete: "off" });
	const colorInputs = new Map(COLOR_VARIABLES.map(({ name, label }) => {
		const input = field(fields, label, element("input"));
		input.type = "color";
		return [name, input];
	}));
	const fontOptions = () => Object.entries(FONTS).map(([id, font]) => {
		const option = new Option(font.label, id);
		option.style.fontFamily = font.stack;
		return option;
	});
	const headingFont = field(fields, "Heading font", element("select"));
	headingFont.append(...fontOptions());
	const bodyFont = field(fields, "Body font", element("select"));
	bodyFont.append(...fontOptions());
	const garlandLabel = element("label", "skin-garland");
	const garland = element("input");
	garland.type = "checkbox";
	garlandLabel.append(garland, " Garland round the Card");
	fields.append(garlandLabel);

	const saveNew = element("button", "boss-action", "Save as a new Skin");
	const saveOver = element("button", "boss-action", "Save over");
	const remove = element("button", "boss-action test-data", "Delete");
	[saveOver, remove].forEach((button) => {
		button.type = "button";
	});
	const note = element("p", "boss-note");
	note.setAttribute("role", "status");
	form.append(element("h2", "leaderboard-title", "Skin"), fields, saveNew, saveOver, remove, note);
	app.replaceChildren(preview, form);

	let pool = [];
	// The pool's Skin the form started from, or null for the default.
	let source = null;

	const read = () => ({
		name: nameInput.value.trim(),
		colors: Object.fromEntries([...colorInputs].map(([name, input]) => [name, input.value.toLowerCase()])),
		headingFont: headingFont.value,
		bodyFont: bodyFont.value,
		garland: garland.checked
	});
	const fill = (skin) => {
		nameInput.value = skin === DEFAULT_SKIN ? "" : skin.name;
		colorInputs.forEach((input, name) => {
			input.value = skin.colors[name];
		});
		headingFont.value = skin.headingFont;
		bodyFont.value = skin.bodyFont;
		garland.checked = skin.garland;
	};
	let isGarlandShown = true;
	const show = () => {
		const skin = read();
		applySkin(skin);
		// The frame's padding comes and goes with the garland without resizing the Card, so redraw it by hand.
		if (skin.garland !== isGarlandShown) {
			isGarlandShown = skin.garland;
			window.dispatchEvent(new Event("resize"));
		}
		const isOwn = source?.createdBy === skins.uid;
		saveOver.hidden = !isOwn;
		saveOver.textContent = `Save over ${source?.name ?? ""}`;
		remove.hidden = !(source && (isOwn || isBigBoss));
	};
	const renderPool = () => {
		startFrom.replaceChildren(new Option("Default", ""), ...pool.map((skin) =>
			new Option(skin.createdBy === skins.uid ? `${skin.name} (yours)` : skin.name, skin.id)));
		startFrom.value = source?.id ?? "";
	};
	const loadPool = async () => {
		pool = await skins.list();
		source = pool.find((skin) => skin.id === source?.id) ?? null;
		renderPool();
		show();
	};

	startFrom.addEventListener("change", () => {
		source = pool.find((skin) => skin.id === startFrom.value) ?? null;
		fill(source ?? DEFAULT_SKIN);
		note.textContent = "";
		show();
	});
	fields.addEventListener("input", (event) => {
		if (event.target !== startFrom) {
			show();
		}
	});

	const run = async (action, doneText) => {
		[saveNew, saveOver, remove].forEach((button) => {
			button.disabled = true;
		});
		note.textContent = "Working…";
		try {
			await action();
			await loadPool();
			note.textContent = doneText;
		} catch (error) {
			note.textContent = `Could not save: ${error.message}`;
		} finally {
			[saveNew, saveOver, remove].forEach((button) => {
				button.disabled = false;
			});
		}
	};
	form.addEventListener("submit", (event) => {
		event.preventDefault();
		const skin = read();
		run(async () => {
			source = { id: await skins.save(skin) };
		}, `Saved ${skin.name}. Pick it in a Game's Skin on its Boss page.`);
	});
	saveOver.addEventListener("click", () => {
		if (!form.reportValidity()) {
			return;
		}
		const skin = read();
		run(() => skins.edit(source.id, skin), `Saved over ${skin.name}. Games that picked it before keep their copy.`);
	});
	remove.addEventListener("click", () => {
		const { id, name } = source;
		if (!confirm(`Delete the Skin ${name}? Games that picked it keep their copy.`)) {
			return;
		}
		run(async () => {
			await skins.delete(id);
			source = null;
			fill(DEFAULT_SKIN);
		}, `Deleted ${name}.`);
	});

	fill(DEFAULT_SKIN);
	show();
	await loadPool().catch((error) => {
		note.textContent = `The Skins are unavailable: ${error.message}`;
	});
}

// A sample Card with the existing card view, under the page's title, Tickable on the page only, and the garland while
// the Skin has one (CSS hides it otherwise).
function buildPreview(account, items) {
	const pool = items?.length >= SQUARE_COUNT - 1 ? items : SAMPLE_ITEMS;
	const seed = `skin-preview|${account}`;
	const squares = dealCard(pool, seed);
	const view = buildCardView(account, "Skin creator", squares, "Free Square", "Someone says “sausage”",
		mulberry32(xmur3(seed)()));
	const preview = element("section", "skin-preview");
	preview.append(view.header, view.frame, view.instantBingo);
	const ticked = new Set([FREE_INDEX, ...SAMPLE_TICKS]);
	let isInstantBingo = false;
	const render = () => renderState(view, ticked, evaluate({ ticked, isInstantBingo, tickedItems: tickedItemsOf(squares, ticked) }));
	view.card.addEventListener("click", (event) => {
		const index = view.squares.indexOf(event.target.closest("button.square"));
		if (index >= 0) {
			ticked[ticked.has(index) ? "delete" : "add"](index);
			render();
		}
	});
	view.instantBingo.addEventListener("click", () => {
		isInstantBingo = !isInstantBingo;
		render();
	});
	render();
	renderTickCounts(view, squares, new Map(squares.filter((item, index) => index % 3 === 1).map((item, index) => [item, index % 4 + 1])));
	// Mounted once the preview is on the page, so the garland can measure the frame.
	requestAnimationFrame(() => {
		mountGarland(view.frame, createSausageSky());
		observeSize(view.card, () => view.squares.forEach(fitText));
	});
	return preview;
}

function field(container, labelText, input) {
	const id = `skin-field-${container.childElementCount}`;
	const label = element("label", "", labelText);
	label.htmlFor = id;
	input.id = id;
	container.append(label, input);
	return input;
}
