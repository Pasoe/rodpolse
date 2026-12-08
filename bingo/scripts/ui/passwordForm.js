import { app, element } from "./dom.js";

// Shows a form asking for a password until tryPassword(password) resolves to true. The rules check the password, so
// tryPassword writes it to Firestore; hint says what to do when it keeps failing.
export function askPassword(label, tryPassword, hint) {
	return new Promise((resolve) => {
		const form = element("form", "entry-form");
		const labelElement = element("label", "", label);
		labelElement.htmlFor = "password";
		const input = element("input");
		Object.assign(input, { id: "password", name: "password", type: "password", autocomplete: "current-password", required: true });
		const button = element("button", "", "Unlock");
		const error = element("p", "error");
		error.setAttribute("role", "alert");
		form.append(labelElement, input, button, error);
		const gate = element("div", "gate");
		gate.append(form);
		app.replaceChildren(gate);
		input.focus();

		form.addEventListener("submit", async (event) => {
			event.preventDefault();
			button.disabled = true;
			error.textContent = "";
			try {
				if (await tryPassword(input.value)) {
					resolve();
					return;
				}
				error.textContent = `Wrong password. ${hint}`;
				input.select();
			} catch (failure) {
				error.textContent = failure.message;
			} finally {
				button.disabled = false;
			}
		});
	});
}
