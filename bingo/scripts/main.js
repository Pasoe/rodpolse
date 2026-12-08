import { normalizeInitials } from "./domain/roster.js";
import { initBigBoss } from "./pages/bigBoss.js";
import { initBoss } from "./pages/boss.js";
import { initPlay } from "./pages/play.js";
import { LIVE_GAME_ID, playUrl } from "./routes.js";
import { showMessage, showRulesLink } from "./ui/page.js";

// Each page says which it is by <meta name="bingo-page">: "boss" for the Boss page, "play" for the Join page and the
// Cards. Both take the Game from ?game=<gameId>, and the play page the Player from ?player=<initials>. The play page
// without a Game goes to the live Game, which is how /bingo/ and /bingo/<initials>/ lead there. The Boss page without
// a Game is the Big Boss page.
const isBossPage = document.querySelector('meta[name="bingo-page"]')?.content === "boss";
const params = new URLSearchParams(location.search);
const gameId = params.get("game");
const player = params.get("player") === null ? null : normalizeInitials(params.get("player"));
if (isBossPage) {
	(gameId ? initBoss(gameId) : initBigBoss()).catch((error) => showMessage(error.message));
} else if (!gameId) {
	location.replace(playUrl(LIVE_GAME_ID, player));
} else {
	showRulesLink();
	initPlay(gameId, player).catch((error) => showMessage(error.message));
}
