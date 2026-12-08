// A Skin: how a Game looks. Data only, so nothing in it can run or inject styles: a colour for each CSS variable in
// COLOR_VARIABLES, a heading and a body font from FONTS, and whether the Card has the garland.
// No DOM here, so Node can import it.

// The skinnable colour variables of bingo.css, without the leading "--", with what each colours. The rules check the
// same keys in skinValues() in firestore.rules; keep the lists in step.
export const COLOR_VARIABLES = [
	{ name: "green-dark", label: "Background" },
	{ name: "green", label: "Background glow" },
	{ name: "text", label: "Text" },
	{ name: "gold", label: "Titles and glow" },
	{ name: "paper", label: "Card" },
	{ name: "paper-edge", label: "Card edge" },
	{ name: "ink", label: "Card text" },
	{ name: "free-square", label: "Free Square" },
	{ name: "tick-count", label: "Tick Count" },
	{ name: "sausage", label: "Ticks and buttons" },
	{ name: "sausage-dark", label: "Dark accent" },
	{ name: "button-text", label: "Button text" },
	{ name: "field", label: "Input fields" },
	{ name: "error", label: "Errors" }
];

const SYSTEM_STACK = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

// The fonts a Skin may pick: ID → label and CSS stack. The web fonts are self-hosted in bingo/fonts/ (fonts.css).
// The rules check the same IDs in skinValues() in firestore.rules; keep the lists in step.
export const FONTS = {
	georgia: { label: "Georgia", stack: 'Georgia, "Times New Roman", serif' },
	system: { label: "System font", stack: SYSTEM_STACK },
	arial: { label: "Arial", stack: "Arial, Helvetica, sans-serif" },
	verdana: { label: "Verdana", stack: "Verdana, Geneva, sans-serif" },
	trebuchet: { label: "Trebuchet MS", stack: '"Trebuchet MS", Helvetica, sans-serif' },
	times: { label: "Times New Roman", stack: '"Times New Roman", Times, serif' },
	courier: { label: "Courier New", stack: '"Courier New", Courier, monospace' },
	impact: { label: "Impact", stack: 'Impact, "Arial Narrow Bold", sans-serif' },
	fredoka: { label: "Fredoka", stack: `Fredoka, ${SYSTEM_STACK}` },
	lobster: { label: "Lobster", stack: "Lobster, Georgia, serif" },
	pacifico: { label: "Pacifico", stack: "Pacifico, Georgia, serif" },
	bangers: { label: "Bangers", stack: `Bangers, Impact, ${SYSTEM_STACK}` },
	pressStart: { label: "Press Start 2P", stack: '"Press Start 2P", "Courier New", monospace' },
	mountainsOfChristmas: { label: "Mountains of Christmas", stack: '"Mountains of Christmas", Georgia, serif' },
	playfair: { label: "Playfair Display", stack: '"Playfair Display", Georgia, serif' },
	nunito: { label: "Nunito", stack: `Nunito, ${SYSTEM_STACK}` },
	comicNeue: { label: "Comic Neue", stack: '"Comic Neue", "Comic Sans MS", sans-serif' },
	specialElite: { label: "Special Elite", stack: '"Special Elite", "Courier New", monospace' }
};

// The look of a Game with no Skin: the same values as :root in bingo.css.
export const DEFAULT_SKIN = Object.freeze({
	name: "Default",
	colors: Object.freeze({
		"green-dark": "#0b3320",
		green: "#15593a",
		text: "#ffffff",
		gold: "#f4c95d",
		paper: "#fffaf0",
		"paper-edge": "#d8c8a4",
		ink: "#2a1810",
		"free-square": "#fdeeb8",
		"tick-count": "#b3a184",
		sausage: "#d9472d",
		"sausage-dark": "#7d1d10",
		"button-text": "#ffffff",
		field: "#ffffff",
		error: "#b3261e"
	}),
	headingFont: "georgia",
	bodyFont: "system",
	garland: true
});

export const MAX_SKIN_NAME_LENGTH = 40;

const COLOR = /^#[0-9a-f]{6}$/;

// Whether data holds a whole Skin's look: every colour variable and no other, each "#rrggbb" in lower case, both fonts
// from FONTS and the garland flag. The name isn't checked, as a Game's Skin is shown without it.
export function validSkin(data) {
	if (!isPlainObject(data) || !isPlainObject(data.colors)) {
		return false;
	}
	const keys = Object.keys(data.colors);
	return keys.length === COLOR_VARIABLES.length
		&& COLOR_VARIABLES.every(({ name }) => typeof data.colors[name] === "string" && COLOR.test(data.colors[name]))
		&& Object.hasOwn(FONTS, data.headingFont) && Object.hasOwn(FONTS, data.bodyFont)
		&& typeof data.garland === "boolean";
}

// Whether a Game with this Skin has the garland. The default Skin has.
export function hasGarland(skin) {
	return validSkin(skin) ? skin.garland : DEFAULT_SKIN.garland;
}

// A plain copy of a Skin's values, for a Game's skin or a form, so later changes to the source don't reach it.
export function copySkin(skin) {
	return {
		name: skin.name,
		colors: { ...skin.colors },
		headingFont: skin.headingFont,
		bodyFont: skin.bodyFont,
		garland: skin.garland
	};
}

function isPlainObject(value) {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}
