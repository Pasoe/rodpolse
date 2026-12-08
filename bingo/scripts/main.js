import { normalizeInitials } from "./domain/roster.js";
import { initBigBoss } from "./pages/bigBoss.js";
import { initBoss } from "./pages/boss.js";
import { initLobby } from "./pages/lobby.js";
import { initNewGame } from "./pages/newGame.js";
import { initPlay } from "./pages/play.js";
import { LIVE_GAME_ID, playUrl } from "./routes.js";
import { showMessage, showRulesLink } from "./ui/page.js";

// Each page says which it is by <meta name="bingo-page">: "lobby" for /bingo/, "new" for Create Game, "boss" for the
// Boss page, "play" for the Join page and the Cards. The Boss and play pages take the Game from ?game=<gameId>, and the
// play page the Player from ?player=<initials>. The play page without a Game goes to the live Game, which is how
// /bingo/<initials>/ leads there. The Boss page without a Game is the Big Boss page.
const page = document.querySelector('meta[name="bingo-page"]')?.content;
const params = new URLSearchParams(location.search);
const gameId = params.get("game");
const player = params.get("player") === null ? null : normalizeInitials(params.get("player"));
const fail = (error) => showMessage(error.message);
if (page === "lobby") {
	showRulesLink();
	initLobby().catch(fail);
} else if (page === "new") {
	initNewGame().catch(fail);
} else if (page === "boss") {
	(gameId ? initBoss(gameId) : initBigBoss()).catch(fail);
} else if (!gameId) {
	location.replace(playUrl(LIVE_GAME_ID, player));
} else {
	showRulesLink();
	initPlay(gameId, player).catch(fail);
}