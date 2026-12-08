import { normalizeInitials } from "./domain/roster.js";
import { initBoss } from "./pages/boss.js";
import { initPlay } from "./pages/play.js";
import { LIVE_GAME_ID, bossUrl, playUrl } from "./routes.js";
import { LOCKS, unlock } from "./ui/lock.js";
import { showMessage, showRulesLink } from "./ui/page.js";

// Each page says which it is by <meta name="bingo-page">: "boss" for the Boss page, "play" for the Join page and the
// Cards. Both take the Game from ?game=<gameId>, and the play page the Player from ?player=<initials>. Without a Game
// they go to the live Game, which is how /bingo/, /bingo/<initials>/ and /bingo/boss/ lead there.
const isBossPage = document.querySelector('meta[name="bingo-page"]')?.content === "boss";
const params = new URLSearchParams(location.search);
const gameId = params.get("game");
const player = params.get("player") === null ? null : normalizeInitials(params.get("player"));
if (!gameId) {
	location.replace(isBossPage ? bossUrl(LIVE_GAME_ID) : playUrl(LIVE_GAME_ID, player));
} else {
	unlock(isBossPage ? LOCKS.boss : LOCKS.player)
		.then(() => {
			if (isBossPage) {
				return initBoss(gameId);
			}
			showRulesLink();
			return initPlay(gameId, player);
		})
		.catch((error) => showMessage(error.message));
}