import { progressText } from "../domain/leaderboard.js";
import { mulberry32, xmur3 } from "../util/random.js";
import { element, image } from "./dom.js";

// How far each finger candle on the Leaderboard leans either way, in degrees.
const LEADERBOARD_CANDLE_LEAN = 10;

// addAction, if given, makes an extra node at the end of each Player's row.
export function renderStandings(list, standings, player, addAction) {
	list.replaceChildren(...standings.map((standing) => {
		const row = element("li", standing.initials === player ? "standing own" : "standing");
		row.append(
			element("span", "rank", String(standing.rank)),
			element("span", "initials", standing.initials.toUpperCase()),
			element("span", "progress", progressText(standing)),
			renderPoints(standing)
		);
		if (addAction) {
			row.append(addAction(standing));
		}
		return row;
	}));
}

// The Score as one finger candle per Milestone and the golden thumb for the Instant Bingo. Each candle leans its own
// way, drawn from the initials, so a row looks the same every time the Leaderboard updates.
function renderPoints(standing) {
	const points = element("span", "points");
	points.setAttribute("role", "img");
	points.setAttribute("aria-label", `${standing.score} ${standing.score === 1 ? "Point" : "Points"}`);
	const random = mulberry32(xmur3(standing.initials)());
	for (let i = 0; i < standing.milestoneCount; i++) {
		const candle = image("fingercandle.png", "point-candle");
		candle.style.setProperty("--candle-turn", `${Math.round((random() * 2 - 1) * LEADERBOARD_CANDLE_LEAN)}deg`);
		points.append(candle);
	}
	if (standing.isInstantBingo) {
		points.append(image("golden-thumb.png", "point-thumb"));
	}
	return points;
}
