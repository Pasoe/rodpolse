import { connectBosses } from "../data/bosses.js";
import { connectGame } from "../data/gameStore.js";
import { connectSkins } from "../data/skins.js";
import { FREE_INDEX, LINES, MILESTONES, dealCard, evaluate, tickedItemsOf } from "../domain/card.js";
import { STATUS, canEditPools, canMove, canResetGame, poolsOf } from "../domain/game.js";
import { rankPlayers } from "../domain/leaderboard.js";
import { canManage } from "../domain/permissions.js";
import { inRound, rosterOf } from "../domain/roster.js";
import { shuffle } from "../util/random.js";
import { copyGameLinkButton } from "../ui/copyLink.js";
import { app, element } from "../ui/dom.js";
import { createGameForm } from "../ui/gameForm.js";
import { showMessage } from "../ui/page.js";
import { askPassword } from "../ui/passwordForm.js";
import { applySkin } from "../ui/skin.js";
import { renderStandings } from "../ui/standings.js";

// The Boss page's test data: the share of Players given the Instant Bingo, how far back their Points were reached, and
// the most stray Ticks they get beside their Lines.
const TEST_DATA = { instantBingoShare: 0.3, minutesBack: 30, maxStrayTicks: 4 };

const STATE_TEXT = {
	[STATUS.draft]: "The game is a Draft: set it up below, then start it.",
	[STATUS.running]: "The game is running.",
	[STATUS.ended]: "The game has ended.",
	[STATUS.archived]: "The game is archived."
};
// The button that moves the Game on from each Status; Archive has its own.
const STATUS_ACTION = { [STATUS.draft]: "Start game", [STATUS.running]: "End game", [STATUS.ended]: "Resume game" };

