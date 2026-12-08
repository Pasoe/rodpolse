import { createAccount, currentAccount, signInToAccount } from "./auth.js";
import { loadJson } from "./files.js";

const FIREBASE_SDK = "https://www.gstatic.com/firebasejs/13.4.0/";
let connection = null;
let auth = null;
let authSdk = null;
let askForAccount = null;

// Sets how the page asks for an Account when there is none: given { signIn, createAccount }, each taking a name and a
// password, it resolves once one of them succeeds. main.js sets the sign-in screen, so the data layer shows no UI.
export function setAccountPrompt(prompt) {
	askForAccount = prompt;
}

// Connects once per page, however many parts of the page use Firestore, and waits for an Account first, so every
// request carries its uid and the rules let it through. Resolves to { firestore, db, uid, name }.
export function connectFirestore() {
	connection = connection || Promise.all([
		loadJson("firebase-config.json"),
		import(`${FIREBASE_SDK}firebase-app.js`),
		import(`${FIREBASE_SDK}firebase-auth.js`),
		import(`${FIREBASE_SDK}firebase-firestore.js`)
	]).then(async ([config, { initializeApp }, sdk, firestore]) => {
		const app = initializeApp(config);
		authSdk = sdk;
		auth = sdk.getAuth(app);
		const db = firestore.getFirestore(app);
		const account = await currentAccount(auth) ?? await askForAccount({
			signIn: (name, password) => signInToAccount(sdk, auth, name, password),
			createAccount: (name, password) => createAccount(sdk, auth, name, password)
		});
		await saveUser(firestore, db, account);
		return { firestore, db, uid: account.uid, name: account.name };
	});
	return connection;
}

// Signs the Account out and reloads, which brings the sign-in screen back.
export async function signOut() {
	if (auth) {
		await authSdk.signOut(auth);
	}
	location.reload();
}

// users/{uid} holds the Account's name, so Boss pages can show names. It is written once, on the first connection,
// including for Accounts made before it existed.
async function saveUser(firestore, db, { uid, name }) {
	const ref = firestore.doc(db, "users", uid);
	if (!(await firestore.getDoc(ref)).exists()) {
		await firestore.setDoc(ref, { name, createdAt: firestore.serverTimestamp() });
	}
}
