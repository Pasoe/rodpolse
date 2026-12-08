import { connectGame } from "../data/gameStore.js";
import { FREE_INDEX, LINES, MILESTONES, dealCard, evaluate, tickedItemsOf } from "../domain/card.js";
import { STATUS, canMove, canResetGame, poolsOf } from "../domain/game.js";
import { rankPlayers } from "../domain/leaderboard.js";
import { inRound, rosterOf } from "../domain/roster.js";
import { LIVE_GAME_ID, playUrl } from "../routes.js";
import { shuffle } from "../util/random.js";
import { app, element } from "../ui/dom.js";
import { renderStandings } from "../ui/standings.js";
import { addMigrate } from "./migrate.js";

// The Boss page's test data: the share of Players given the Instant Bingo, how far back their Points were reached, and
// the most stray Ticks they get beside their Lines.
const TEST_DATA = { instantBingoShare: 0.3, minutesBack: 30, maxStrayTicks: 4 };

// Ends, resumes and Resets the Game, shows its Game link, and lists every Player live with a button to Reset them. A
// Reset sets the Score to 0 and counts up the Player's resets, which tells their Card to clear its Ticks (see
// ui/leaderboard.js). Resetting the game starts the next Round, which clears every Card and Score the same way, and
// resumes the Game.
// Test data Ticks random Lines on every Player's Card to try out the Leaderboard and the Tick Counts. It only writes
// what the Card publishes, leaving the Ticks on the device alone, so a Card publishes over it on its next Tick, and
// resetting the game clears it.
// The live Game, until it is migrated, offers only Migrate (see pages/migrate.js).
export async function initBoss(gameId) {
	document.title = "Boss";
	const header = element("header", "header");
	const title = element("p", "title");
	header.append(title, element("h1", "player", "Boss"));
	const gameUrl = playUrl(gameId);
	const gameLink = element("p", "game-link", "Game link: ");
	const anchor = element("a", "", gameUrl);
	anchor.href = gameUrl;
	gameLink.append(anchor);
	const gameState = element("p", "game-state", "Loading…");
	const migrate = element("button", "boss-action migrate", "Migrate");
	migrate.hidden = true;
	const endOrResume = element("button", "boss-action", "End game");
	const resetGame = element("button", "boss-action", "Reset game");
	const controls = element("div", "boss-controls");
	controls.append(gameState, migrate, endOrResume, resetGame);
	const note = element("p", "boss-note");
	note.setAttribute("role", "status");
	const board = element("section", "leaderboard");
	const status = element("p", "leaderboard-status", "Loading…");
	const list = element("ol", "standings");
	list.hidden = true;
	board.append(element("h2", "leaderboard-title", "Players"), status, list);
	// Test data sits below the Players, away from the real controls, with its own note so it is seen down there.
	const addTestData = element("button", "boss-action test-data", "Add test data");
	const testNote = element("p", "boss-note");
	testNote.setAttribute("role", "status");
	app.replaceChildren(header, gameLink, controls, note, board, addTestData, testNote);
	const buttons = [migrate, endOrResume, resetGame, addTestData];
	buttons.forEach((button) => {
		button.type = "button";
		button.disabled = true;
	});

	const store = await connectGame(gameId);
	// The Game is undefined until it has loaded, and null if it has no document.
	let game;
	let players = null;

	async function commit(question, action, doneText, addWrites) {
		if (confirm(question)) {
			await write(note, action, doneText, addWrites);
		}
	}

	async function write(statusNote, action, doneText, addWrites) {
		statusNote.textContent = "Working…";
		try {
			const batch = store.batch();
			await addWrites(batch);
			await batch.commit();
			statusNote.textContent = doneText;
		} catch (error) {
			statusNote.textContent = `Could not ${action}: ${error.message}`;
		}
	}

	// Fewer Players get far, like at a real party: each Player aims for a number of Milestones and gets that many random
	// Lines Ticked on their Card, or every Square for a Full Card, plus a few stray Ticks. The Score and Ticks to Go
	// come from those Ticks, so a stray Tick can finish one more Line.
	const addTestPlayer = (batch, player) => {
		const squares = dealCard(poolsOf(game).itemPool, `${game.seed}|${player}`);
		const targetMilestones = Math.floor(Math.random() ** 1.5 * (MILESTONES.length + 1));
		const lines = targetMilestones === MILESTONES.length ? [[...squares.keys()]] : shuffle(LINES, Math.random).slice(0, targetMilestones);
		const strayTicks = shuffle([...squares.keys()], Math.random).slice(0, Math.floor(Math.random() * (TEST_DATA.maxStrayTicks + 1)));
		const ticked = new Set([FREE_INDEX, ...lines.flat(), ...strayTicks]);
		const isInstantBingo = Math.random() < TEST_DATA.instantBingoShare;
		const { score, ticksToGo, tickedItems } = evaluate({ ticked, isInstantBingo, tickedItems: tickedItemsOf(squares, ticked) });
		const reachedAt = {};
		let time = Date.now() - Math.random() * TEST_DATA.minutesBack * 60000;
		for (let points = 1; points <= score; points++) {
			reachedAt[points] = time;
			time += Math.random() * (Date.now() - time);
		}
		batch.setTestScore(player, { score, ticksToGo, instantBingo: isInstantBingo, reachedAt, ticked: tickedItems }, game.round);
	};

	const resetButton = (standing) => {
		const name = standing.initials.toUpperCase();
		const button = element("button", "reset", "Reset");
		button.type = "button";
		button.addEventListener("click", () => commit(`Reset ${name}? Their Score goes back to 0 and their Card is cleared.`,
			`reset ${name}`, `Reset ${name}.`, (batch) => batch.resetPlayer(standing.initials)));
		return button;
	};

	migrate.addEventListener("click", () => commit(
		"Migrate the Game? Its title, Pools and Free Square are copied from game.json, and every Player in roster.json gets a Seat. Scores, Resets and whether the Game has ended stay as they are.",
		"migrate the Game",
		"Migrated the Game.",
		(batch) => addMigrate(batch, gameId, game, players)
	));

	endOrResume.addEventListener("click", () => {
		const isEnding = game.status === STATUS.running;
		commit(
			isEnding
				? "End the game? The Leaderboard stops changing, but Players can still Tick their Cards."
				: "Resume the game? Cards publish their Scores again, including Ticks made while the game had ended.",
			isEnding ? "end the game" : "resume the game",
			isEnding ? "Ended the game." : "Resumed the game.",
			(batch) => batch.setStatus(isEnding ? STATUS.ended : STATUS.running)
		);
	});

	resetGame.addEventListener("click", () => commit(
		"Reset the game? Every Score goes back to 0, every Card is cleared and the game is resumed.",
		"reset the game",
		"Reset the game.",
		(batch) => batch.resetGame()
	));

	// Typing TEST, rather than clicking OK, keeps test data from replacing real Scores by accident.
	addTestData.addEventListener("click", () => {
		if (game.status !== STATUS.running) {
			testNote.textContent = "Resume the game first: an ended game takes no new Scores.";
			return;
		}
		const answer = prompt("Add test data? Every Player gets random Ticks and the Score they make in place of their real ones. Cards keep their own Ticks; reset the game to clear it.\n\nType TEST to go ahead.");
		if (answer === null) {
			return;
		}
		if (answer.trim().toUpperCase() !== "TEST") {
			testNote.textContent = "No test data added: type TEST to add it.";
			return;
		}
		write(testNote, "add test data", "Added test data.",
			(batch) => rosterOf(players).forEach((player) => addTestPlayer(batch, player)));
	});

	const render = () => {
		if (game === undefined) {
			return;
		}
		const canMigrate = !game?.isMigrated && gameId === LIVE_GAME_ID;
		title.textContent = game?.title ?? "";
		document.title = game?.title ? `Boss – ${game.title}` : "Boss";
		migrate.hidden = !canMigrate;
		// Migrate and test data need to know the Players.
		migrate.disabled = !canMigrate || players === null;
		if (!game?.isMigrated) {
			gameState.textContent = canMigrate ? "Migrate the Game before it can be played."
				: game ? "This Game isn't ready yet." : "There is no Game at this link.";
			[endOrResume, resetGame, addTestData].forEach((button) => {
				button.disabled = true;
			});
		} else {
			const isRunning = game.status === STATUS.running;
			gameState.textContent = isRunning ? "The game is running." : "The game has ended.";
			endOrResume.textContent = isRunning ? "End game" : "Resume game";
			endOrResume.disabled = !canMove(game.status, isRunning ? STATUS.ended : STATUS.running);
			resetGame.disabled = !canResetGame(game.status);
			addTestData.disabled = players === null;
		}
		if (players === null) {
			return;
		}
		renderStandings(list, rankPlayers(rosterOf(players), inRound(players, game?.round ?? 0)), undefined, resetButton);
		status.hidden = true;
		list.hidden = false;
	};

	store.watchGame((latestGame) => {
		game = latestGame;
		render();
	}, (error) => {
		gameState.textContent = `The game is unavailable: ${error.message}`;
		buttons.forEach((button) => {
			button.disabled = true;
		});
	});

	store.watchPlayers((latestPlayers) => {
		players = latestPlayers;
		render();
	}, (error) => {
		status.textContent = `The Players are unavailable: ${error.message}`;
		status.hidden = false;
		list.hidden = true;
	});
}