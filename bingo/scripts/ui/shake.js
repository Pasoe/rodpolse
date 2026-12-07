import { round } from "../util/numbers.js";
import { app } from "./dom.js";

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

// Shakes each part of the page its own way when the Instant Bingo is Ticked, so the parts jostle rather than move
// as one. Reduced motion skips the shake.
export function createShake() {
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
