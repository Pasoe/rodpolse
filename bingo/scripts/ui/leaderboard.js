import { STATUS } from "../domain/game.js";
import { countTicks, progressText, rankPlayers } from "../domain/leaderboard.js";
import { inRound, rosterOf } from "../domain/roster.js";
import { element } from "./dom.js";
import { renderStandings } from "./standings.js";

// Ranks the Players live by their Scores in the Game's current Round (see data/gameStore.js for what is stored). The
// Ticks live on each Player's card; the published Items are only counted.
// While the Game has Ended or is Archived the Leaderboard is final: Cards can't be Ticked and nothing is published.
// store comes from connectGame(). On a Card page, own holds the Player, a callback for their standing, one for the
// Tick Counts, and onPlayer, which gets the stored Player and Game, shows its Ticks and returns the Card's evaluate()
// result.
export function showLeaderboard(container, store, own) {
	const player = own?.player;
	const title = container.querySelector(".leaderboard-title").firstChild;
	const endedNote = element("p", "ended-note");
	endedNote.hidden = true;
	const status = element("p", "leaderboard-status", "Loading…");
	const list = element("ol", "standings");
	list.hidden = true;
	container.append(endedNote, status, list);

	let publish = null;
	let publishedRound = null;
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
			own.onStanding(standings.find((standing) => standing.initials === player));
			own.onTickCounts(countTicks(roster, current));
			const latest = own.onPlayer(data, game);
			// Every device of the Account publishes the Score its Ticks give, which is the same on each, so a write
			// only happens when the Score changed. Publishing starts over in a new Round and stops while not running.
			if (game.status !== STATUS.running) {
				publish = null;
			} else if (!publish || publishedRound !== game.round) {
				publish = store.createScorePublisher(player, game.round, fail);
				publishedRound = game.round;
			}
			publish?.(latest, data);
		}
	};
	// The Players are followed live only while Running. Otherwise nothing changes them but a Boss, so they're read once
	// each time the Status changes, which saves a read for every Player on every change.
	let stopPlayers = null;
	let followedStatus = null;
	const setPlayers = (latestPlayers) => {
		players = latestPlayers;
		update();
	};
	const followPlayers = (gameStatus) => {
		if (gameStatus === followedStatus) {
			return;
		}
		followedStatus = gameStatus;
		if (gameStatus === STATUS.running) {
			stopPlayers ??= store.watchPlayers(setPlayers, fail);
			return;
		}
		stopPlayers?.();
		stopPlayers = null;
		store.loadPlayers().then(setPlayers, fail);
	};
	store.watchGame((latestGame) => {
		if (!latestGame) {
			fail();
			return;
		}
		game = latestGame;
		update();
		followPlayers(game.status);
	}, fail);
}