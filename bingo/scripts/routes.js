import { baseUrl } from "./baseUrl.js";

// The Game that /bingo/, /bingo/<initials>/ and /bingo/boss/ lead to. Those send visitors to play/ or boss/ without a
// Game, and the pages there add this one.
export const LIVE_GAME_ID = "christmas-2026-test-1";

// The Game link, which opens the Join page, or with initials the Player's Card.
export function playUrl(gameId, initials) {
	return pageUrl("play/", { game: gameId, player: initials });
}

export function bossUrl(gameId) {
	return pageUrl("boss/", { game: gameId });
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
