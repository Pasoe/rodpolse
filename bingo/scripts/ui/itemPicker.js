import { element } from "./dom.js";

// Picks single Items from the Pools of Templates and earlier Games, to add to this Game's Pools. sources is a list of
// { title, items, instantBingoItems }. onAdd(pool, items) gets "items" or "instantBingoItems" and the picked Items.
// Returns null when the sources hold no Items.
export function createItemPicker(sources, onAdd) {
	const entries = collectItems(sources);
	if (!entries.length) {
		return null;
	}
	const picker = element("details", "item-picker");
	picker.append(element("summary", "", `Add Items from earlier Games (${entries.length})`));
	const search = element("input");
	Object.assign(search, { type: "search", placeholder: "Search the Items", autocomplete: "off", spellcheck: false });
	search.setAttribute("aria-label", "Search the Items");
	const list = element("ul", "item-picker-list");
	const rows = entries.map(({ text, from }) => {
		const checkbox = element("input");
		checkbox.type = "checkbox";
		const label = element("label");
		label.append(checkbox, ` ${text}`, element("span", "item-picker-from", fromText(from)));
		const row = element("li");
		row.append(label);
		list.append(row);
		return { row, checkbox, text, searchText: `${text} ${from.join(" ")}`.toLowerCase() };
	});
	const toItems = element("button", "boss-action", "Add to Item Pool");
	const toInstantBingo = element("button", "boss-action", "Add to Instant Bingo Pool");
	const actions = element("div", "item-picker-actions");
	actions.append(toItems, toInstantBingo);
	const note = element("p", "game-form-hint");
	note.setAttribute("role", "status");
	picker.append(search, list, actions, note);

	const picked = () => rows.filter(({ checkbox }) => checkbox.checked);
	const updateButtons = () => {
		const count = picked().length;
		[toItems, toInstantBingo].forEach((button) => {
			button.type = "button";
			button.disabled = count === 0;
		});
		note.textContent = count ? `${count} picked.` : "";
	};
	const add = (pool) => {
		const chosen = picked();
		onAdd(pool, chosen.map(({ text }) => text));
		chosen.forEach(({ checkbox }) => {
			checkbox.checked = false;
		});
		updateButtons();
		note.textContent = `Added ${chosen.length} to the ${pool === "items" ? "Item Pool" : "Instant Bingo Pool"}.`;
	};

	search.addEventListener("input", () => {
		const query = search.value.trim().toLowerCase();
		rows.forEach(({ row, searchText }) => {
			row.hidden = !searchText.includes(query);
		});
	});
	// Enter in the search box would otherwise submit the surrounding form.
	search.addEventListener("keydown", (event) => {
		if (event.key === "Enter") {
			event.preventDefault();
		}
	});
	list.addEventListener("change", updateButtons);
	toItems.addEventListener("click", () => add("items"));
	toInstantBingo.addEventListener("click", () => add("instantBingoItems"));
	updateButtons();
	return picker;
}

// Every Item of both Pools once, alphabetically, with the titles of the sources that hold it.
function collectItems(sources) {
	const byText = new Map();
	sources.forEach(({ title, items = [], instantBingoItems = [] }) => {
		[...items, ...instantBingoItems].forEach((item) => {
			const text = item.trim();
			if (!text) {
				return;
			}
			const from = byText.get(text) ?? new Set();
			from.add(title);
			byText.set(text, from);
		});
	});
	return [...byText]
		.map(([text, from]) => ({ text, from: [...from] }))
		.sort((a, b) => a.text.localeCompare(b.text, "da", { sensitivity: "base" }));
}

function fromText(from) {
	const shown = from.slice(0, 2).join(", ");
	return from.length > 2 ? `${shown} +${from.length - 2}` : shown;
}
