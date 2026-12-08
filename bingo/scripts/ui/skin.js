import { COLOR_VARIABLES, DEFAULT_SKIN, FONTS, validSkin } from "../domain/skin.js";

// Shows the page in a Skin: sets its colour and font variables on <html> and the no-garland class while it has no
// garland. A missing or invalid Skin shows the default Skin. Only the variables in COLOR_VARIABLES and the two fonts
// are ever set, and only to values validSkin() checked, so a Skin can't inject anything. The default Skin clears them,
// leaving the :root values in bingo.css.
// Returns the Skin shown.
export function applySkin(skin) {
	const root = document.documentElement;
	if (!validSkin(skin)) {
		for (const name of [...COLOR_VARIABLES.map((variable) => variable.name), "font-heading", "font-body"]) {
			root.style.removeProperty(`--${name}`);
		}
		root.classList.remove("no-garland");
		return DEFAULT_SKIN;
	}
	for (const { name } of COLOR_VARIABLES) {
		root.style.setProperty(`--${name}`, skin.colors[name]);
	}
	root.style.setProperty("--font-heading", FONTS[skin.headingFont].stack);
	root.style.setProperty("--font-body", FONTS[skin.bodyFont].stack);
	root.classList.toggle("no-garland", !skin.garland);
	return skin;
}
