import { SQUARE_COUNT } from "../domain/card.js";
import { copySkin, validSkin } from "../domain/skin.js";
import { skinUrl } from "../routes.js";
import { element } from "./dom.js";

// The fields of a Game a Boss sets up: title, Free Square, the Pools as one Item per line, and the Skin. Create Game and
// the Boss page share it. lockPools() greys out the Pools and Free Square once the Game has left Draft; the Skin can
// change in any Status. onChange runs on every edit, so a page can tell an edited form from an untouched one.
export function createGameForm(onChange = () => {}) {
	const fieldset = element("div", "game-form");
	const title = field(fieldset, "Title", element("input"));
	title.required = true;
	const freeSquare = field(fieldset, "Free Square", element("input"));
	const items = field(fieldset, "Item Pool, one Item per line", element("textarea"));
	items.rows = 10;
	const itemCount = element("p", "game-form-hint");
	fieldset.append(itemCount);
	const instantBingoItems = field(fieldset, "Instant Bingo Pool, one Item per line", element("textarea"));
	instantBingoItems.rows = 4;
	const instantBingoCount = element("p", "game-form-hint");
	fieldset.append(instantBingoCount);
	const poolFields = [freeSquare, items, instantBingoItems];
	// The Skin: Default, the Game's own copy while it has one, then the pool from setSkins(). Picking one copies its
	// values, so later edits to the pool's Skin don't change the Game.
	const skinSelect = field(fieldset, "Skin", element("select"));
	const skinLink = element("a", "game-form-hint", "Make a Skin");
	Object.assign(skinLink, { href: skinUrl(), target: "_blank", rel: "noopener" });
	fieldset.append(skinLink);
	// skin is the picked Skin's values, or null for Default; selected is its option.
	let skin = null;
	let selected = "default";
	let ownSkin = null;
	let pool = [];
	const renderSkins = () => {
		const options = [new Option("Default", "default")];
		if (ownSkin) {
			options.push(new Option(`${ownSkin.name} (this Game's)`, "own"));
		}
		options.push(...pool.map((poolSkin) => new Option(poolSkin.name, `pool:${poolSkin.id}`)));
		skinSelect.replaceChildren(...options);
		skinSelect.value = selected;
	};
	skinSelect.addEventListener("change", () => {
		selected = skinSelect.value;
		const picked = pool.find((poolSkin) => `pool:${poolSkin.id}` === selected);
		skin = picked ? copySkin(picked) : selected === "own" ? ownSkin : null;
	});
	renderSkins();

	const countItems = () => {
		const itemTotal = linesOf(items.value).length;
		itemCount.textContent = `${itemTotal} different Items; a Card needs at least ${SQUARE_COUNT - 1}.`;
		const instantTotal = linesOf(instantBingoItems.value).length;
		instantBingoCount.textContent = `${instantTotal} different Items; at least 1 is needed.`;
	};
	fieldset.addEventListener("input", () => {
		countItems();
		onChange();
	});
	countItems();

	return {
		element: fieldset,

		// { title, freeSquare, items, instantBingoItems, skin }, with blank and repeated Items dropped, and skin a copy of the
		// picked Skin's values or null for Default.
		read() {
			return {
				title: title.value.trim(),
				freeSquare: freeSquare.value.trim(),
				items: linesOf(items.value),
				instantBingoItems: linesOf(instantBingoItems.value),
				skin: skin && copySkin(skin)
			};
		},

		// Fills in any of the fields above from a Game.
		fill(game) {
			if ("title" in game) {
				title.value = game.title;
			}
			if ("freeSquare" in game) {
				freeSquare.value = game.freeSquare;
			}
			if ("items" in game) {
				items.value = game.items.join("\n");
			}
			if ("instantBingoItems" in game) {
				instantBingoItems.value = game.instantBingoItems.join("\n");
			}
			if ("skin" in game) {
				ownSkin = validSkin(game.skin) ? copySkin(game.skin) : null;
				skin = ownSkin;
				selected = ownSkin ? "own" : "default";
				renderSkins();
			}
			countItems();
		},

		// The Skins pool to pick from, as from data/skins.js.
		setSkins(skins) {
			pool = skins;
			renderSkins();
		},

		// Appends Items to a Pool, "items" or "instantBingoItems", skipping those already in it.
		addItems(pool, added) {
			const input = pool === "items" ? items : instantBingoItems;
			input.value = linesOf([input.value, ...added].join("\n")).join("\n");
			countItems();
			onChange();
		},

		lockPools(isLocked) {
			poolFields.forEach((input) => {
				input.disabled = isLocked;
			});
		},

		focus: () => title.focus()
	};
}

function field(container, labelText, input) {
	const id = `game-form-${container.childElementCount}`;
	const label = element("label", "", labelText);
	label.htmlFor = id;
	input.id = id;
	input.spellcheck = false;
	if (input.tagName === "INPUT") {
		input.autocomplete = "off";
	}
	container.append(label, input);
	return input;
}

function linesOf(text) {
	return [...new Set(text.split("\n").map((line) => line.trim()).filter(Boolean))];
}
