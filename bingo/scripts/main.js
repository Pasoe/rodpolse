import { connectFirestore, setAccountPrompt } from "./data/firebase.js";
import { initBigBoss } from "./pages/bigBoss.js";
import { initBoss } from "./pages/boss.js";
import { initLobby } from "./pages/lobby.js";
import { initNewGame } from "./pages/newGame.js";
import { initPlay } from "./pages/play.js";
import { initSkin } from "./pages/skin.js";
import { LIVE_GAME_ID, playUrl } from "./routes.js";
import { showMessage, showRulesLink } from "./ui/page.js";
import { showSignIn } from "./ui/signIn.js";

// Each page says which it is by <meta name="bingo-page">: "lobby" for /bingo/, "new" for Create Game, "boss" for the
// Boss page, "play" for the Join page and the Cards, "skin" for the Skin creator. The Boss and play pages take the
// Game from ?game=<gameId>. The play page without a Game goes to the live Game; an old ?player= is ignored, as
// everyone sees only their own Card.
// The Boss page without a Game is the Big Boss page.
// Every page waits for an Account first, showing the sign-in screen until there is one.
const page = document.querySelector('meta[name="bingo-page"]')?.content;
const gameId = new URLSearchParams(location.search).get("game");
const fail = (error) => showMessage(error.message);
setAccountPrompt(showSignIn);
if (page === "play" && !gameId) {
	location.replace(playUrl(LIVE_GAME_ID));
} else {
	connectFirestore().then(() => {
		document.body.classList.remove("entry");
		if (page === "lobby") {
			showRulesLink();
			return initLobby();
		} else if (page === "new") {
			return initNewGame();
		} else if (page === "boss") {
			return gameId ? initBoss(gameId) : initBigBoss();
		} else if (page === "skin") {
			return initSkin();
		}
		showRulesLink();
		return initPlay(gameId);
	}).catch(fail);
}
