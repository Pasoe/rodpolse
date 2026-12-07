import { baseUrl } from "../baseUrl.js";

export const app = document.getElementById("app");

export function element(tagName, className, text) {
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
export function image(file, className) {
	const node = element("img", className);
	node.src = new URL(file, baseUrl).href;
	node.alt = "";
	return node;
}

export function observeSize(target, callback) {
	let frameId = 0;
	const schedule = () => {
		cancelAnimationFrame(frameId);
		frameId = requestAnimationFrame(callback);
	};
	new ResizeObserver(schedule).observe(target);
	return schedule;
}
