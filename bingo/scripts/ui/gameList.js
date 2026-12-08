import { STATUS } from "../domain/game.js";
import { bossUrl } from "../routes.js";
import { copyGameLinkButton } from "./copyLink.js";
import { element } from "./dom.js";

export const STATUS_TEXT = { [STATUS.draft]: "Draft", [STATUS.running]: "Running", [STATUS.ended]: "Ended", [STATUS.archived]: "Archived" };

// A Game in a list for its Bosses: its title linking to its Boss page, its Status and a button copying its Game link.
export function bossGameEntry(id, game) {
	const bossLink = element("a", "", game.title || id);
	bossLink.href = bossUrl(id);
	const item = element("li", "game-entry");
	item.append(bossLink, element("span", "game-status", STATUS_TEXT[game.status] ?? game.status), copyGameLinkButton(id, "reset"));
	return item;
}
