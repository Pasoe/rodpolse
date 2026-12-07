import { baseUrl } from "../baseUrl.js";
import { app, element } from "./dom.js";

// A quiet link in the page's top right corner that opens the rules, which are a picture.
export function showRulesLink() {
	const link = element("a", "rules-link", "How to bingo");
	link.href = new URL("rules.png", baseUrl).href;
	link.target = "_blank";
	link.rel = "noopener";
	document.body.append(link);
}

export function showMessage(text) {
	const message = element("div", "message");
	const link = element("a", "", "Back to the start page");
	link.href = baseUrl.href;
	message.append(element("p", "", text), link);
	app.replaceChildren(message);
}
