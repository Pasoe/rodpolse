// Fake of the slice of firebase-auth.js that bingo uses, for local testing (see bingo/_docs/testing.md).
// The signed-in user is kept in localStorage under "fake-auth-uid" (the uid) and "fake-auth-email" (missing for an
// anonymous user), and the Accounts under "fake-auth-accounts" as { email: { uid, password } }, so every tab of the
// origin shares them. Sign out to act as another Account; set "fake-auth-uid" alone to act as an anonymous device from
// before Accounts.
const UID = "fake-auth-uid";
const EMAIL = "fake-auth-email";
const ACCOUNTS = "fake-auth-accounts";
const auth = { currentUser: null };

const accounts = () => JSON.parse(localStorage.getItem(ACCOUNTS) || "{}");
const fail = (code) => Object.assign(new Error(`Firebase: Error (${code}).`), { code });

function userOf(uid, email) {
	return { uid, email: email ?? null, isAnonymous: !email, getIdToken: async () => `fake-token-${uid}` };
}

function setUser(uid, email) {
	localStorage.setItem(UID, uid);
	if (email) {
		localStorage.setItem(EMAIL, email);
	} else {
		localStorage.removeItem(EMAIL);
	}
	auth.currentUser = userOf(uid, email);
	return { user: auth.currentUser };
}

function addAccount(email, password, uid) {
	const all = accounts();
	if (email in all) {
		throw fail("auth/email-already-in-use");
	}
	if (String(password).length < 6) {
		throw fail("auth/weak-password");
	}
	all[email] = { uid, password };
	localStorage.setItem(ACCOUNTS, JSON.stringify(all));
	return setUser(uid, email);
}

export function getAuth() {
	return auth;
}

auth.authStateReady = async () => {
	const uid = localStorage.getItem(UID);
	auth.currentUser = uid ? userOf(uid, localStorage.getItem(EMAIL)) : null;
};

export async function signInAnonymously(target) {
	await target.authStateReady();
	return target.currentUser ? { user: target.currentUser } : setUser(`fake-${crypto.randomUUID()}`, null);
}

export async function createUserWithEmailAndPassword(target, email, password) {
	return addAccount(email, password, `fake-${crypto.randomUUID()}`);
}

export async function signInWithEmailAndPassword(target, email, password) {
	const account = accounts()[email];
	if (!account || account.password !== password) {
		throw fail("auth/invalid-credential");
	}
	return setUser(account.uid, email);
}

export const EmailAuthProvider = {
	credential: (email, password) => ({ email, password })
};

// Turns the anonymous user into the Account, keeping its uid.
export async function linkWithCredential(user, credential) {
	return addAccount(credential.email, credential.password, user.uid);
}

export async function signOut() {
	localStorage.removeItem(UID);
	localStorage.removeItem(EMAIL);
	auth.currentUser = null;
}