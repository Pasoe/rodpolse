import { baseUrl } from "./baseUrl.js";

// The Game that /bingo/<initials>/ leads to, and the Lobby shows first. Those pages send visitors to play/ without a
// Game, and the play page adds this one.
export const LIVE_GAME_ID = "christmas-2026-test-1";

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

function pageUrl(path, params) {
	const url = new URL(path, baseUrl);
	for (const [key, value] of Object.entries(params)) {
		if (value) {
			url.searchParams.set(key, value);
		}
	}
	return url.href;
}
