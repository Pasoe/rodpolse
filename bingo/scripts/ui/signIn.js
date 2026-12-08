import { MAX_NAME_LENGTH } from "../domain/account.js";
import { app, element } from "./dom.js";

// The sign-in screen, shown in place of the page until there is an Account: a name and password, and buttons to sign
// in or create an Account. signIn and createAccount take the name and password, and reject with a message to show.
// Resolves to what the one that succeeded resolves to.
export function showSignIn({ signIn, createAccount }) {
	return new Promise((resolve) => {
		document.title = "Bingo – Sign in";
		document.body.classList.add("entry");
		const form = element("form", "entry-form sign-in");
		const nameLabel = element("label", "", "Name");
		nameLabel.htmlFor = "account-name";
		const name = element("input");
		Object.assign(name, {
			id: "account-name", name: "username", autocomplete: "username", autocapitalize: "none", spellcheck: false,
			required: true, maxLength: MAX_NAME_LENGTH
		});
		const passwordLabel = element("label", "", "Password");
		passwordLabel.htmlFor = "account-password";
		const password = element("input");
		Object.assign(password, { id: "account-password", name: "password", type: "password", autocomplete: "current-password", required: true });
		const signInButton = element("button", "", "Sign in");
		const createButton = element("button", "secondary", "Create account");
		const error = element("p", "error");
		error.setAttribute("role", "alert");
		form.append(nameLabel, name, passwordLabel, password, signInButton, createButton, error);
		const hint = element("p", "sign-in-hint",
			"Same name and password on every device, and you get the same Cards. New here? Pick a name and password, then Create account.");
		const gate = element("div", "gate");
		gate.append(element("h1", "title", "Bingo"), form, hint);
		app.replaceChildren(gate);
		name.focus();

		// Enter and the Sign in button sign in; Create account is its own button.
		let action = signIn;
		signInButton.addEventListener("click", () => {
			action = signIn;
			password.autocomplete = "current-password";
		});
		createButton.addEventListener("click", () => {
			action = createAccount;
			password.autocomplete = "new-password";
		});
		form.addEventListener("submit", async (event) => {
			event.preventDefault();
			const chosen = event.submitter === createButton ? createAccount : action;
			action = signIn;
			signInButton.disabled = true;
			createButton.disabled = true;
			error.textContent = "";
			try {
				resolve(await chosen(name.value, password.value));
			} catch (failure) {
				error.textContent = failure.message;
				signInButton.disabled = false;
				createButton.disabled = false;
			}
		});
	});
}
