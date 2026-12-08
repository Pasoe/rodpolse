import { loadJson } from "./files.js";

// Templates: ready-made Pools to start a Game from, kept in templates.json as
// [{ id, title, freeSquare, items, instantBingoItems }].
export function loadTemplates() {
	return loadJson("templates.json");
}
