(() => {
	"use strict";

	const SIZE = 5;
	const SQUARE_COUNT = SIZE * SIZE;
	const FREE_INDEX = Math.floor(SQUARE_COUNT / 2);
	const MILESTONES = [
		{ label: "1 Line", isReached: (lineCount) => lineCount >= 1 },
		{ label: "2 Lines", isReached: (lineCount) => lineCount >= 2 },
		{ label: "3 Lines", isReached: (lineCount) => lineCount >= 3 },
		{ label: "Full Card", isReached: (lineCount, isFullCard) => isFullCard }
	];
	// The Instant Bingo is worth one more Point on top of the Milestones.
	const INSTANT_BINGO_LABEL = "Instant Bingo";
	const MAX_SCORE = MILESTONES.length + 1;
	const LINES = buildLines();
	const RAIN_SAUSAGES = { milestone: 90, fullCard: 260, instantBingo: 260 };
	// How far each finger candle on the Leaderboard leans either way, in degrees.
	const LEADERBOARD_CANDLE_LEAN = 10;
	// The Boss page's test data: the share of Players given the Instant Bingo, how far back their Points were reached, and
	// the most stray Ticks they get beside their Lines.
	const TEST_DATA = { instantBingoShare: 0.3, minutesBack: 30, maxStrayTicks: 4 };
	// The Instant Bingo's shake: how long it lasts and how many jolts it has, the furthest a jolt moves and turns a part
	// (in px and degrees), and the most a part waits before it starts shaking. Each part of the page shakes on its own,
	// as hard as its strength; the toast is left out so it can be read. Times are in seconds.
	const SHAKE = {
		seconds: 1.1,
		jolts: 10,
		maxShift: 22,
		maxTurn: 4,
		maxDelay: 0.15,
		parts: [[".title", 0.6], [".player", 0.9], [".pip", 0.7], [".frame", 1], [".square", 0.35], [".instant-bingo", 1], [".leaderboard", 0.8]]
	};
	// The Leaderboard shows Ticks to Go only this close to the next Point; a Full Card is further off than a Line.
	const MAX_SHOWN_TICKS_TO_GO = { line: 2, fullCard: 5 };
	// A share of the flying sausages are hands instead, picked at random from the pictures in hands/. build.ps1 lists
	// them in hands.json, since a static site can't list a folder.
	const FLYING_HAND_SHARE = 0.25;
	const MIN_FONT_PX = 7;
	const SQUEEZED_MIN_FONT_PX = 4.5;
	const MAX_FONT_PX = 18;
	const SVG_NS = "http://www.w3.org/2000/svg";
	const SAUSAGE_COLORS = ["#c93a24", "#d9472d", "#b5301d", "#e25a3a"];
	// Fractal hands on the garland: [straight edge (0 top, 1 right, 2 bottom, 3 left), fraction along it, tilt in degrees].
	// Side hands are only drawn when there is room beside the frame.
	const HAND_SPOTS = [[0, 0.2, -28], [0, 0.8, 28], [1, 0.5, 10], [2, 0.2, -28], [2, 0.8, 28], [3, 0.5, -10]];
	// A right hand seen from the palm, wrist at (0, 0), pointing up.
	const HAND_PALM = "M-0.13 0.02C-0.19 -0.1 -0.24 -0.28 -0.22 -0.42C-0.21 -0.5 -0.12 -0.52 -0.02 -0.52C0.08 -0.53 0.19 -0.5 0.2 -0.43C0.24 -0.32 0.27 -0.18 0.14 0.02Z";
	// [knuckle x, knuckle y, angle from straight up in degrees, length, width] for pinky, ring, middle, index and thumb.
	const HAND_FINGERS = [
		[-0.16, -0.42, -38, 0.36, 0.075],
		[-0.06, -0.48, -14, 0.45, 0.085],
		[0.05, -0.5, 6, 0.5, 0.09],
		[0.15, -0.46, 26, 0.44, 0.088],
		[0.17, -0.15, 62, 0.34, 0.1]
	];
	const FRACTAL_LEVELS = 3;
	const SUB_HAND_SCALE = 0.45;
	// Fingers that carry a smaller hand are stretched and thickened, like arms.
	const ARM_STRETCH = 1.2;
	const ARM_THICKENING = 1.45;
	// Hand size in frame paddings, and how far a whole fractal hand reaches from its wrist, in hand sizes.
	const HAND_SIZE = 1.2;
	const HAND_REACH = fractalReach(0);
	// Hand markup is in hand-sized units, so it is the same for every garland and only built once.
	const handMarkupCache = [];
	// Each click inflates a garland hand a little and the last one bursts it into sausages. A burst hand slowly grows
	// back, and a hand left alone deflates one click at a time. Times are in seconds.
	const HAND_POP = { clicks: 8, growthPerClick: 0.07, deflateDelay: 1, deflateStep: 0.5, burstSausages: 36, minRegrow: 15, maxRegrow: 30 };
	const HAND_BOUNCE = "transform 0.3s cubic-bezier(0.3, 2.2, 0.5, 1)";
	// A few needles are decorated: some end in a tiny sausage hand, some sprout two mini sausages.
	const NEEDLE_HAND_SHARE = 0.05;
	const NEEDLE_TWIG_SHARE = 0.4;
	const TWIG_COLOR = "#f0694a";
	// For each sprout level: [where along the parent sausage, length as a fraction of the parent] for each pair of sprouts.
	const TWIG_LEVELS = [[[0.55, 0.6]], [[0.6, 0.55]]];
	const SPROUT_ANGLE = 0.7;
	// The garland is still until an occasional gust sweeps across it. Times are in seconds, speed in px per second.
	const BREEZE = { minPause: 3, maxPause: 10, gustSeconds: 2.6, speed: 420, flutterHz: 1.3 };
	// How far each kind of sausage leans in the strongest gust, in degrees.
	const SWAY_DEGREES = { needle: 7, finger: 3.5, hand: 1.8, bow: 3 };
	const FIREBASE_SDK = "https://www.gstatic.com/firebasejs/13.4.0/";
	// The Password unlocks the game and the Boss Password unlocks the Boss page. Prefixes must match set-password.ps1.
	const LOCKS = {
		player: { label: "Password", hashKey: "passwordHash", prefix: "bingo-password|", storageKey: "bingo:password", isOpenWithoutHash: true },
		boss: { label: "Boss Password", hashKey: "bossPasswordHash", prefix: "bingo-boss-password|", storageKey: "bingo:boss-password", isOpenWithoutHash: false }
	};
	const baseUrl = new URL(".", document.currentScript.src);

	const app = document.getElementById("app");
	const playerMeta = document.querySelector('meta[name="bingo-player"]');
	const isBossPage = document.querySelector('meta[name="bingo-page"]')?.content === "boss";
	unlock(isBossPage ? LOCKS.boss : LOCKS.player)
		.then(() => {
			if (isBossPage) {
				return initBoss();
			}
			showRulesLink();
			return playerMeta ? initCard(playerMeta.content) : initEntry();
		})
		.catch((error) => showMessage(error.message));

	// ---------- Password ----------

	// Hides the page until the lock's password is entered. A device remembers the password's hash, so it only asks again
	// after a new hash is deployed in game.json. Without a passwordHash the game is open, but the Boss page stays locked.
	async function unlock(lock) {
		const content = [...app.childNodes];
		app.replaceChildren();
		const passwordHash = (await loadJson("game.json"))[lock.hashKey];
		if (!passwordHash && !lock.isOpenWithoutHash) {
			throw new Error(`There is no ${lock.label} yet.`);
		}
		if (passwordHash && readStorage(lock.storageKey) !== passwordHash) {
			await askPassword(lock, passwordHash);
		}
		app.replaceChildren(...content);
	}

	function askPassword(lock, passwordHash) {
		return new Promise((resolve) => {
			const form = element("form", "entry-form");
			const label = element("label", "", lock.label);
			label.htmlFor = "password";
			const input = element("input");
			Object.assign(input, { id: "password", name: "password", type: "password", autocomplete: "current-password", required: true });
			const error = element("p", "error");
			error.setAttribute("role", "alert");
			form.append(label, input, element("button", "", "Unlock"), error);
			const gate = element("div", "gate");
			gate.append(form);
			app.replaceChildren(gate);
			input.focus();

			form.addEventListener("submit", async (event) => {
				event.preventDefault();
				if ((await hashPassword(lock.prefix, input.value)) === passwordHash) {
					try {
						localStorage.setItem(lock.storageKey, passwordHash);
					} catch {
						// Private browsing can block storage; the device then asks again on the next page.
					}
					resolve();
				} else {
					error.textContent = "Wrong password.";
					input.select();
				}
			});
		});
	}

	async function hashPassword(prefix, password) {
		const bytes = new TextEncoder().encode(prefix + password.trim());
		const hash = await crypto.subtle.digest("SHA-256", bytes);
		return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
	}

	function readStorage(key) {
		try {
			return localStorage.getItem(key);
		} catch {
			return null;
		}
	}

	// ---------- Rules ----------

	// A quiet link in the page's top right corner that opens the rules, which are a picture.
	function showRulesLink() {
		const link = element("a", "rules-link", "How to bingo");
		link.href = new URL("rules.png", baseUrl).href;
		link.target = "_blank";
		link.rel = "noopener";
		document.body.append(link);
	}

	// ---------- Entry page ----------

	function initEntry() {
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

	// ---------- Card page ----------

	async function initCard(initials) {
		const [game, roster] = await Promise.all([loadJson("game.json"), loadJson("roster.json")]);
		const player = findPlayer(roster, initials);
		if (!player) {
			showMessage(`There is no Player with the initials "${initials.toUpperCase()}".`);
			return;
		}

		const itemPool = [...new Set(game.items)];
		if (itemPool.length < SQUARE_COUNT - 1) {
			throw new Error(`The Item Pool needs at least ${SQUARE_COUNT - 1} different Items.`);
		}
		const instantBingoPool = [...new Set(game.instantBingoItems ?? [])];
		if (!instantBingoPool.length) {
			throw new Error("The Instant Bingo Pool needs at least one Item.");
		}

		const seedText = `${game.salt}|${player}`;
		const squares = dealCard(itemPool, seedText);
		const instantBingoItem = dealInstantBingo(instantBingoPool, roster, player, game.salt);
		const ticks = createTickStore(`bingo:${seedText}`, squares, instantBingoItem);
		const view = buildCardView(player, game.title, squares, game.freeSquare, instantBingoItem, mulberry32(xmur3(seedText)()));
		const sky = createSausageSky();
		const announce = createToast(view.toast);

		document.title = `${player.toUpperCase()} – ${game.title}`;
		renderState(view, ticks.ticked, evaluate(ticks));
		const publishScore = showLeaderboard(view.leaderboard, game.salt, roster, {
			player,
			onStanding: (standing) => {
				view.ownRank.textContent = `#${standing.rank}`;
			},
			onTickCounts: (counts) => renderTickCounts(view, squares, counts),
			onResets: (resets) => {
				if (resets === ticks.resets) {
					return null;
				}
				const hadTicks = ticks.ticked.size > 1 || ticks.isInstantBingo;
				ticks.reset(resets);
				const result = evaluate(ticks);
				renderState(view, ticks.ticked, result);
				if (hadTicks) {
					announce("Card reset by the Boss");
				}
				return result;
			}
		});
		publishScore(evaluate(ticks));

		const shake = createShake();
		const tick = (toggle) => {
			const before = evaluate(ticks);
			toggle();
			const after = evaluate(ticks);
			renderState(view, ticks.ticked, after);
			celebrate(before, after, sky.rain, announce, shake);
			publishScore(after);
		};
		view.card.addEventListener("click", (event) => {
			const square = event.target.closest("button.square");
			if (square) {
				tick(() => ticks.toggle(view.squares.indexOf(square)));
			}
		});
		view.instantBingo.addEventListener("click", () => tick(ticks.toggleInstantBingo));

		mountGarland(view.frame, sky);
		observeSize(view.card, () => view.squares.forEach(fitText));
	}

	function dealCard(itemPool, seedText) {
		const squares = shuffle(itemPool, mulberry32(xmur3(seedText)())).slice(0, SQUARE_COUNT - 1);
		squares.splice(FREE_INDEX, 0, null);
		return squares;
	}

	// The Items on a Card's Ticked Squares, in Card order. The Free Square holds none.
	function tickedItemsOf(squares, ticked) {
		return squares.filter((item, index) => item !== null && ticked.has(index));
	}

	// Deals the Instant Bingo Pool round the Roster like a deck of cards, shuffled once for the whole game, so every Item
	// is used before any is used twice. Players are dealt in Roster order: adding Players at the end changes nothing, but
	// removing or reordering Players changes the Items of the Players after them.
	function dealInstantBingo(instantBingoPool, roster, player, salt) {
		const deck = shuffle(instantBingoPool, mulberry32(xmur3(`${salt}|instant-bingo`)()));
		return deck[roster.map(normalizeInitials).indexOf(player) % deck.length];
	}

	function shuffle(items, random) {
		const shuffled = items.slice();
		for (let i = shuffled.length - 1; i > 0; i--) {
			const j = Math.floor(random() * (i + 1));
			[shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
		}
		return shuffled;
	}

	// Ticks are saved as Item texts, so editing the Item Pool drops Ticks on Items that are no longer on the Card.
	// The Instant Bingo's Tick is saved as its Item text too, so editing the Instant Bingo Pool can drop it the same way.
	// Next to them the device saves how many Resets it has seen, so it notices a new Reset by the Boss.
	function createTickStore(storageKey, squares, instantBingoItem) {
		const resetsKey = `${storageKey}:resets`;
		const instantBingoKey = `${storageKey}:instant-bingo`;
		const ticked = new Set([FREE_INDEX]);
		let savedItems = [];
		try {
			savedItems = JSON.parse(localStorage.getItem(storageKey)) || [];
		} catch {
			savedItems = [];
		}
		squares.forEach((item, index) => {
			if (item !== null && savedItems.includes(item)) {
				ticked.add(index);
			}
		});

		function save() {
			try {
				localStorage.setItem(storageKey, JSON.stringify(store.tickedItems));
				localStorage.setItem(instantBingoKey, store.isInstantBingo ? instantBingoItem : "");
				localStorage.setItem(resetsKey, String(store.resets));
			} catch {
				// Private browsing can block storage; the Card still works until the page is closed.
			}
		}

		const store = {
			ticked,
			isInstantBingo: readStorage(instantBingoKey) === instantBingoItem,
			resets: Number(readStorage(resetsKey)) || 0,
			get tickedItems() {
				return tickedItemsOf(squares, ticked);
			},
			toggle(index) {
				if (index === FREE_INDEX) {
					return;
				}
				if (ticked.has(index)) {
					ticked.delete(index);
				} else {
					ticked.add(index);
				}
				save();
			},
			toggleInstantBingo() {
				store.isInstantBingo = !store.isInstantBingo;
				save();
			},
			reset(resets) {
				ticked.clear();
				ticked.add(FREE_INDEX);
				store.isInstantBingo = false;
				store.resets = resets;
				save();
			}
		};
		return store;
	}

	// points holds whether each Point is held: one per Milestone, then the Instant Bingo. tickedItems are published for
	// the Tick Counts.
	function evaluate({ ticked, isInstantBingo, tickedItems }) {
		const lines = LINES.filter((line) => line.every((index) => ticked.has(index)));
		const isFullCard = ticked.size === SQUARE_COUNT;
		const milestones = MILESTONES.map((milestone) => milestone.isReached(lines.length, isFullCard));
		const points = [...milestones, isInstantBingo];
		const ticksToGo = ticksToNextMilestone(ticked, lines, milestones.filter(Boolean).length);
		return { lines, isFullCard, isInstantBingo, tickedItems, points, score: points.filter(Boolean).length, ticksToGo };
	}

	// The fewest Ticks that reach the Card's next Milestone, or null on a Full Card. Every Milestone before the Full Card
	// is one more Line, so it takes the Line with the fewest unticked Squares; the Full Card takes every unticked Square.
	// The Instant Bingo is left out, as it is always one Tick away.
	function ticksToNextMilestone(ticked, lines, milestoneCount) {
		if (milestoneCount === MILESTONES.length) {
			return null;
		}
		if (milestoneCount === MILESTONES.length - 1) {
			return SQUARE_COUNT - ticked.size;
		}
		return Math.min(...LINES.filter((line) => !lines.includes(line)).map((line) => line.filter((index) => !ticked.has(index)).length));
	}

	// Celebrates the highest Point the Tick just earned, if any. The Instant Bingo also shakes the page.
	function celebrate(before, after, rain, announce, shake) {
		const earned = after.points.findLastIndex((isHeld, index) => isHeld && !before.points[index]);
		if (earned < 0) {
			return;
		}
		if (earned === MILESTONES.length) {
			rain(RAIN_SAUSAGES.instantBingo);
			shake();
			announce(`${INSTANT_BINGO_LABEL}!`);
			return;
		}
		rain(after.isFullCard ? RAIN_SAUSAGES.fullCard : RAIN_SAUSAGES.milestone);
		announce(`${MILESTONES[earned].label}!`);
	}

	// Shakes each part of the page its own way when the Instant Bingo is Ticked, so the parts jostle rather than move
	// as one. Reduced motion skips the shake.
	function createShake() {
		const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
		return () => {
			if (reducedMotion.matches) {
				return;
			}
			for (const [selector, strength] of SHAKE.parts) {
				for (const part of app.querySelectorAll(selector)) {
					part.animate(shakeKeyframes(strength), {
						duration: SHAKE.seconds * 1000 * (0.75 + Math.random() * 0.5),
						delay: Math.random() * SHAKE.maxDelay * 1000
					});
				}
			}
		};
	}

	// A jolt in a random direction, then ever smaller jolts roughly back the other way until the part settles.
	function shakeKeyframes(strength) {
		const keyframes = [{ transform: "none" }];
		let direction = Math.random() * Math.PI * 2;
		for (let jolt = 1; jolt <= SHAKE.jolts; jolt++) {
			const fade = strength * (1 - jolt / (SHAKE.jolts + 1)) ** 1.5;
			const shift = SHAKE.maxShift * fade * (0.6 + Math.random() * 0.4);
			const turn = SHAKE.maxTurn * fade * (Math.random() * 2 - 1);
			direction += Math.PI + (Math.random() - 0.5) * 1.6;
			keyframes.push({ transform: `translate(${round(Math.cos(direction) * shift)}px, ${round(Math.sin(direction) * shift)}px) rotate(${round(turn)}deg)` });
		}
		keyframes.push({ transform: "none" });
		return keyframes;
	}

	function buildCardView(player, title, squares, freeSquareText, instantBingoItem, random) {
		const header = element("header", "header");
		const pips = element("ol", "pips");
		MILESTONES.forEach((milestone) => pips.append(element("li", "pip", milestone.label)));
		pips.append(element("li", "pip instant-bingo-pip", INSTANT_BINGO_LABEL));
		header.append(element("p", "title", title), element("h1", "player", player.toUpperCase()), pips);

		const card = element("div", "card");
		card.setAttribute("role", "group");
		card.setAttribute("aria-label", "Bingo Card");
		const squareElements = squares.map((item, index) => {
			const isFree = index === FREE_INDEX;
			const square = element(isFree ? "div" : "button", isFree ? "square free" : "square");
			if (!isFree) {
				square.type = "button";
			}
			square.style.setProperty("--dauber-x", `${Math.round((random() - 0.5) * 10)}%`);
			square.style.setProperty("--dauber-y", `${Math.round((random() - 0.5) * 10)}%`);
			square.style.setProperty("--dauber-turn", `${Math.round(random() * 360)}deg`);
			square.style.setProperty("--dauber-flip", random() < 0.5 ? "-1" : "1");
			square.append(element("span", "text", isFree ? freeSquareText : item));
			if (!isFree) {
				const tickCount = element("span", "tick-count");
				tickCount.setAttribute("aria-hidden", "true");
				tickCount.hidden = true;
				square.append(tickCount);
			}
			card.append(square);
			return square;
		});
		[...pips.children].forEach((pip) => pip.style.setProperty("--candle-turn", `${Math.round((random() - 0.5) * 30)}deg`));

		const frame = element("div", "frame");
		frame.append(card);
		const instantBingo = element("button", "instant-bingo");
		instantBingo.type = "button";
		instantBingo.append(
			image("golden-thumb.png", "instant-bingo-thumb"),
			element("span", "instant-bingo-label", `${INSTANT_BINGO_LABEL}!`),
			element("span", "instant-bingo-item", instantBingoItem)
		);
		const leaderboard = element("details", "leaderboard");
		const summary = element("summary", "leaderboard-title", "Leaderboard");
		const ownRank = element("span", "own-rank");
		summary.append(ownRank);
		leaderboard.append(summary);
		const toast = element("p", "toast");
		toast.setAttribute("role", "status");
		app.replaceChildren(header, frame, instantBingo, leaderboard, toast);

		return { card, frame, instantBingo, leaderboard, ownRank, toast, pips: [...pips.children], squares: squareElements };
	}

	function renderState(view, ticked, result) {
		const squaresInLines = new Set(result.lines.flat());
		view.squares.forEach((square, index) => {
			square.classList.toggle("ticked", ticked.has(index));
			square.classList.toggle("in-line", squaresInLines.has(index));
			if (index !== FREE_INDEX) {
				square.setAttribute("aria-pressed", String(ticked.has(index)));
			}
		});
		view.instantBingo.classList.toggle("ticked", result.isInstantBingo);
		view.instantBingo.setAttribute("aria-pressed", String(result.isInstantBingo));
		view.pips.forEach((pip, index) => pip.classList.toggle("reached", result.points[index]));
	}

	// Shows each Square's Tick Count in its corner. The Square's title says it in words, for screen readers and hovering.
	// A Square nobody has Ticked shows none.
	function renderTickCounts(view, squares, counts) {
		view.squares.forEach((square, index) => {
			const badge = square.querySelector(".tick-count");
			if (!badge) {
				return;
			}
			const count = counts.get(squares[index]) ?? 0;
			badge.textContent = String(count);
			badge.hidden = count === 0;
			if (count) {
				square.title = `Ticked by ${count} ${count === 1 ? "Player" : "Players"}`;
			} else {
				square.removeAttribute("title");
			}
		});
	}

	// Shrinks an Item's text until it fits its Square. An Item that doesn't fit at the normal minimum size gets
	// "squeezed": tighter spacing, broken words and an even smaller minimum, so it always shows in full.
	function fitText(square) {
		const text = square.firstElementChild;
		let maxHeight = 0;
		const measure = () => {
			const style = getComputedStyle(square);
			maxHeight = square.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
		};
		const fits = (size) => {
			text.style.fontSize = `${size}px`;
			return text.scrollWidth <= text.clientWidth && text.offsetHeight <= maxHeight;
		};

		square.classList.remove("squeeze");
		measure();
		let low = MIN_FONT_PX;
		if (!fits(MIN_FONT_PX)) {
			square.classList.add("squeeze");
			measure();
			low = SQUEEZED_MIN_FONT_PX;
		}
		let high = Math.max(MIN_FONT_PX, Math.min(MAX_FONT_PX, square.clientWidth * 0.24));
		if (fits(high)) {
			return;
		}
		while (high - low > 0.25) {
			const middle = (low + high) / 2;
			if (fits(middle)) {
				low = middle;
			} else {
				high = middle;
			}
		}
		fits(low);
	}

	// ---------- Leaderboard ----------

	// Ranks every Player live through Firestore. The game document games/<salt> holds { ended }, true while the Boss has
	// ended the game. Each Player has a document games/<salt>/players/<initials> holding
	// { score, ticksToGo, instantBingo, reachedAt: { "1": time, ... }, resets, ticked }, with whether the Instant Bingo is
	// Ticked, the server time each Score was reached, how many times the Boss has Reset the Player and the Ticked Squares'
	// Items, for the Tick Counts. Each device keeps its own Ticks; the published Items are only counted.
	// While the game has ended the Leaderboard is final: Cards can still be Ticked, but nothing is published.
	// On a Card page, own holds the Player, a callback for their standing, one for the Tick Counts, and onResets, which
	// gets their resets count and returns the Card's new evaluate() result if it had to clear the Card.
	// Returns a function that publishes the Player's latest evaluate() result.
	function showLeaderboard(container, gameId, roster, own) {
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

		connectFirestore().then(({ firestore, db }) => {
			const game = firestore.doc(db, "games", gameId);
			const players = firestore.collection(game, "players");
			// Nothing is shown or published until both the game and the Players have loaded.
			let isEnded = null;
			let docs = null;
			const update = () => {
				if (isEnded === null || docs === null) {
					return;
				}
				const standings = rankPlayers(roster, docs);
				const shown = standings.filter((standing) => standing.score > 0 || progressText(standing));
				renderStandings(list, shown, player);
				title.textContent = isEnded ? "Final Leaderboard" : "Leaderboard";
				endedNote.hidden = !isEnded;
				status.textContent = "NO BINGO FOR ANYONE!";
				status.hidden = shown.length > 0;
				list.hidden = shown.length === 0;
				if (own) {
					const data = docs.get(player);
					own.onStanding(standings.find((standing) => standing.initials === player));
					own.onTickCounts(countTicks(roster, docs));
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
						publish = createScorePublisher(firestore, firestore.doc(players, player), data, fail);
						publish(latest);
					}
				}
			};
			firestore.onSnapshot(game, (snapshot) => {
				isEnded = snapshot.data()?.ended === true;
				update();
			}, fail);
			firestore.onSnapshot(players, (snapshot) => {
				docs = new Map(snapshot.docs.map((doc) => [doc.id, doc.data({ serverTimestamps: "estimate" })]));
				update();
			}, fail);
		}).catch(fail);

		return (result) => {
			latest = result;
			publish?.(result);
		};
	}

	async function connectFirestore() {
		const [config, { initializeApp }, firestore] = await Promise.all([
			loadJson("firebase-config.json"),
			import(`${FIREBASE_SDK}firebase-app.js`),
			import(`${FIREBASE_SDK}firebase-firestore.js`)
		]);
		return { firestore, db: firestore.getFirestore(initializeApp(config)) };
	}

	// Writes only what changed since the last write, so a Score's reachedAt time stays the moment it was first reached.
	function createScorePublisher(firestore, playerDoc, data, onError) {
		let published = { score: data?.score ?? 0, ticksToGo: data?.ticksToGo, instantBingo: data?.instantBingo ?? false, ticked: data?.ticked ?? [] };
		const reached = new Set(Object.keys(data?.reachedAt ?? {}).map(Number));
		return ({ score, ticksToGo, isInstantBingo, tickedItems }) => {
			const reachedAt = {};
			for (let points = 1; points <= MAX_SCORE; points++) {
				if (points <= score && !reached.has(points)) {
					reached.add(points);
					reachedAt[points] = firestore.serverTimestamp();
				} else if (points > score && reached.delete(points)) {
					reachedAt[points] = firestore.deleteField();
				}
			}
			const latest = { score, ticksToGo, instantBingo: isInstantBingo, ticked: tickedItems };
			const hasReachedAt = Object.keys(reachedAt).length > 0;
			if (Object.keys(latest).every((key) => JSON.stringify(latest[key]) === JSON.stringify(published[key])) && !hasReachedAt) {
				return;
			}
			published = latest;
			firestore.setDoc(playerDoc, hasReachedAt ? { ...latest, reachedAt } : latest, { merge: true }).catch(onError);
		};
	}

	// Highest Score first; equal Scores rank by who reached them first. Players with the same Score and time share a rank.
	function rankPlayers(roster, docs) {
		const standings = roster.map(normalizeInitials).map((initials) => {
			const data = docs.get(initials);
			const score = data?.score ?? 0;
			const reachedAt = data?.reachedAt?.[score];
			const isInstantBingo = data?.instantBingo === true;
			return {
				initials,
				score,
				isInstantBingo,
				milestoneCount: score - (isInstantBingo ? 1 : 0),
				ticksToGo: data?.ticksToGo ?? null,
				time: reachedAt ? reachedAt.toMillis() : Infinity
			};
		});
		standings.sort((a, b) => b.score - a.score || a.time - b.time || a.initials.localeCompare(b.initials));
		standings.forEach((standing, index) => {
			const above = standings[index - 1];
			standing.rank = above && above.score === standing.score && above.time === standing.time ? above.rank : index + 1;
		});
		return standings;
	}

	// How many Players have Ticked each Item, by Item text. Every Player on the Roster counts, the Card's own Player too.
	function countTicks(roster, docs) {
		const counts = new Map();
		for (const initials of roster.map(normalizeInitials)) {
			for (const item of new Set(docs.get(initials)?.ticked)) {
				counts.set(item, (counts.get(item) ?? 0) + 1);
			}
		}
		return counts;
	}

	// Empty when the Player's Card is too far off its next Milestone to show.
	function progressText(standing) {
		const next = MILESTONES[standing.milestoneCount];
		if (!next) {
			return `${MILESTONES[MILESTONES.length - 1].label}!`;
		}
		const maxShownTicksToGo = next === MILESTONES[MILESTONES.length - 1] ? MAX_SHOWN_TICKS_TO_GO.fullCard : MAX_SHOWN_TICKS_TO_GO.line;
		return standing.ticksToGo === null || standing.ticksToGo > maxShownTicksToGo ? "" : `${standing.ticksToGo} away from ${next.label}`;
	}

	// addAction, if given, makes an extra node at the end of each Player's row.
	function renderStandings(list, standings, player, addAction) {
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

	// ---------- Boss page ----------

	// Ends, resumes and Resets the game, and lists every Player live with a button to Reset them. A Reset sets the Score
	// to 0 and counts up the Player's resets, which tells their Card to clear its Ticks (see showLeaderboard).
	// Resetting the game Resets every Player and resumes the game.
	// Test data Ticks random Lines on every Player's Card to try out the Leaderboard and the Tick Counts. It only writes
	// what the Card publishes, leaving the Ticks on the device alone, so a Card publishes over it on its next Tick, and
	// resetting the game clears it.
	async function initBoss() {
		const [game, roster] = await Promise.all([loadJson("game.json"), loadJson("roster.json")]);
		const itemPool = [...new Set(game.items)];
		document.title = `Boss – ${game.title}`;

		const header = element("header", "header");
		header.append(element("p", "title", game.title), element("h1", "player", "Boss"));
		const gameState = element("p", "game-state", "Loading…");
		const endOrResume = element("button", "boss-action", "End game");
		const resetGame = element("button", "boss-action", "Reset game");
		const controls = element("div", "boss-controls");
		controls.append(gameState, endOrResume, resetGame);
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
		app.replaceChildren(header, controls, note, board, addTestData, testNote);
		const setControlsEnabled = (isEnabled) => [endOrResume, resetGame, addTestData].forEach((button) => {
			button.disabled = !isEnabled;
		});
		endOrResume.type = "button";
		resetGame.type = "button";
		addTestData.type = "button";
		setControlsEnabled(false);

		const { firestore, db } = await connectFirestore();
		const gameDoc = firestore.doc(db, "games", game.salt);
		const players = firestore.collection(gameDoc, "players");
		let isEnded = false;

		async function commit(question, action, doneText, addWrites) {
			if (confirm(question)) {
				await write(note, action, doneText, addWrites);
			}
		}

		async function write(statusNote, action, doneText, addWrites) {
			const batch = firestore.writeBatch(db);
			addWrites(batch);
			statusNote.textContent = "Working…";
			try {
				await batch.commit();
				statusNote.textContent = doneText;
			} catch (error) {
				statusNote.textContent = `Could not ${action}: ${error.message}`;
			}
		}

		const resetPlayer = (batch, player) => batch.set(firestore.doc(players, player), {
			score: 0,
			ticksToGo: firestore.deleteField(),
			instantBingo: firestore.deleteField(),
			reachedAt: firestore.deleteField(),
			ticked: firestore.deleteField(),
			resets: firestore.increment(1)
		}, { merge: true });

		// Fewer Players get far, like at a real party: each Player aims for a number of Milestones and gets that many random
		// Lines Ticked on their Card, or every Square for a Full Card, plus a few stray Ticks. The Score and Ticks to Go
		// come from those Ticks, so a stray Tick can finish one more Line. mergeFields replaces reachedAt and ticked whole
		// and keeps resets.
		const addTestPlayer = (batch, player) => {
			const squares = dealCard(itemPool, `${game.salt}|${player}`);
			const targetMilestones = Math.floor(Math.random() ** 1.5 * (MILESTONES.length + 1));
			const lines = targetMilestones === MILESTONES.length ? [[...squares.keys()]] : shuffle(LINES, Math.random).slice(0, targetMilestones);
			const strayTicks = shuffle([...squares.keys()], Math.random).slice(0, Math.floor(Math.random() * (TEST_DATA.maxStrayTicks + 1)));
			const ticked = new Set([FREE_INDEX, ...lines.flat(), ...strayTicks]);
			const isInstantBingo = Math.random() < TEST_DATA.instantBingoShare;
			const { score, ticksToGo, tickedItems } = evaluate({ ticked, isInstantBingo, tickedItems: tickedItemsOf(squares, ticked) });
			const reachedAt = {};
			let time = Date.now() - Math.random() * TEST_DATA.minutesBack * 60000;
			for (let points = 1; points <= score; points++) {
				reachedAt[points] = firestore.Timestamp.fromMillis(time);
				time += Math.random() * (Date.now() - time);
			}
			batch.set(firestore.doc(players, player), {
				score,
				ticksToGo,
				instantBingo: isInstantBingo,
				reachedAt,
				ticked: tickedItems
			}, { mergeFields: ["score", "ticksToGo", "instantBingo", "reachedAt", "ticked"] });
		};

		const resetButton = (standing) => {
			const name = standing.initials.toUpperCase();
			const button = element("button", "reset", "Reset");
			button.type = "button";
			button.addEventListener("click", () => commit(`Reset ${name}? Their Score goes back to 0 and their Card is cleared.`,
				`reset ${name}`, `Reset ${name}.`, (batch) => resetPlayer(batch, standing.initials)));
			return button;
		};

		endOrResume.addEventListener("click", () => {
			const isEnding = !isEnded;
			commit(
				isEnding
					? "End the game? The Leaderboard stops changing, but Players can still Tick their Cards."
					: "Resume the game? Cards publish their Scores again, including Ticks made while the game had ended.",
				isEnding ? "end the game" : "resume the game",
				isEnding ? "Ended the game." : "Resumed the game.",
				(batch) => batch.set(gameDoc, { ended: isEnding }, { merge: true })
			);
		});

		resetGame.addEventListener("click", () => commit(
			"Reset the game? Every Score goes back to 0, every Card is cleared and the game is resumed.",
			"reset the game",
			"Reset the game.",
			(batch) => {
				batch.set(gameDoc, { ended: false }, { merge: true });
				roster.map(normalizeInitials).forEach((player) => resetPlayer(batch, player));
			}
		));

		// Typing TEST, rather than clicking OK, keeps test data from replacing real Scores by accident.
		addTestData.addEventListener("click", () => {
			if (isEnded) {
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
				(batch) => roster.map(normalizeInitials).forEach((player) => addTestPlayer(batch, player)));
		});

		firestore.onSnapshot(gameDoc, (snapshot) => {
			isEnded = snapshot.data()?.ended === true;
			gameState.textContent = isEnded ? "The game has ended." : "The game is running.";
			endOrResume.textContent = isEnded ? "Resume game" : "End game";
			setControlsEnabled(true);
		}, (error) => {
			gameState.textContent = `The game is unavailable: ${error.message}`;
			setControlsEnabled(false);
		});

		firestore.onSnapshot(players, (snapshot) => {
			const docs = new Map(snapshot.docs.map((doc) => [doc.id, doc.data({ serverTimestamps: "estimate" })]));
			renderStandings(list, rankPlayers(roster, docs), undefined, resetButton);
			status.hidden = true;
			list.hidden = false;
		}, (error) => {
			status.textContent = `The Players are unavailable: ${error.message}`;
			status.hidden = false;
			list.hidden = true;
		});
	}

	// ---------- Sausage Rain ----------

	// One full-screen canvas for flying sausages: the Sausage Rain, and the bursts of popped garland hands.
	// A few of the flying sausages are hands.
	function createSausageSky() {
		const canvas = element("canvas", "rain");
		canvas.setAttribute("aria-hidden", "true");
		document.body.append(canvas);
		const context = canvas.getContext("2d");
		const sausageSprite = loadSprite("sausage.png");
		// The list of hand pictures loads right away, but the pictures are only fetched once something flies.
		// Until the list has loaded, only sausages fly.
		let handFiles = [];
		let handSprites = null;
		loadJson("hands.json").then((files) => {
			handFiles = files;
		}).catch(() => {});
		const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
		let sausages = [];
		let frameId = 0;
		let lastTime = 0;

		function resize() {
			const ratio = window.devicePixelRatio || 1;
			canvas.width = Math.round(innerWidth * ratio);
			canvas.height = Math.round(innerHeight * ratio);
			context.setTransform(ratio, 0, 0, ratio, 0, 0);
		}

		function loadSprite(file) {
			const sprite = new Image();
			sprite.src = new URL(file, baseUrl).href;
			return sprite;
		}

		function pickSprite() {
			if (!handFiles.length || Math.random() >= FLYING_HAND_SHARE) {
				return sausageSprite;
			}
			handSprites = handSprites || handFiles.map((file) => loadSprite(`hands/${encodeURIComponent(file)}`));
			return handSprites[Math.floor(Math.random() * handSprites.length)];
		}

		function step(now) {
			const seconds = Math.min(0.05, (now - lastTime) / 1000);
			lastTime = now;
			context.clearRect(0, 0, innerWidth, innerHeight);
			sausages = sausages.filter((sausage) => sausage.y - sausage.size < innerHeight);
			for (const sausage of sausages) {
				sausage.vy += sausage.gravity * seconds;
				sausage.y += sausage.vy * seconds;
				sausage.swayPhase += seconds * 2;
				sausage.x += (sausage.vx + Math.sin(sausage.swayPhase) * sausage.sway) * seconds;
				sausage.angle += sausage.spin * seconds;
				const sprite = sausage.sprite;
				if (sausage.y + sausage.size < 0 || !sprite.complete || !sprite.naturalWidth) {
					continue;
				}
				// Size is the longer side, so wide and tall pictures fly at about the same size.
				const scale = sausage.size / Math.max(sprite.naturalWidth, sprite.naturalHeight);
				const width = sprite.naturalWidth * scale;
				const height = sprite.naturalHeight * scale;
				context.save();
				context.translate(sausage.x, sausage.y);
				context.rotate(sausage.angle);
				context.drawImage(sprite, -width / 2, -height / 2, width, height);
				context.restore();
			}
			frameId = sausages.length ? requestAnimationFrame(step) : 0;
		}

		function start() {
			if (!frameId) {
				resize();
				lastTime = performance.now();
				frameId = requestAnimationFrame(step);
			}
		}

		const shownCount = (count) => (reducedMotion.matches ? Math.ceil(count / 4) : count);

		window.addEventListener("resize", () => frameId && resize());

		return {
			rain(count) {
				const spread = count >= RAIN_SAUSAGES.fullCard ? 2 : 0.8;
				const total = shownCount(count);
				for (let i = 0; i < total; i++) {
					const size = 36 + Math.random() * 44;
					sausages.push({
						sprite: pickSprite(),
						x: Math.random() * innerWidth,
						y: -size - Math.random() * innerHeight * spread,
						size,
						vx: (Math.random() - 0.5) * 60,
						vy: 220 + Math.random() * 240,
						gravity: 0,
						sway: 40,
						angle: Math.random() * Math.PI * 2,
						spin: (Math.random() - 0.5) * 5,
						swayPhase: Math.random() * Math.PI * 2
					});
				}
				start();
			},
			// Sausages flung out in every direction from a point on the screen, then falling under gravity.
			burst(x, y, count) {
				const total = shownCount(count);
				for (let i = 0; i < total; i++) {
					const direction = Math.random() * Math.PI * 2;
					const speed = 150 + Math.random() * 450;
					sausages.push({
						sprite: pickSprite(),
						x,
						y,
						size: 22 + Math.random() * 30,
						vx: Math.cos(direction) * speed,
						vy: Math.sin(direction) * speed - 250,
						gravity: 1100,
						sway: 0,
						angle: Math.random() * Math.PI * 2,
						spin: (Math.random() - 0.5) * 12,
						swayPhase: 0
					});
				}
				start();
			}
		};
	}

	function createToast(toast) {
		let timer = 0;
		return (text) => {
			toast.textContent = text;
			toast.classList.add("show");
			clearTimeout(timer);
			timer = setTimeout(() => toast.classList.remove("show"), 2600);
		};
	}

	// ---------- Sausage garland ----------

	function mountGarland(frame, sky) {
		const svg = document.createElementNS(SVG_NS, "svg");
		svg.setAttribute("class", "garland");
		svg.setAttribute("aria-hidden", "true");
		frame.append(svg);
		const breeze = createBreeze();
		const handPops = createHandPops(svg, sky.burst);
		const draw = () => {
			const box = frame.getBoundingClientRect();
			const pad = parseFloat(getComputedStyle(frame).paddingLeft);
			const sideRoom = Math.min(box.left, document.documentElement.clientWidth - box.right);
			svg.setAttribute("viewBox", `0 0 ${box.width} ${box.height}`);
			svg.innerHTML = garlandMarkup(box.width, box.height, pad, sideRoom);
			breeze.setSwayers(svg, box.width);
			handPops.setHands();
		};
		window.addEventListener("resize", observeSize(frame, draw));
	}

	// Clickable garland hands that inflate, burst and grow back. Their state outlives redraws of the garland.
	function createHandPops(svg, burst) {
		const hands = HAND_SPOTS.map(() => ({ node: null, inflation: 0, deflateTimer: 0, regrowStart: 0, regrowMs: 0 }));

		svg.addEventListener("click", (event) => {
			const node = event.target.closest(".garland-hand");
			if (node) {
				poke(hands[node.getAttribute("data-hand")]);
			}
		});

		function poke(hand) {
			clearTimeout(hand.deflateTimer);
			if (hand.inflation + 1 < HAND_POP.clicks) {
				setInflation(hand, hand.inflation + 1, HAND_BOUNCE);
				hand.deflateTimer = setTimeout(() => deflate(hand), HAND_POP.deflateDelay * 1000);
				return;
			}
			const box = hand.node.getBoundingClientRect();
			burst(box.left + box.width / 2, box.top + box.height / 2, HAND_POP.burstSausages);
			setInflation(hand, 0, "none");
			hand.regrowStart = performance.now();
			hand.regrowMs = (HAND_POP.minRegrow + Math.random() * (HAND_POP.maxRegrow - HAND_POP.minRegrow)) * 1000;
			showRegrowth(hand);
			setTimeout(() => hand.node && hand.node.classList.remove("regrowing"), hand.regrowMs);
		}

		function deflate(hand) {
			if (hand.inflation > 0) {
				setInflation(hand, hand.inflation - 1, `transform ${HAND_POP.deflateStep}s linear`);
				hand.deflateTimer = setTimeout(() => deflate(hand), HAND_POP.deflateStep * 1000);
			}
		}

		function setInflation(hand, inflation, transition) {
			hand.inflation = inflation;
			if (hand.node) {
				hand.node.style.transition = transition;
				hand.node.style.transform = `scale(${1 + inflation * HAND_POP.growthPerClick})`;
			}
		}

		// A burst hand grows back from nothing and can't be clicked until it is whole again.
		function showRegrowth(hand) {
			const elapsed = performance.now() - hand.regrowStart;
			const isRegrowing = elapsed < hand.regrowMs;
			hand.node.classList.toggle("regrowing", isRegrowing);
			if (isRegrowing) {
				hand.node.animate([{ transform: "scale(0)" }, { transform: "scale(1)" }], hand.regrowMs).currentTime = elapsed;
			}
		}

		return {
			setHands() {
				hands.forEach((hand) => {
					hand.node = null;
				});
				for (const node of svg.querySelectorAll(".garland-hand")) {
					const hand = hands[node.getAttribute("data-hand")];
					hand.node = node;
					setInflation(hand, hand.inflation, "none");
					showRegrowth(hand);
				}
			}
		};
	}

	// Occasional gusts that sweep across the garland from one side and settle again. Between gusts nothing moves or redraws.
	function createBreeze() {
		const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
		let swayers = [];
		let width = 0;
		let gusts = [];
		let frameId = 0;

		function step(nowMs) {
			const now = nowMs / 1000;
			const crossingSeconds = width / BREEZE.speed;
			gusts = gusts.filter((gust) => now - gust.start < BREEZE.gustSeconds + crossingSeconds);
			for (const swayer of swayers) {
				let angle = 0;
				for (const gust of gusts) {
					const distanceFromGustSide = gust.direction > 0 ? swayer.x : width - swayer.x;
					const age = now - gust.start - distanceFromGustSide / BREEZE.speed;
					if (age > 0 && age < BREEZE.gustSeconds) {
						const envelope = Math.sin((Math.PI * age) / BREEZE.gustSeconds) ** 2;
						const flutter = Math.sin(2 * Math.PI * BREEZE.flutterHz * age + swayer.phase);
						angle += swayer.degrees * gust.strength * envelope * (0.6 * gust.direction + 0.4 * flutter);
					}
				}
				angle = Math.round(angle * 100) / 100;
				if (angle !== swayer.angle) {
					swayer.angle = angle;
					swayer.node.setAttribute("transform", `rotate(${angle})`);
				}
			}
			frameId = gusts.length ? requestAnimationFrame(step) : 0;
		}

		function gust() {
			if (swayers.length && !document.hidden && !reducedMotion.matches) {
				gusts.push({ start: performance.now() / 1000, strength: 0.35 + Math.random() * 0.65, direction: Math.random() < 0.5 ? 1 : -1 });
				if (!frameId) {
					frameId = requestAnimationFrame(step);
				}
			}
			setTimeout(gust, (BREEZE.minPause + Math.random() * (BREEZE.maxPause - BREEZE.minPause)) * 1000);
		}
		setTimeout(gust, (1 + Math.random() * 2) * 1000);

		return {
			setSwayers(svg, svgWidth) {
				width = svgWidth;
				swayers = [...svg.querySelectorAll("[data-sway]")].map((node) => ({
					node,
					x: Number(node.closest("[data-x]").getAttribute("data-x")),
					degrees: SWAY_DEGREES[node.getAttribute("data-sway")],
					phase: Math.random() * Math.PI * 2,
					angle: 0
				}));
			}
		};
	}

	// A wavy sausage stem around the frame, small sausages as pine needles, fractal sausage hands and sausage bows on the corners.
	function garlandMarkup(width, height, pad, sideRoom) {
		const random = mulberry32(7);
		const inset = pad / 2;
		const radius = pad * 0.7;
		const path = roundedRect(inset, inset, width - inset, height - inset, radius);
		const stemWidth = pad * 0.3;
		const needleLength = pad * 0.44;
		const needleWidth = pad * 0.2;
		const waveAmplitude = pad * 0.06;
		const wavelength = path.length / Math.max(1, Math.round(path.length / (pad * 2.2)));

		const waved = (distance) => {
			const point = path.at(distance);
			const offset = Math.sin((distance / wavelength) * Math.PI * 2) * waveAmplitude;
			return { ...point, x: point.x + point.nx * offset, y: point.y + point.ny * offset };
		};

		const handSize = pad * HAND_SIZE;
		const sideHandsFit = sideRoom >= HAND_REACH * handSize - inset;
		const handSpots = HAND_SPOTS
			.map(([edge, fraction, tilt], id) => ({ id, edge, distance: path.straights[edge].start + path.straights[edge].length * fraction, tilt }))
			.filter(({ edge }) => sideHandsFit || edge % 2 === 0);
		const isNearHand = (distance) => handSpots.some((spot) => Math.abs(distance - spot.distance) < pad * 0.35);

		const needles = [];
		const spacing = needleWidth * 1.6;
		for (let distance = 0; distance < path.length; distance += spacing) {
			for (const side of [1, -1]) {
				const needleDistance = distance + (side < 0 ? spacing / 2 : 0);
				const angle = 0.7 + random() * 0.45;
				const length = needleLength * (0.85 + random() * 0.3);
				const color = SAUSAGE_COLORS[Math.floor(random() * SAUSAGE_COLORS.length)];
				const decorationRoll = random();
				if (side > 0 && isNearHand(needleDistance)) {
					continue;
				}
				const decoration = side > 0 && decorationRoll < NEEDLE_HAND_SHARE
					? "hand"
					: decorationRoll > 1 - NEEDLE_TWIG_SHARE ? "twig" : null;
				const point = waved(needleDistance);
				const dx = point.nx * side * Math.cos(angle) + point.tx * Math.sin(angle);
				const dy = point.ny * side * Math.cos(angle) + point.ty * Math.sin(angle);
				const start = stemWidth * 0.2;
				needles.push(needleMarkup(point.x + dx * start, point.y + dy * start, Math.atan2(dy, dx), length - start, needleWidth, color, decoration));
			}
		}

		const stemPoints = [];
		for (let distance = 0; distance < path.length; distance += 3) {
			const point = waved(distance);
			stemPoints.push(`${round(point.x)} ${round(point.y)}`);
		}
		const stemPath = `M${stemPoints.join("L")}Z`;
		const highlightShift = round(-stemWidth * 0.15);
		const stem = `<path d="${stemPath}" fill="none" stroke="#4a0f07" stroke-width="${round(stemWidth + 2)}" stroke-linejoin="round"/>`
			+ `<path d="${stemPath}" fill="none" stroke="#8a2414" stroke-width="${round(stemWidth)}" stroke-linejoin="round"/>`
			+ `<path d="${stemPath}" fill="none" stroke="rgba(255, 200, 180, 0.35)" stroke-width="${round(stemWidth * 0.3)}" stroke-linejoin="round" transform="translate(${highlightShift} ${highlightShift})"/>`;

		const links = [];
		const linkSpacing = path.length / Math.max(1, Math.round(path.length / (pad * 2.6)));
		for (let distance = linkSpacing / 2; distance < path.length; distance += linkSpacing) {
			const point = waved(distance);
			const half = stemWidth * 0.55;
			links.push(`<line x1="${round(point.x + point.nx * half)}" y1="${round(point.y + point.ny * half)}" x2="${round(point.x - point.nx * half)}" y2="${round(point.y - point.ny * half)}" stroke="#4a0f07" stroke-width="${round(Math.max(1.5, stemWidth * 0.18))}" stroke-linecap="round"/>`);
		}

		const hands = handSpots.map(({ id, distance, tilt }) => {
			const point = waved(distance);
			const rotation = (Math.atan2(point.nx, -point.ny) * 180) / Math.PI + tilt;
			return fractalHandMarkup(point.x, point.y, rotation, handSize, tilt > 0, id);
		});

		const cornerOffset = inset + radius * (1 - Math.SQRT1_2);
		const bows = [
			[cornerOffset, cornerOffset, -45],
			[width - cornerOffset, cornerOffset, 45],
			[width - cornerOffset, height - cornerOffset, 135],
			[cornerOffset, height - cornerOffset, -135]
		].map(([x, y, rotation]) => bowMarkup(x, y, rotation, pad));

		return fractalHandDefs() + needles.join("") + stem + links.join("") + hands.join("") + bows.join("");
	}

	// Drawn pointing along +x from its base, so the breeze rotates it around the stem. A few needles sprout two
	// mini sausages (a twig) or end in a tiny sausage hand.
	function needleMarkup(x, y, angle, length, width, color, decoration) {
		const highlightSide = Math.cos(angle) - Math.sin(angle) < 0 ? 1 : -1;
		let sausages = sausageLine(0, 0, length, 0, width, color, highlightSide * width * 0.2);
		if (decoration === "twig") {
			sausages += sproutsMarkup(0, 0, 0, length, width, 0);
		}
		if (decoration === "hand") {
			sausages += `<use href="#sausage-hand-leaf" transform="translate(${round(length)} 0) rotate(90) scale(${round(length * 0.65)})"/>`;
		}
		return `<g data-x="${round(x)}" transform="translate(${round(x)} ${round(y)}) rotate(${round((angle * 180) / Math.PI)})">`
			+ `<g data-sway="needle">${sausages}</g></g>`;
	}

	// Mini sausages sprouting in pairs from a sausage, each sprouting smaller ones in turn, one TWIG_LEVELS entry per level.
	// Sprouts sit on the outer half and on top, since neighbouring needles cover the base half.
	function sproutsMarkup(x, y, angle, length, width, level) {
		if (level >= TWIG_LEVELS.length) {
			return "";
		}
		return TWIG_LEVELS[level].flatMap(([start, size]) => [1, -1].map((side) => {
			const sproutX = x + Math.cos(angle) * length * start;
			const sproutY = y + Math.sin(angle) * length * start;
			const sproutAngle = angle + side * SPROUT_ANGLE;
			const sproutLength = length * size;
			const sproutWidth = width * 0.5;
			return sausageLine(sproutX, sproutY, sproutX + Math.cos(sproutAngle) * sproutLength, sproutY + Math.sin(sproutAngle) * sproutLength, sproutWidth, TWIG_COLOR)
				+ sproutsMarkup(sproutX, sproutY, sproutAngle, sproutLength, sproutWidth, level + 1);
		})).join("");
	}

	// An outlined sausage between two points, with an optional highlight offset sideways by highlightY.
	function sausageLine(x1, y1, x2, y2, width, color, highlightY) {
		const ends = `x1="${round(x1)}" y1="${round(y1)}" x2="${round(x2)}" y2="${round(y2)}"`;
		let markup = `<line ${ends} stroke="#5c140b" stroke-width="${round(width + Math.min(1.4, width * 0.5))}" stroke-linecap="round"/>`
			+ `<line ${ends} stroke="${color}" stroke-width="${round(width)}" stroke-linecap="round"/>`;
		if (highlightY !== undefined) {
			markup += `<line x1="${round(x1 + (x2 - x1) * 0.25)}" y1="${round(highlightY)}" x2="${round(x1 + (x2 - x1) * 0.75)}" y2="${round(highlightY)}" stroke="rgba(255, 220, 200, 0.4)" stroke-width="${round(width * 0.3)}" stroke-linecap="round"/>`;
		}
		return markup;
	}

	// A sausage arm ending in a fractal hand, pointing up from its base at (0, 0) in hand-sized units. The hand can be
	// clicked (see createHandPops), and a see-through circle over it makes it easy to hit.
	function fractalHandMarkup(x, y, rotation, scale, isMirrored, id) {
		const arm = unitSausage("M0 0.3L0 -0.02", 0.24, SAUSAGE_COLORS[1]);
		const hitArea = '<circle cy="-0.45" r="0.55" fill="transparent"/>';
		return `<g data-x="${round(x)}" transform="translate(${round(x)} ${round(y)}) rotate(${round(rotation)}) scale(${round(scale)})">`
			+ `<g data-sway="hand"><g class="garland-hand" data-hand="${id}">${hitArea}`
			+ `<g${isMirrored ? ' transform="scale(-1 1)"' : ""}>${arm}${handLevelMarkup(0)}</g></g></g></g>`;
	}

	// The tiniest hands are shared through <use>. CSS animations don't run inside <use> copies, so the bigger levels are inlined.
	function fractalHandDefs() {
		return `<defs><g id="sausage-hand-leaf">${handLevelMarkup(FRACTAL_LEVELS - 1)}</g></defs>`;
	}

	// A hand pointing up from its wrist at (0, 0). Unless it is the smallest level, every finger carries the next,
	// smaller level at its tip and wiggles at its knuckle. Detail drops with each level since those hands are tiny.
	function handLevelMarkup(level) {
		if (handMarkupCache[level]) {
			return handMarkupCache[level];
		}
		const isLeaf = level === FRACTAL_LEVELS - 1;
		const detail = level === 0 ? "full" : isLeaf ? "flat" : "outlined";
		const fingers = HAND_FINGERS.map(([x, y, angle, length, fingerWidth], index) => {
			const reach = isLeaf ? length : length * ARM_STRETCH;
			const width = isLeaf ? fingerWidth : round3(fingerWidth * ARM_THICKENING);
			const radians = (angle * Math.PI) / 180;
			const [dx, dy] = [Math.sin(radians), -Math.cos(radians)];
			const [px, py] = [-dy, dx];
			const tipX = x + dx * reach;
			const tipY = y + dy * reach;
			const bend = -Math.sign(angle) * 0.04 * reach;
			const d = `M${x} ${y}Q${round3((x + tipX) / 2 + px * bend)} ${round3((y + tipY) / 2 + py * bend)} ${round3(tipX)} ${round3(tipY)}`;
			let finger = unitSausage(d, width, SAUSAGE_COLORS[index % SAUSAGE_COLORS.length], detail);
			if (detail === "full") {
				finger += [0.4, 0.72].map((t) => {
					const cx = x + dx * reach * t;
					const cy = y + dy * reach * t;
					const half = width * 0.42;
					return `<path d="M${round3(cx - px * half)} ${round3(cy - py * half)}L${round3(cx + px * half)} ${round3(cy + py * half)}" stroke="#4a0f07" stroke-width="0.014" stroke-linecap="round"/>`;
				}).join("");
			}
			if (isLeaf) {
				return finger;
			}
			const subHand = level + 1 === FRACTAL_LEVELS - 1 ? '<use href="#sausage-hand-leaf"/>' : handLevelMarkup(level + 1);
			finger += `<g transform="translate(${round3(tipX)} ${round3(tipY)}) rotate(${angle}) scale(${SUB_HAND_SCALE})">${subHand}</g>`;
			return `<g transform="translate(${x} ${y})"><g data-sway="finger">`
				+ `<g transform="translate(${-x} ${-y})">${finger}</g></g></g>`;
		}).join("");
		handMarkupCache[level] = fingers + palmMarkup(detail);
		return handMarkupCache[level];
	}

	function fractalReach(level) {
		const isLeaf = level === FRACTAL_LEVELS - 1;
		return Math.max(...HAND_FINGERS.map(([x, y, angle, length, width]) => {
			const reach = isLeaf ? length : length * ARM_STRETCH;
			const radians = (angle * Math.PI) / 180;
			const tip = Math.hypot(x + Math.sin(radians) * reach, y - Math.cos(radians) * reach);
			return tip + (isLeaf ? width / 2 : SUB_HAND_SCALE * fractalReach(level + 1));
		}));
	}

	function palmMarkup(detail) {
		const outline = detail === "flat" ? "" : ' stroke="#4a0f07" stroke-width="0.035"';
		let palm = `<path d="${HAND_PALM}" fill="${detail === "flat" ? SAUSAGE_COLORS[0] : SAUSAGE_COLORS[1]}"${outline} stroke-linejoin="round"/>`;
		if (detail === "full") {
			const crease = 'fill="none" stroke="rgba(74, 15, 7, 0.5)" stroke-width="0.014" stroke-linecap="round"';
			palm += '<path d="M-0.16 -0.1C-0.2 -0.22 -0.2 -0.34 -0.17 -0.42" fill="none" stroke="rgba(255, 215, 195, 0.5)" stroke-width="0.04" stroke-linecap="round"/>'
				+ `<path d="M0.13 -0.36C0.02 -0.3 -0.03 -0.16 0.02 -0.03" ${crease}/>`
				+ `<path d="M-0.18 -0.38C-0.08 -0.33 0.04 -0.34 0.12 -0.4" ${crease}/>`
				+ `<path d="M-0.17 -0.28C-0.08 -0.25 0.02 -0.24 0.08 -0.21" ${crease}/>`;
		}
		return palm;
	}

	function bowMarkup(x, y, rotation, scale) {
		const loopsAndTails = [
			"M0 0C-0.1 0.25 -0.2 0.45 -0.32 0.62",
			"M0 0C0.1 0.25 0.25 0.42 0.4 0.56",
			"M0 0C-0.25 -0.55 -0.95 -0.6 -0.9 -0.1C-0.88 0.25 -0.35 0.2 0 0",
			"M0 0C0.25 -0.55 0.95 -0.6 0.9 -0.1C0.88 0.25 0.35 0.2 0 0"
		].map((d) => unitSausage(d, 0.2, "#e8553a")).join("");
		const knot = '<circle r="0.17" fill="#e8553a" stroke="#4a0f07" stroke-width="0.05"/>'
			+ '<circle cx="-0.05" cy="-0.05" r="0.06" fill="rgba(255, 215, 195, 0.55)"/>';
		return `<g data-x="${round(x)}" transform="translate(${round(x)} ${round(y)}) rotate(${rotation}) scale(${round(scale)})">`
			+ `<g data-sway="bow">${loopsAndTails}${knot}</g></g>`;
	}

	// An outlined, highlighted sausage along a path, for shapes drawn in scaled units. Small shapes skip the finer detail.
	function unitSausage(d, width, color, detail = "full") {
		const attributes = `d="${d}" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
		const shift = round3(width * 0.17);
		const outline = detail === "flat" ? "" : `<path ${attributes} stroke="#4a0f07" stroke-width="${round3(width * 1.4)}"/>`;
		const highlight = detail === "full"
			? `<path ${attributes} stroke="rgba(255, 215, 195, 0.55)" stroke-width="${round3(width * 0.3)}" transform="translate(-${shift} -${shift})"/>`
			: "";
		return `${outline}<path ${attributes} stroke="${color}" stroke-width="${width}"/>${highlight}`;
	}

	// Clockwise rounded rectangle walked by distance; n is the outward normal.
	function roundedRect(x0, y0, x1, y1, radius) {
		const straightX = x1 - x0 - 2 * radius;
		const straightY = y1 - y0 - 2 * radius;
		const arc = (Math.PI * radius) / 2;
		const segments = [
			{ length: straightX, line: [x0 + radius, y0, 1, 0] },
			{ length: arc, arc: [x1 - radius, y0 + radius, -Math.PI / 2] },
			{ length: straightY, line: [x1, y0 + radius, 0, 1] },
			{ length: arc, arc: [x1 - radius, y1 - radius, 0] },
			{ length: straightX, line: [x1 - radius, y1, -1, 0] },
			{ length: arc, arc: [x0 + radius, y1 - radius, Math.PI / 2] },
			{ length: straightY, line: [x0, y1 - radius, 0, -1] },
			{ length: arc, arc: [x0 + radius, y0 + radius, Math.PI] }
		];
		const total = segments.reduce((sum, segment) => sum + segment.length, 0);
		const pointWithTangent = (x, y, tx, ty) => ({ x, y, tx, ty, nx: ty, ny: -tx });
		const straights = [];
		let start = 0;
		for (const segment of segments) {
			if (segment.line) {
				straights.push({ start, length: segment.length });
			}
			start += segment.length;
		}

		return {
			length: total,
			straights,
			at(distance) {
				let remaining = ((distance % total) + total) % total;
				for (const segment of segments) {
					if (remaining <= segment.length) {
						if (segment.line) {
							const [x, y, tx, ty] = segment.line;
							return pointWithTangent(x + tx * remaining, y + ty * remaining, tx, ty);
						}
						const [cx, cy, startAngle] = segment.arc;
						const angle = startAngle + remaining / radius;
						return pointWithTangent(cx + radius * Math.cos(angle), cy + radius * Math.sin(angle), -Math.sin(angle), Math.cos(angle));
					}
					remaining -= segment.length;
				}
				return pointWithTangent(x0 + radius, y0, 1, 0);
			}
		};
	}

	// ---------- Helpers ----------

	function buildLines() {
		const lines = [];
		for (let i = 0; i < SIZE; i++) {
			const row = [];
			const column = [];
			for (let j = 0; j < SIZE; j++) {
				row.push(i * SIZE + j);
				column.push(j * SIZE + i);
			}
			lines.push(row, column);
		}
		const diagonal = [];
		const antiDiagonal = [];
		for (let i = 0; i < SIZE; i++) {
			diagonal.push(i * SIZE + i);
			antiDiagonal.push(i * SIZE + (SIZE - 1 - i));
		}
		lines.push(diagonal, antiDiagonal);
		return lines;
	}

	async function loadJson(fileName) {
		const response = await fetch(new URL(fileName, baseUrl), { cache: "no-cache" });
		if (!response.ok) {
			throw new Error(`Could not load ${fileName}.`);
		}
		return response.json();
	}

	// The Roster is a list of initials; returns the matching Player's initials in lowercase.
	function findPlayer(roster, initials) {
		return roster.map(normalizeInitials).find((player) => player === normalizeInitials(initials));
	}

	function normalizeInitials(initials) {
		return String(initials).trim().toLowerCase();
	}

	function showMessage(text) {
		const message = element("div", "message");
		const link = element("a", "", "Back to the start page");
		link.href = baseUrl.href;
		message.append(element("p", "", text), link);
		app.replaceChildren(message);
	}

	function observeSize(target, callback) {
		let frameId = 0;
		const schedule = () => {
			cancelAnimationFrame(frameId);
			frameId = requestAnimationFrame(callback);
		};
		new ResizeObserver(schedule).observe(target);
		return schedule;
	}

	function element(tagName, className, text) {
		const node = document.createElement(tagName);
		if (className) {
			node.className = className;
		}
		if (text !== undefined) {
			node.textContent = text;
		}
		return node;
	}

	// A decorative picture; whatever it shows must also be said in text nearby.
	function image(file, className) {
		const node = element("img", className);
		node.src = new URL(file, baseUrl).href;
		node.alt = "";
		return node;
	}

	function round(value) {
		return Math.round(value * 10) / 10;
	}

	function round3(value) {
		return Math.round(value * 1000) / 1000;
	}

	// Seeded random numbers, so a Player's Card is the same on every device.
	function xmur3(text) {
		let hash = 1779033703 ^ text.length;
		for (let i = 0; i < text.length; i++) {
			hash = Math.imul(hash ^ text.charCodeAt(i), 3432918353);
			hash = (hash << 13) | (hash >>> 19);
		}
		return () => {
			hash = Math.imul(hash ^ (hash >>> 16), 2246822507);
			hash = Math.imul(hash ^ (hash >>> 13), 3266489909);
			return (hash ^= hash >>> 16) >>> 0;
		};
	}

	function mulberry32(seed) {
		return () => {
			seed = (seed + 0x6d2b79f5) | 0;
			let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
			t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
			return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
		};
	}
})();
