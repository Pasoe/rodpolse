import { displayUrl, playUrl } from "../routes.js";
import { element } from "./dom.js";

const LABEL = "Copy game link";

// A button that copies the Game link, written with ø, to the clipboard. Where the clipboard can't be written, the
// link is shown to copy by hand.
export function copyGameLinkButton(gameId, className) {
	const link = displayUrl(playUrl(gameId));
	const button = element("button", className, LABEL);
	button.type = "button";
	button.title = link;
	let timer = 0;
	button.addEventListener("click", async () => {
		try {
			await navigator.clipboard.writeText(link);
			button.textContent = "Copied!";
			clearTimeout(timer);
			timer = setTimeout(() => {
				button.textContent = LABEL;
			}, 2000);
		} catch {
			prompt("Copy the game link:", link);
		}
	});
	return button;
}
