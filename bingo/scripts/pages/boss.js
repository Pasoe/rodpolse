import { connectBosses } from "../data/bosses.js";
import { connectGame } from "../data/gameStore.js";
import { FREE_INDEX, LINES, MILESTONES, dealCard, evaluate, tickedItemsOf } from "../domain/card.js";
import { STATUS, canMove, canResetGame, poolsOf } from "../domain/game.js";
import { rankPlayers } from "../domain/leaderboard.js";
import { canManage } from "../domain/permissions.js";
import { inRound, rosterOf } from "../domain/roster.js";
import { playUrl } from "../routes.js";
import { shuffle } from "../util/random.js";
import { app, element } from "../ui/dom.js";
import { showMessage } from "../ui/page.js";
import { askPassword } from "../ui/passwordForm.js";
import { renderStandings } from "../ui/standings.js";

// The Boss page's test data: the share of Players given the Instant Bingo, how far back their Points were reached, and
// the most stray Ticks they get beside their Lines.
const TEST_DATA = { instantBingoShare: 0.3, minutesBack: 30, maxStrayTicks: 4 };

// Asks for the Game's Boss Password unless this device is already a Boss of the Game or the Big Boss. Then ends,
// resumes and Resets the Game, changes its Boss Password, shows its Game link, and lists every Player live with
// buttons to Reset and Release them. A Reset sets the Score to 0 and counts up the Player's resets, which tells their
// Card to clear its Ticks (see ui/leaderboard.js); a Release also unclaims the Card for another device. Resetting the
// game starts the next Round, which clears every Card and Score the same way, and resumes the Game.
// Test data Ticks random Lines on every Player's Card to try out the Leaderboard and the Tick Counts. It only writes
// what the Card publishes, leaving the Ticks on the device alone, so a Card publishes over it on its next Tick, and
// resetting the game clears it.
export async function initBoss(gameId) {
	document.title = "Boss";
	const [store, bosses] = await Promise.all([connectGame(gameId), connectBosses()]);
	if (!(await store.loadGame())) {
		showMessage("There is no Game at this link.");
		return;
	}
	if (!canManage(await bosses.roleIn(gameId))) {
		await askPassword("Boss Password", (password) => bosses.unlockGame(gameId, password),
			"If this Game has no Boss Password yet, ask the Big Boss to set one.");
	}

	const header = element("header", "header");
	const title = element("p", "title");
	header.append(title, element("h1", "player", "Boss"));
	const gameUrl = playUrl(gameId);
	const gameLink = element("p", "game-link", "Game link: ");
	const anchor = element("a", "", gameUrl);
	anchor.href = gameUrl;
	gameLink.append(anchor);
	const gameState = element("p", "game-state", "Loading…");
	const endOrResume = element("button", "boss-action", "End game");
	const resetGame = element("button", "boss-action", "Reset game");
	const changePassword = element("button", "boss-action change-password", "Change Boss Password");
	const controls = element("div", "boss-controls");
	controls.append(gameState, endOrResume, resetGame, changePassword);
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
	const buttons = [endOrResume, resetGame, addTestData];
	buttons.forEach((button) => {
		button.type = "button";
		button.disabled = true;
	});
	changePassword.type = "button";

	// The Game is undefined until it has loaded, and null if it has no document.
	let game;
	let players = null;

	async function commit(question, action, doneText, addWrites) {
		if (confirm(question)) {
			await write(note, action, doneText, addWrites);
		}
	}

	// Each of addWrites fills its own batch. The rules' access-call limit allows only a few Boss writes per batch.
	async function write(statusNote, action, doneText, ...addWrites) {
		statusNote.textContent = "Working…";
		try {
			await Promise.all(addWrites.map(async (addWrite) => {
				const batch = store.batch();
				await addWrite(batch);
				await batch.commit();
			}));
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

	// Reset and Release for each Player. Release also unclaims the Card, so it can be opened on another device.
	const playerActions = (standing) => {
		const name = standing.initials.toUpperCase();
		const reset = element("button", "reset", "Reset");
		reset.addEventListener("click", () => commit(`Reset ${name}? Their Score goes back to 0 and their Card is cleared.`,
			`reset ${name}`, `Reset ${name}.`, (batch) => batch.resetPlayer(standing.initials)));
		const release = element("button", "reset", "Release");
		release.addEventListener("click", () => commit(
			`Release ${name}? Their Score goes back to 0, their Card is cleared, and the next device to open it gets it.`,
			`release ${name}`, `Released ${name}.`, (batch) => batch.releasePlayer(standing.initials)));
		const actions = element("span", "player-actions");
		actions.append(reset, release);
		actions.querySelectorAll("button").forEach((button) => {
			button.type = "button";
		});
		return actions;
	};

	// Devices that unlocked with the old Boss Password stay unlocked.
	changePassword.addEventListener("click", async () => {
		const password = prompt("New Boss Password for this Game. Boss pages already unlocked stay unlocked.");
		if (!password?.trim()) {
			return;
		}
		note.textContent = "Working…";
		try {
			await bosses.setBossPassword(gameId, password);
			note.textContent = "Changed the Boss Password.";
		} catch (error) {
			note.textContent = `Could not change the Boss Password: ${error.message}`;
		}
	});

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
			...rosterOf(players).map((player) => (batch) => addTestPlayer(batch, player)));
	});

	const render = () => {
		if (game === undefined) {
			return;
		}
		title.textContent = game?.title ?? "";
		document.title = game?.title ? `Boss – ${game.title}` : "Boss";
		if (!game?.isMigrated) {
			gameState.textContent = game ? "This Game isn't ready yet." : "There is no Game at this link.";
			[endOrResume, resetGame, addTestData].forEach((button) => {
				button.disabled = true;
			});
		} else {
			const isRunning = game.status === STATUS.running;
			gameState.textContent = isRunning ? "The game is running." : "The game has ended.";
			endOrResume.textContent = isRunning ? "End game" : "Resume game";
			endOrResume.disabled = !canMove(game.status, isRunning ? STATUS.ended : STATUS.running);
			resetGame.disabled = !canResetGame(game.status);
			// Test data needs to know the Players.
			addTestData.disabled = players === null;
		}
		if (players === null) {
			return;
		}
		renderStandings(list, rankPlayers(rosterOf(players), inRound(players, game?.round ?? 0)), undefined, playerActions);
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