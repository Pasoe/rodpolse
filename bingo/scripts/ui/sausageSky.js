import { baseUrl } from "../baseUrl.js";
import { loadJson } from "../data/files.js";
import { element } from "./dom.js";

export const RAIN_SAUSAGES = { milestone: 90, fullCard: 260, instantBingo: 260 };
// A share of the flying sausages are hands instead, picked at random from the pictures in hands/. build.ps1 lists
// them in hands.json, since a static site can't list a folder.
const FLYING_HAND_SHARE = 0.25;

// One full-screen canvas for flying sausages: the Sausage Rain, and the bursts of popped garland hands.
// A few of the flying sausages are hands.
export function createSausageSky() {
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
