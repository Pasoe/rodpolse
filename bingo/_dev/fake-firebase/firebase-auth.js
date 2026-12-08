// Fake of the slice of firebase-auth.js that bingo uses, for local testing (see bingo/_docs/testing.md).
// Anonymous sign-in gives each browser origin one stable uid, kept in localStorage under "fake-auth-uid". Set that key
// to another value and reload to act as another device.
const KEY = "fake-auth-uid";
const auth = { currentUser: null };

export function getAuth() {
	return auth;
}

auth.authStateReady = async () => {
	const uid = localStorage.getItem(KEY);
	auth.currentUser = uid ? { uid, isAnonymous: true } : null;
};

export async function signInAnonymously(target) {
	await target.authStateReady();
	if (!target.currentUser) {
		const uid = `fake-${crypto.randomUUID()}`;
		localStorage.setItem(KEY, uid);
		target.currentUser = { uid, isAnonymous: true };
	}
	return { user: target.currentUser };
}
