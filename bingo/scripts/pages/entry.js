import { baseUrl } from "../baseUrl.js";
import { loadJson } from "../data/files.js";
import { findPlayer, normalizeInitials } from "../domain/roster.js";
import { app, element } from "../ui/dom.js";
import { mountGarland } from "../ui/garland.js";
import { showLeaderboard } from "../ui/leaderboard.js";
import { createSausageSky } from "../ui/sausageSky.js";

export function initEntry() {
	const form = document.querySelector(".entry-form");
	const error = form.querySelector(".error");
	mountGarland(document.querySelector(".frame"), createSausageSky());

	const leaderboard = element("section", "leaderboard");
	leaderboard.append(element("h2", "leaderboard-title", "Leaderboard"));
	app.append(leaderboard);
	Promise.all([loadJson("game.json"), loadJson("roster.json")])
		.then(([game, roster]) => showLeaderboard(leaderboard, game.salt, roster))
		.catch(() => leaderboard.remove());

	form.addEventListener("submit", async (event) => {
		event.preventDefault();
		const initials = normalizeInitials(form.elements.initials.value);
		if (!initials) {
			return;
		}
		try {
			const player = findPlayer(await loadJson("roster.json"), initials);
			if (player) {
				location.href = new URL(`${encodeURIComponent(player)}/`, baseUrl).href;
			} else {
				error.textContent = `There is no Player with the initials "${initials.toUpperCase()}".`;
			}
		} catch (loadError) {
			error.textContent = loadError.message;
		}
	});
}
