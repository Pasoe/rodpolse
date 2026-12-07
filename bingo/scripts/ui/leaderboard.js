import { connectGame } from "../data/gameStore.js";
import { countTicks, progressText, rankPlayers } from "../domain/leaderboard.js";
import { element } from "./dom.js";
import { renderStandings } from "./standings.js";

// Ranks every Player live (see data/gameStore.js for what is stored). Each device keeps its own Ticks; the published
// Items are only counted.
// While the game has ended the Leaderboard is final: Cards can still be Ticked, but nothing is published.
// On a Card page, own holds the Player, a callback for their standing, one for the Tick Counts, and onResets, which
// gets their resets count and returns the Card's new evaluate() result if it had to clear the Card.
// Returns a function that publishes the Player's latest evaluate() result.
export function showLeaderboard(container, gameId, roster, own) {
	const player = own?.player;
	const title = container.querySelector(".leaderboard-title").firstChild;
	const endedNote = element("p", "ended-note", "The game has ended, so the Leaderboard no longer changes.");
	endedNote.hidden = true;
	const status = element("p", "leaderboard-status", "Loading…");
	const list = element("ol", "standings");
	list.hidden = true;
	container.append(endedNote, status, list);

	let latest = null;
	let publish = null;
	const fail = () => {
		status.textContent = "The Leaderboard is unavailable.";
		status.hidden = false;
		list.hidden = true;
	};

	connectGame(gameId).then((store) => {
		// Nothing is shown or published until both the game and the Players have loaded.
		let isEnded = null;
		let players = null;
		const update = () => {
			if (isEnded === null || players === null) {
				return;
			}
			const standings = rankPlayers(roster, players);
			const shown = standings.filter((standing) => standing.score > 0 || progressText(standing));
			renderStandings(list, shown, player);
			title.textContent = isEnded ? "Final Leaderboard" : "Leaderboard";
			endedNote.hidden = !isEnded;
			status.textContent = "NO BINGO FOR ANYONE!";
			status.hidden = shown.length > 0;
			list.hidden = shown.length === 0;
			if (own) {
				const data = players.get(player);
				own.onStanding(standings.find((standing) => standing.initials === player));
				own.onTickCounts(countTicks(roster, players));
				const cleared = own.onResets(data?.resets ?? 0);
				if (cleared) {
					latest = cleared;
				}
				// Publishing starts over from the document after a Reset or when the game resumes, so an old Score isn't
				// published again and Ticks made while the game had ended are published on resume.
				if (cleared || isEnded) {
					publish = null;
				}
				if (!publish && !isEnded) {
					publish = store.createScorePublisher(player, data, fail);
					publish(latest);
				}
			}
		};
		store.watchGame((game) => {
			isEnded = game.isEnded;
			update();
		}, fail);
		store.watchPlayers((latestPlayers) => {
			players = latestPlayers;
			update();
		}, fail);
	}).catch(fail);

	return (result) => {
		latest = result;
		publish?.(result);
	};
}
