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
	const LINES = buildLines();
	const RAIN_SAUSAGES = { line: 30, milestone: 90, fullCard: 260 };
	const MIN_FONT_PX = 7;
	const MAX_FONT_PX = 18;
	const SVG_NS = "http://www.w3.org/2000/svg";
	const baseUrl = new URL(".", document.currentScript.src);

	const app = document.getElementById("app");
	const playerMeta = document.querySelector('meta[name="bingo-player"]');
	if (playerMeta) {
		initCard(playerMeta.content).catch((error) => showMessage(error.message));
	} else {
		initEntry();
	}

	// ---------- Entry page ----------

	function initEntry() {
		const form = document.querySelector(".entry-form");
		const error = form.querySelector(".error");
		mountGarland(document.querySelector(".frame"));

		form.addEventListener("submit", async (event) => {
			event.preventDefault();
			const initials = normalizeInitials(form.elements.initials.value);
			if (!initials) {
				return;
			}
			try {
				const player = findPlayer(await loadJson("roster.json"), initials);
				if (player) {
					location.href = new URL(`${encodeURIComponent(normalizeInitials(player.initials))}/`, baseUrl).href;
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

		const seedText = `${game.salt}|${normalizeInitials(player.initials)}`;
		const squares = dealCard(itemPool, seedText);
		const ticks = createTickStore(`bingo:${seedText}`, squares);
		const view = buildCardView(player, squares, game.freeSquare, mulberry32(xmur3(seedText)()));
		const rain = createSausageRain();
		const announce = createToast(view.toast);

		document.title = `${player.name} – Christmas Bingo`;
		renderState(view, ticks.ticked, evaluate(ticks.ticked));

		view.card.addEventListener("click", (event) => {
			const square = event.target.closest("button.square");
			if (!square) {
				return;
			}
			const before = evaluate(ticks.ticked);
			ticks.toggle(view.squares.indexOf(square));
			const after = evaluate(ticks.ticked);
			renderState(view, ticks.ticked, after);
			celebrate(before, after, rain, announce);
		});

		mountGarland(view.frame);
		observeSize(view.card, () => view.squares.forEach(fitText));
	}

	function dealCard(itemPool, seedText) {
		const random = mulberry32(xmur3(seedText)());
		const pool = itemPool.slice();
		for (let i = pool.length - 1; i > 0; i--) {
			const j = Math.floor(random() * (i + 1));
			[pool[i], pool[j]] = [pool[j], pool[i]];
		}
		const squares = pool.slice(0, SQUARE_COUNT - 1);
		squares.splice(FREE_INDEX, 0, null);
		return squares;
	}

	// Ticks are saved as Item texts, so editing the Item Pool drops Ticks on Items that are no longer on the Card.
	function createTickStore(storageKey, squares) {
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
			const tickedItems = squares.filter((item, index) => item !== null && ticked.has(index));
			try {
				localStorage.setItem(storageKey, JSON.stringify(tickedItems));
			} catch {
				// Private browsing can block storage; the Card still works until the page is closed.
			}
		}

		return {
			ticked,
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
			}
		};
	}

	function evaluate(ticked) {
		const lines = LINES.filter((line) => line.every((index) => ticked.has(index)));
		const isFullCard = ticked.size === SQUARE_COUNT;
		const milestones = MILESTONES.map((milestone) => milestone.isReached(lines.length, isFullCard));
		return { lines, isFullCard, milestones, score: milestones.filter(Boolean).length };
	}

	function celebrate(before, after, rain, announce) {
		const hasNewLine = after.lines.some((line) => !before.lines.includes(line));
		if (!hasNewLine) {
			return;
		}
		const gained = after.score - before.score;
		const pointsText = gained > 0 ? ` +${gained} Point${gained === 1 ? "" : "s"}` : "";
		if (after.isFullCard) {
			rain(RAIN_SAUSAGES.fullCard);
			announce(`Full Card!${pointsText}`);
		} else if (gained > 0) {
			rain(RAIN_SAUSAGES.milestone);
			announce(`${MILESTONES[after.milestones.lastIndexOf(true)].label}!${pointsText}`);
		} else {
			rain(RAIN_SAUSAGES.line);
			announce("Line!");
		}
	}

	function buildCardView(player, squares, freeSquareText, random) {
		const header = element("header", "header");
		const score = element("p", "score");
		const pips = element("ol", "pips");
		MILESTONES.forEach((milestone) => pips.append(element("li", "pip", milestone.label)));
		header.append(element("p", "title", "Christmas Bingo"), element("h1", "player", player.name), score, pips);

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
			square.append(element("span", "text", isFree ? freeSquareText : item));
			card.append(square);
			return square;
		});

		const frame = element("div", "frame");
		frame.append(card);
		const toast = element("p", "toast");
		toast.setAttribute("role", "status");
		app.replaceChildren(header, frame, toast);

		return { card, frame, toast, score, pips: [...pips.children], squares: squareElements };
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
		view.score.replaceChildren("Score ", element("strong", "", String(result.score)), `/${MILESTONES.length}`);
		view.pips.forEach((pip, index) => pip.classList.toggle("reached", result.milestones[index]));
	}

	// Shrinks an Item's text until it fits its Square; words are only broken when one is too wide even at the smallest size.
	function fitText(square) {
		const text = square.firstElementChild;
		const style = getComputedStyle(square);
		const maxHeight = square.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom);
		const fits = (size) => {
			text.style.fontSize = `${size}px`;
			return text.scrollWidth <= text.clientWidth && text.offsetHeight <= maxHeight;
		};

		square.classList.remove("squeeze");
		if (!fits(MIN_FONT_PX)) {
			square.classList.add("squeeze");
		}
		let low = MIN_FONT_PX;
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

	// ---------- Sausage Rain ----------

	function createSausageRain() {
		const canvas = element("canvas", "rain");
		canvas.setAttribute("aria-hidden", "true");
		document.body.append(canvas);
		const context = canvas.getContext("2d");
		const sprite = new Image();
		sprite.src = new URL("sausage.png", baseUrl).href;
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

		function step(now) {
			const seconds = Math.min(0.05, (now - lastTime) / 1000);
			lastTime = now;
			const aspect = sprite.naturalWidth ? sprite.naturalHeight / sprite.naturalWidth : 1;
			context.clearRect(0, 0, innerWidth, innerHeight);
			sausages = sausages.filter((sausage) => sausage.y - sausage.size < innerHeight);
			for (const sausage of sausages) {
				sausage.y += sausage.speed * seconds;
				sausage.swayPhase += seconds * 2;
				sausage.x += (sausage.drift + Math.sin(sausage.swayPhase) * 40) * seconds;
				sausage.angle += sausage.spin * seconds;
				if (sausage.y + sausage.size < 0 || !sprite.complete) {
					continue;
				}
				context.save();
				context.translate(sausage.x, sausage.y);
				context.rotate(sausage.angle);
				context.drawImage(sprite, -sausage.size / 2, (-sausage.size * aspect) / 2, sausage.size, sausage.size * aspect);
				context.restore();
			}
			frameId = sausages.length ? requestAnimationFrame(step) : 0;
		}

		window.addEventListener("resize", () => frameId && resize());

		return (count) => {
			const total = reducedMotion.matches ? Math.ceil(count / 4) : count;
			const spread = count >= RAIN_SAUSAGES.fullCard ? 2 : 0.8;
			if (!frameId) {
				resize();
			}
			for (let i = 0; i < total; i++) {
				const size = 36 + Math.random() * 44;
				sausages.push({
					x: Math.random() * innerWidth,
					y: -size - Math.random() * innerHeight * spread,
					size,
					speed: 220 + Math.random() * 240,
					drift: (Math.random() - 0.5) * 60,
					angle: Math.random() * Math.PI * 2,
					spin: (Math.random() - 0.5) * 5,
					swayPhase: Math.random() * Math.PI * 2
				});
			}
			if (!frameId) {
				lastTime = performance.now();
				frameId = requestAnimationFrame(step);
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

	function mountGarland(frame) {
		const svg = document.createElementNS(SVG_NS, "svg");
		svg.setAttribute("class", "garland");
		svg.setAttribute("aria-hidden", "true");
		frame.append(svg);
		observeSize(frame, () => {
			const { width, height } = frame.getBoundingClientRect();
			const pad = parseFloat(getComputedStyle(frame).paddingLeft);
			svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
			svg.innerHTML = garlandMarkup(width, height, pad);
		});
	}

	// A wavy sausage stem around the frame, small sausages as pine needles and sausage bows on the corners.
	function garlandMarkup(width, height, pad) {
		const random = mulberry32(7);
		const inset = pad / 2;
		const radius = pad * 0.7;
		const path = roundedRect(inset, inset, width - inset, height - inset, radius);
		const stemWidth = pad * 0.3;
		const needleLength = pad * 0.44;
		const needleWidth = pad * 0.2;
		const waveAmplitude = pad * 0.06;
		const wavelength = path.length / Math.max(1, Math.round(path.length / (pad * 2.2)));
		const needleColors = ["#c93a24", "#d9472d", "#b5301d", "#e25a3a"];

		const waved = (distance) => {
			const point = path.at(distance);
			const offset = Math.sin((distance / wavelength) * Math.PI * 2) * waveAmplitude;
			return { ...point, x: point.x + point.nx * offset, y: point.y + point.ny * offset };
		};

		const needles = [];
		const spacing = needleWidth * 1.6;
		for (let distance = 0; distance < path.length; distance += spacing) {
			for (const side of [1, -1]) {
				const point = waved(distance + (side < 0 ? spacing / 2 : 0));
				const angle = 0.7 + random() * 0.45;
				const length = needleLength * (0.85 + random() * 0.3);
				const dx = point.nx * side * Math.cos(angle) + point.tx * Math.sin(angle);
				const dy = point.ny * side * Math.cos(angle) + point.ty * Math.sin(angle);
				needles.push(sausageLine(
					point.x + dx * stemWidth * 0.2,
					point.y + dy * stemWidth * 0.2,
					point.x + dx * length,
					point.y + dy * length,
					needleWidth,
					needleColors[Math.floor(random() * needleColors.length)]
				));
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

		const cornerOffset = inset + radius * (1 - Math.SQRT1_2);
		const bows = [
			[cornerOffset, cornerOffset, -45],
			[width - cornerOffset, cornerOffset, 45],
			[width - cornerOffset, height - cornerOffset, 135],
			[cornerOffset, height - cornerOffset, -135]
		].map(([x, y, rotation]) => bowMarkup(x, y, rotation, pad));

		return needles.join("") + stem + links.join("") + bows.join("");
	}

	function bowMarkup(x, y, rotation, scale) {
		const shapes = [
			"M0 0C-0.1 0.25 -0.2 0.45 -0.32 0.62",
			"M0 0C0.1 0.25 0.25 0.42 0.4 0.56",
			"M0 0C-0.25 -0.55 -0.95 -0.6 -0.9 -0.1C-0.88 0.25 -0.35 0.2 0 0",
			"M0 0C0.25 -0.55 0.95 -0.6 0.9 -0.1C0.88 0.25 0.35 0.2 0 0"
		];
		const strokes = shapes.map((d) =>
			`<path d="${d}" fill="none" stroke="#4a0f07" stroke-width="0.28" stroke-linecap="round" stroke-linejoin="round"/>`
			+ `<path d="${d}" fill="none" stroke="#e8553a" stroke-width="0.2" stroke-linecap="round" stroke-linejoin="round"/>`
			+ `<path d="${d}" fill="none" stroke="rgba(255, 215, 195, 0.55)" stroke-width="0.06" stroke-linecap="round" transform="translate(-0.035 -0.035)"/>`
		).join("");
		const knot = '<circle r="0.17" fill="#e8553a" stroke="#4a0f07" stroke-width="0.05"/>'
			+ '<circle cx="-0.05" cy="-0.05" r="0.06" fill="rgba(255, 215, 195, 0.55)"/>';
		return `<g transform="translate(${round(x)} ${round(y)}) rotate(${rotation}) scale(${round(scale)})">${strokes}${knot}</g>`;
	}

	function sausageLine(x1, y1, x2, y2, width, color) {
		const length = Math.hypot(x2 - x1, y2 - y1) || 1;
		let px = -(y2 - y1) / length;
		let py = (x2 - x1) / length;
		if (px + py > 0) {
			px = -px;
			py = -py;
		}
		const shift = width * 0.2;
		const hx1 = x1 + (x2 - x1) * 0.25 + px * shift;
		const hy1 = y1 + (y2 - y1) * 0.25 + py * shift;
		const hx2 = x1 + (x2 - x1) * 0.75 + px * shift;
		const hy2 = y1 + (y2 - y1) * 0.75 + py * shift;
		return `<line x1="${round(x1)}" y1="${round(y1)}" x2="${round(x2)}" y2="${round(y2)}" stroke="#5c140b" stroke-width="${round(width + 1.4)}" stroke-linecap="round"/>`
			+ `<line x1="${round(x1)}" y1="${round(y1)}" x2="${round(x2)}" y2="${round(y2)}" stroke="${color}" stroke-width="${round(width)}" stroke-linecap="round"/>`
			+ `<line x1="${round(hx1)}" y1="${round(hy1)}" x2="${round(hx2)}" y2="${round(hy2)}" stroke="rgba(255, 220, 200, 0.4)" stroke-width="${round(width * 0.3)}" stroke-linecap="round"/>`;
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

		return {
			length: total,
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

	function findPlayer(roster, initials) {
		return roster.find((player) => normalizeInitials(player.initials) === normalizeInitials(initials));
	}

	function normalizeInitials(initials) {
		return String(initials).trim().toLowerCase();
	}

	function showMessage(text) {
		const message = element("div", "message");
		const link = element("a", "", "Back to Christmas Bingo");
		link.href = baseUrl.href;
		message.append(element("p", "", text), link);
		app.replaceChildren(message);
	}

	function observeSize(target, callback) {
		let frameId = 0;
		new ResizeObserver(() => {
			cancelAnimationFrame(frameId);
			frameId = requestAnimationFrame(callback);
		}).observe(target);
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

	function round(value) {
		return Math.round(value * 10) / 10;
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
