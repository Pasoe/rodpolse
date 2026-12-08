import { STATUS } from "../domain/game.js";
import { countTicks, progressText, rankPlayers } from "../domain/leaderboard.js";
import { inRound, rosterOf } from "../domain/roster.js";
import { element } from "./dom.js";
import { renderStandings } from "./standings.js";

// Ranks the Players live by their Scores in the Game's current Round (see data/gameStore.js for what is stored). Each
// device keeps its own Ticks; the published Items are only counted.
// While the Game has Ended or is Archived the Leaderboard is final: Cards can still be Ticked, but nothing is published.
// store comes from connectGame(). On a Card page, own holds the Player, a callback for their standing, one for the
// Tick Counts, syncCard, which gets the Game's Round and the Player's resets and returns the Card's new evaluate()
// result if it had to clear the Card, and onReleased, called when the Player no longer belongs to this device.
// Returns a function that publishes the Player's latest evaluate() result.
export function showLeaderboard(container, store, own) {
	const player = own?.player;
	const title = container.querySelector(".leaderboard-title").firstChild;
	const endedNote = element("p", "ended-note");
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

	// Nothing is shown or published until both the Game and the Players have loaded.
	let game = null;
	let players = null;
	const update = () => {
		if (game === null || players === null) {
			return;
		}
		const roster = rosterOf(players);
		const current = inRound(players, game.round);
		const standings = rankPlayers(roster, current);
		const shown = standings.filter((standing) => standing.score > 0 || progressText(standing));
		const isEnded = game.status === STATUS.ended || game.status === STATUS.archived;
		renderStandings(list, shown, player);
		title.textContent = isEnded ? "Final Leaderboard" : "Leaderboard";
		endedNote.textContent = game.status === STATUS.archived
			? "The game is archived, so the Leaderboard no longer changes."
			: "The game has ended, so the Leaderboard no longer changes.";
		endedNote.hidden = !isEnded;
		status.textContent = "NO BINGO FOR ANYONE!";
		status.hidden = shown.length > 0;
		list.hidden = shown.length === 0;
		if (own) {
			const data = players.get(player);
			// Released by the Boss, so the Card belongs to no device, or another has claimed it: stop publishing.
			if (data?.uid !== store.uid) {
				publish = null;
				latest = null;
				own.onReleased();
				return;
			}
			own.onStanding(standings.find((standing) => standing.initials === player));
			own.onTickCounts(countTicks(roster, current));
			const cleared = own.syncCard({ round: game.round, resets: data?.resets ?? 0 });
			if (cleared) {
				latest = cleared;
			}
			// Publishing starts over from the stored Player after a Reset or a new Round, and when the Game resumes, so
			// an old Score isn't published again and Ticks made while the Game had ended are published on resume.
			const isRunning = game.status === STATUS.running;
			if (cleared || !isRunning) {
				publish = null;
			}
			if (!publish && isRunning) {
				publish = store.createScorePublisher(player, data, game.round, fail);
				if (latest) {
					publish(latest);
				}
			}
		}
	};
	store.watchGame((latestGame) => {
		if (!latestGame) {
			fail();
			return;
		}
		game = latestGame;
		update();
	}, fail);
	store.watchPlayers((latestPlayers) => {
		players = latestPlayers;
		update();
	}, fail);

	return (result) => {
		latest = result;
		publish?.(result);
	};
}