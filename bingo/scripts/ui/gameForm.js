import { SQUARE_COUNT } from "../domain/card.js";
import { element } from "./dom.js";

// The fields of a Game a Boss sets up: title, Free Square and the Pools as one Item per line. Create Game and the Boss
// page share it. lockPools() greys out the Pools and Free Square once the Game has left Draft. onChange runs on every
// edit, so a page can tell an edited form from an untouched one.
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

		// { title, freeSquare, items, instantBingoItems }, with blank and repeated Items dropped.
		read() {
			return {
				title: title.value.trim(),
				freeSquare: freeSquare.value.trim(),
				items: linesOf(items.value),
				instantBingoItems: linesOf(instantBingoItems.value)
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
			countItems();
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
