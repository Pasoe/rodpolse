import { loadJson } from "../data/files.js";
import { readStorage } from "../util/storage.js";
import { app, element } from "./dom.js";

// The Password unlocks the game and the Boss Password unlocks the Boss page. Prefixes must match set-password.ps1.
export const LOCKS = {
	player: { label: "Password", hashKey: "passwordHash", prefix: "bingo-password|", storageKey: "bingo:password", isOpenWithoutHash: true },
	boss: { label: "Boss Password", hashKey: "bossPasswordHash", prefix: "bingo-boss-password|", storageKey: "bingo:boss-password", isOpenWithoutHash: false }
};

// Hides the page until the lock's password is entered. A device remembers the password's hash, so it only asks again
// after a new hash is deployed in game.json. Without a passwordHash the game is open, but the Boss page stays locked.
export async function unlock(lock) {
	const content = [...app.childNodes];
	app.replaceChildren();
	const passwordHash = (await loadJson("game.json"))[lock.hashKey];
	if (!passwordHash && !lock.isOpenWithoutHash) {
		throw new Error(`There is no ${lock.label} yet.`);
	}
	if (passwordHash && readStorage(lock.storageKey) !== passwordHash) {
		await askPassword(lock, passwordHash);
	}
	app.replaceChildren(...content);
}

function askPassword(lock, passwordHash) {
	return new Promise((resolve) => {
		const form = element("form", "entry-form");
		const label = element("label", "", lock.label);
		label.htmlFor = "password";
		const input = element("input");
		Object.assign(input, { id: "password", name: "password", type: "password", autocomplete: "current-password", required: true });
		const error = element("p", "error");
		error.setAttribute("role", "alert");
		form.append(label, input, element("button", "", "Unlock"), error);
		const gate = element("div", "gate");
		gate.append(form);
		app.replaceChildren(gate);
		input.focus();

		form.addEventListener("submit", async (event) => {
			event.preventDefault();
			if ((await hashPassword(lock.prefix, input.value)) === passwordHash) {
				try {
					localStorage.setItem(lock.storageKey, passwordHash);
				} catch {
					// Private browsing can block storage; the device then asks again on the next page.
				}
				resolve();
			} else {
				error.textContent = "Wrong password.";
				input.select();
			}
		});
	});
}

async function hashPassword(prefix, password) {
	const bytes = new TextEncoder().encode(prefix + password.trim());
	const hash = await crypto.subtle.digest("SHA-256", bytes);
	return [...new Uint8Array(hash)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}