// Asks for the Game's Boss Password unless this Account is already a Boss of the Game or the Big Boss. Then ends,
// resumes and Resets the Game, changes its Boss Password, copies its Game link, and lists every Player live with
// buttons to Reset them. A Reset sets the Score to 0, deletes the Player's card and counts up their resets, which
// clears the Ticks on every open Card (see pages/card.js). Resetting the
// game starts the next Round, which clears every Card and Score the same way, and resumes the Game.
// Test data Ticks random Lines on every Player's Card to try out the Leaderboard and the Tick Counts. It only writes
// what the Card publishes, leaving the Player's card alone, so a Card publishes over it on its next Tick, and
// resetting the game clears it.
export async function initBoss(gameId) {
	document.title = "Boss";
	const [store, bosses] = await Promise.all([connectGame(gameId), connectBosses()]);
	const loaded = await store.loadGame();
	if (!loaded) {
		showMessage("There is no Game at this link.");
		return;
	}
	applySkin(loaded.skin);
	const role = await bosses.roleIn(gameId);
	if (!canManage(role)) {
		await askPassword("Boss Password", (password) => bosses.unlockGame(gameId, password),
			"If this Game has no Boss Password yet, ask the Big Boss to set one.");
	}

	const header = element("header", "header");
	const title = element("p", "title");
	header.append(title, element("h1", "player", "Boss"));
	const gameLink = element("p", "game-link");
	gameLink.append(copyGameLinkButton(gameId, "boss-action"));
	const gameState = element("p", "game-state", "Loading…");
	const endOrResume = element("button", "boss-action", "End game");
	const archive = element("button", "boss-action", "Archive game");
	const changePassword = element("button", "boss-action change-password", "Change Boss Password");
	const controls = element("div", "boss-controls");
	controls.append(gameState, endOrResume, archive, changePassword);
	const note = element("p", "boss-note");
	note.setAttribute("role", "status");
	// The Game's setup. The form is filled from the Game until the Boss edits it, so a change from another Boss doesn't
	// overwrite their typing.
	let isEdited = false;
	const gameForm = createGameForm(() => {
		isEdited = true;
	});
	const save = element("button", "boss-action", "Save");
	const editNote = element("p", "boss-note");
	editNote.setAttribute("role", "status");
	const editor = element("form", "game-editor");
	editor.append(element("h2", "leaderboard-title", "Setup"), gameForm.element, save, editNote);
	connectSkins().then((pool) => pool.list()).then(gameForm.setSkins, (error) => console.error("Couldn't load the Skins", error));
	const board = element("section", "leaderboard");
	const status = element("p", "leaderboard-status", "Loading…");
	const list = element("ol", "standings");
	list.hidden = true;
	board.append(element("h2", "leaderboard-title", "Players"), status, list);
	// Test data and Reset game sit below the Players, away from the everyday controls, with their own note so it is seen
	// down there.
	const addTestData = element("button", "boss-action test-data", "Add test data");
	const resetGame = element("button", "boss-action test-data", "Reset game");
	const tools = element("div", "boss-controls boss-tools");
	tools.append(addTestData, resetGame);
	const testNote = element("p", "boss-note");
	testNote.setAttribute("role", "status");
	// The devices that are Bosses of the Game, each with a button to remove it.
	const bossSection = element("section", "bosses");
	const bossList = element("ul", "game-list");
	const bossNote = element("p", "boss-note", "Loading…");
	bossNote.setAttribute("role", "status");
	bossSection.append(element("h2", "leaderboard-title", "Bosses"), bossList, bossNote);
	app.replaceChildren(header, gameLink, controls, note, board, tools, testNote, editor, bossSection);
	const buttons = [endOrResume, resetGame, archive, addTestData, save];
	buttons.forEach((button) => {
		button.type = "button";
		button.disabled = true;
	});
	changePassword.type = "button";
	save.type = "submit";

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

	// Reset for each Player.
	const playerActions = (standing) => {
		const name = standing.initials.toUpperCase();
		const reset = element("button", "reset", "Reset");
		reset.type = "button";
		reset.addEventListener("click", () => commit(`Reset ${name}? Their Score goes back to 0 and their Card is cleared.`,
			`reset ${name}`, `Reset ${name}.`, (batch) => batch.resetPlayer(standing.initials)));
		const actions = element("span", "player-actions");
		actions.append(reset);
		return actions;
	};

	// Accounts that unlocked with the old Boss Password stay unlocked.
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
		if (game.status === STATUS.draft) {
			try {
				poolsOf(game);
			} catch (error) {
				note.textContent = `Could not start the game: ${error.message} Fix it under Setup and save.`;
				return;
			}
			commit("Start the game? Players can Join, and the Pools and Free Square can no longer be changed.",
				"start the game", "Started the game.", (batch) => batch.setStatus(STATUS.running));
			return;
		}
		const isEnding = game.status === STATUS.running;
		commit(
			isEnding
				? "End the game? Cards can no longer be Ticked, nobody can Join, and the Leaderboard stops changing."
				: "Resume the game? Players can Tick and Join again, and the Leaderboard changes again.",
			isEnding ? "end the game" : "resume the game",
			isEnding ? "Ended the game." : "Resumed the game.",
			(batch) => batch.setStatus(isEnding ? STATUS.ended : STATUS.running)
		);
	});

	// Typing RESET, rather than clicking OK, keeps every Card from being cleared by accident.
	resetGame.addEventListener("click", () => {
		const answer = prompt("Reset the game? Every Score goes back to 0, every Card is cleared and the game is resumed.\n\nType RESET to go ahead.");
		if (answer === null) {
			return;
		}
		if (answer.trim().toUpperCase() !== "RESET") {
			testNote.textContent = "The game wasn't reset: type RESET to reset it.";
			return;
		}
		write(testNote, "reset the game", "Reset the game.", (batch) => batch.resetGame());
	});

	archive.addEventListener("click", () => commit(
		"Archive the game? It leaves the Lobby, its Cards and Join page close, and it can't be resumed.",
		"archive the game",
		"Archived the game.",
		(batch) => batch.setStatus(STATUS.archived)
	));

	// Outside Draft only the title and the Skin can change; the Pools are locked.
	editor.addEventListener("submit", (event) => {
		event.preventDefault();
		const fields = gameForm.read();
		if (!fields.title) {
			editNote.textContent = "The Game needs a title.";
			return;
		}
		isEdited = false;
		write(editNote, "save", "Saved.", (batch) => batch.edit(canEditPools(game.status) ? fields : { title: fields.title, skin: fields.skin }));
	});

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
		if (!game) {
			gameState.textContent = "There is no Game at this link.";
			buttons.forEach((button) => {
				button.disabled = true;
			});
		} else {
			const isRunning = game.status === STATUS.running;
			gameState.textContent = STATE_TEXT[game.status];
			endOrResume.textContent = STATUS_ACTION[game.status] ?? "";
			endOrResume.hidden = !(game.status in STATUS_ACTION);
			endOrResume.disabled = false;
			resetGame.hidden = !canResetGame(game.status);
			resetGame.disabled = false;
			archive.hidden = !canMove(game.status, STATUS.archived);
			archive.disabled = false;
			endOrResume.classList.toggle("wide", archive.hidden);
			save.disabled = false;
			// Test data needs to know the Players.
			addTestData.disabled = players === null;
			addTestData.hidden = !isRunning && game.status !== STATUS.ended;
			gameForm.lockPools(!canEditPools(game.status));
			if (!isEdited) {
				gameForm.fill(game);
			}
		}
		if (players === null) {
			return;
		}
		renderStandings(list, rankPlayers(rosterOf(players), inRound(players, game?.round ?? 0)), undefined, playerActions);
		status.hidden = true;
		list.hidden = false;
	};

	const unsubscribers = [];

	// A removed Boss loses the controls: the rules refuse its reads, or, where they don't apply, it leaves the list.
	const loseControls = () => {
		unsubscribers.forEach((unsubscribe) => unsubscribe());
		showMessage("You are no longer a Boss of this Game. Reload to unlock it again with the Boss Password.");
	};

	let bossesList = null;
	// Account names by uid, loaded once each; a uid from before Accounts shows as a Device.
	const bossNames = new Map();
	const nameOf = (uid) => {
		if (!bossNames.has(uid)) {
			bossNames.set(uid, null);
			bosses.accountName(uid).then((name) => {
				bossNames.set(uid, name);
				renderBosses();
			}, () => {});
		}
		return bossNames.get(uid)?.toUpperCase() ?? `Device ${uid.slice(0, 6)}`;
	};
	const renderBosses = () => {
		if (bossesList === null) {
			return;
		}
		bossList.replaceChildren(...bossesList.map((boss) => {
			const item = element("li", "game-entry");
			const tags = [boss.uid === bosses.uid && "you", boss.uid === game?.createdBy && "creator"].filter(Boolean);
			const bossName = nameOf(boss.uid);
			const name = `${bossName}${tags.length ? ` (${tags.join(", ")})` : ""}`;
			const since = new Date(boss.unlockedAt).toLocaleString([], { dateStyle: "medium", timeStyle: "short" });
			const remove = element("button", "reset", "Remove");
			remove.type = "button";
			remove.addEventListener("click", async () => {
				const isSelf = boss.uid === bosses.uid;
				const question = isSelf
					? "Remove yourself as a Boss? You lose the Boss controls, but can unlock again with the Boss Password."
					: `Remove ${bossName} as a Boss? They lose the Boss controls, but can unlock again with the Boss Password.`;
				if (!confirm(question)) {
					return;
				}
				bossNote.textContent = "Working…";
				try {
					await bosses.removeBoss(gameId, boss.uid);
					bossNote.textContent = isSelf ? "" : `Removed ${bossName}.`;
				} catch (error) {
					bossNote.textContent = `Could not remove the Boss: ${error.message}`;
				}
			});
			item.append(element("span", "", name), element("span", "game-status", since), remove);
			return item;
		}));
		if (!bossesList.length) {
			bossNote.textContent = "Nobody has unlocked this Game.";
		} else if (bossNote.textContent === "Loading…") {
			bossNote.textContent = "";
		}
	};

	unsubscribers.push(bosses.watchBosses(gameId, (latestBosses) => {
		if (!role.isBigBoss && !latestBosses.some((boss) => boss.uid === bosses.uid)) {
			loseControls();
			return;
		}
		bossesList = latestBosses;
		renderBosses();
	}, (error) => {
		if (error.code === "permission-denied" && !role.isBigBoss) {
			loseControls();
			return;
		}
		bossNote.textContent = `The Bosses are unavailable: ${error.message}`;
	}));

	unsubscribers.push(store.watchGame((latestGame) => {
		game = latestGame;
		applySkin(game?.skin);
		render();
		renderBosses();
	}, (error) => {
		gameState.textContent = `The game is unavailable: ${error.message}`;
		buttons.forEach((button) => {
			button.disabled = true;
		});
	}));

	unsubscribers.push(store.watchPlayers((latestPlayers) => {
		players = latestPlayers;
		render();
	}, (error) => {
		status.textContent = `The Players are unavailable: ${error.message}`;
		status.hidden = false;
		list.hidden = true;
	}));
}