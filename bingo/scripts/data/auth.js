import { emailToName, isValidName, nameToEmail, normalizeName } from "../domain/account.js";

// Accounts are Firebase Auth email/password users (see domain/account.js). sdk is the loaded firebase-auth.js.
// Firebase keeps the sign-in in the browser, so an Account stays signed in across reloads.

// The signed-in Account as { uid, name }, or null if there is none: signed out, or only signed in anonymously, as
// every device was before Accounts.
export async function currentAccount(auth) {
	await auth.authStateReady();
	const user = auth.currentUser;
	const name = user && !user.isAnonymous ? emailToName(user.email) : null;
	return name ? { uid: user.uid, name } : null;
}

// Creates an Account. A device still signed in anonymously links its anonymous user to it, so the Account keeps its
// uid, and with it the device's Cards, Boss unlocks and Games. Resolves to { uid, name }.
export async function createAccount(sdk, auth, typedName, password) {
	const name = checkName(typedName);
	const email = nameToEmail(name);
	try {
		const current = auth.currentUser;
		const { user } = current?.isAnonymous
			? await sdk.linkWithCredential(current, sdk.EmailAuthProvider.credential(email, password))
			: await sdk.createUserWithEmailAndPassword(auth, email, password);
		// The rules read the name from the token's email, so it must reach them at once.
		await user.getIdToken(true);
		return { uid: user.uid, name };
	} catch (error) {
		throw new Error(errorText(error));
	}
}

// Signs in to an existing Account. An anonymous user left on the device is dropped, and its Cards stay with its uid.
export async function signInToAccount(sdk, auth, typedName, password) {
	const name = checkName(typedName);
	try {
		const { user } = await sdk.signInWithEmailAndPassword(auth, nameToEmail(name), password);
		return { uid: user.uid, name };
	} catch (error) {
		throw new Error(errorText(error));
	}
}

function checkName(typedName) {
	const name = normalizeName(typedName);
	if (!isValidName(name)) {
		throw new Error("A name can only hold the letters a–z, digits and \"-\", up to 24 of them.");
	}
	return name;
}

// What went wrong, in words that name only the Account. Firebase's own messages hold the email, which is never shown.
function errorText(error) {
	console.error(`Sign-in failed: ${error?.code}`);
	switch (error?.code) {
		case "auth/email-already-in-use":
		case "auth/credential-already-in-use":
			return "That name is taken.";
		case "auth/invalid-credential":
		case "auth/invalid-login-credentials":
		case "auth/wrong-password":
		case "auth/user-not-found":
		case "auth/invalid-email":
		case "auth/missing-password":
			return "Wrong name or password.";
		case "auth/weak-password":
			return "Passwords need at least 6 characters.";
		case "auth/too-many-requests":
			return "Too many attempts, try again later.";
		case "auth/network-request-failed":
			return "No connection. Check the network and try again.";
		default:
			return "Something went wrong. Try again.";
	}
}
