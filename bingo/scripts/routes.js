import { baseUrl } from "./baseUrl.js";

// The Game that the Lobby shows first, and the play page opens without a Game.
export const LIVE_GAME_ID = "christmas-2026-test-1";

// The site's host as browsers give it, in punycode, and as people write it.
const PUNYCODE_HOST = "xn--rdplse-byac.dk";
const HOST = "rødpølse.dk";

// The Game link, which opens your Card, or the Join page if you haven't Joined.
export function playUrl(gameId) {
	return pageUrl("play/", { game: gameId });
}

// A Game's Boss page, or without a Game the Big Boss page.
export function bossUrl(gameId) {
	return pageUrl("boss/", { game: gameId });
}

export function newGameUrl() {
	return pageUrl("new/", {});
}

// The Skin creator.
export function skinUrl() {
	return pageUrl("skin/", {});
}

// A URL with the site's host written with ø, for showing and sharing. Browsers open it all the same.
export function displayUrl(url) {
	const parsed = new URL(url);
	return parsed.hostname === PUNYCODE_HOST ? url.replace(PUNYCODE_HOST, HOST) : url;
}

function pageUrl(path, params) {
	const url = new URL(path, baseUrl);
	for (const [key, value] of Object.entries(params)) {
		if (value) {
			url.searchParams.set(key, value);
		}
	}
	return url.href;
}
