import { signIn } from "./auth.js";
import { loadJson } from "./files.js";

const FIREBASE_SDK = "https://www.gstatic.com/firebasejs/13.4.0/";
let connection = null;

// Connects once per page, however many parts of the page use Firestore, and signs the device in first, so every
// request carries its uid.
export function connectFirestore() {
	connection = connection || Promise.all([
		loadJson("firebase-config.json"),
		import(`${FIREBASE_SDK}firebase-app.js`),
		import(`${FIREBASE_SDK}firebase-auth.js`),
		import(`${FIREBASE_SDK}firebase-firestore.js`)
	]).then(async ([config, { initializeApp }, auth, firestore]) => {
		const app = initializeApp(config);
		const uid = await signIn(auth, app);
		return { firestore, db: firestore.getFirestore(app), uid };
	});
	return connection;
}
