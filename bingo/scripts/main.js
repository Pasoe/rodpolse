import { initBoss } from "./pages/boss.js";
import { initCard } from "./pages/card.js";
import { initEntry } from "./pages/entry.js";
import { LOCKS, unlock } from "./ui/lock.js";
import { showMessage, showRulesLink } from "./ui/page.js";

// Each page says which it is: the Boss page by <meta name="bingo-page" content="boss">, a Card page by
// <meta name="bingo-player" content="initials">. Any other page is the entry page.
const playerMeta = document.querySelector('meta[name="bingo-player"]');
const isBossPage = document.querySelector('meta[name="bingo-page"]')?.content === "boss";
unlock(isBossPage ? LOCKS.boss : LOCKS.player)
	.then(() => {
		if (isBossPage) {
			return initBoss();
		}
		showRulesLink();
		return playerMeta ? initCard(playerMeta.content) : initEntry();
	})
	.catch((error) => showMessage(error.message));
