import { loadJson } from "./files.js";

const FIREBASE_SDK = "https://www.gstatic.com/firebasejs/13.4.0/";
let connection = null;

// Connects once per page, however many parts of the page use Firestore.
export function connectFirestore() {
	connection = connection || Promise.all([
		loadJson("firebase-config.json"),
		import(`${FIREBASE_SDK}firebase-app.js`),
		import(`${FIREBASE_SDK}firebase-firestore.js`)
	]).then(([config, { initializeApp }, firestore]) => ({ firestore, db: firestore.getFirestore(initializeApp(config)) }));
	return connection;
}
