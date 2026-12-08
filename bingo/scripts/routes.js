import { baseUrl } from "./baseUrl.js";

// The Game that /bingo/<initials>/ leads to, and the Lobby shows first. Those pages send visitors to play/ without a
// Game, and the play page adds this one.
export const LIVE_GAME_ID = "christmas-2026-test-1";

// The Game link, which opens the Join page, or with initials the Player's Card.
export function playUrl(gameId, initials) {
	return pageUrl("play/", { game: gameId, player: initials });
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
