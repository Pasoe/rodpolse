// Signs this device in anonymously and silently, which gives it the uid that firestore.rules check. Firebase keeps the
// sign-in in the browser, so a device keeps its uid across reloads. sdk is the loaded firebase-auth.js.
export async function signIn(sdk, app) {
	const auth = sdk.getAuth(app);
	await auth.authStateReady();
	const user = auth.currentUser ?? (await sdk.signInAnonymously(auth)).user;
	return user.uid;
}
