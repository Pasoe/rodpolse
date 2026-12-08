import { copySkin, validSkin } from "../domain/skin.js";
import { connectFirestore } from "./firebase.js";
import { toMillis } from "./gameStore.js";

// The Skins pool: the shared collection skins/<skinId>, auto-ID, holding { name, colors, headingFont, bodyFont,
// garland, createdBy, createdAt, updatedAt } (see domain/skin.js for the look). Any Account saves one and its uid owns
// it: only the owner saves over or deletes it, and the Big Boss deletes any.
// Skins are handed out as { id, name, colors, headingFont, bodyFont, garland, createdBy, createdAt, updatedAt }, with
// times in milliseconds.
export async function connectSkins() {
	const { firestore, db, uid } = await connectFirestore();
	const skins = firestore.collection(db, "skins");
	const look = (skin) => copySkin({ ...skin, name: skin.name.trim() });

	return {
		// The signed-in Account's uid, to tell its own Skins.
		uid,

		// Every Skin, newest first. One that doesn't validate is left out.
		async list() {
			const snapshot = await firestore.getDocs(firestore.query(skins, firestore.orderBy("createdAt", "desc")));
			return snapshot.docs
				.map((skinSnapshot) => toSkin(skinSnapshot.id, skinSnapshot.data({ serverTimestamps: "estimate" })))
				.filter((skin) => validSkin(skin) && typeof skin.name === "string");
		},

		// Saves a new Skin owned by this Account. Resolves to its ID.
		async save(skin) {
			const skinDoc = firestore.doc(skins);
			await firestore.setDoc(skinDoc, {
				...look(skin),
				createdBy: uid,
				createdAt: firestore.serverTimestamp(),
				updatedAt: firestore.serverTimestamp()
			});
			return skinDoc.id;
		},

		// Saves over one of this Account's Skins.
		edit(id, skin) {
			return firestore.updateDoc(firestore.doc(skins, id), { ...look(skin), updatedAt: firestore.serverTimestamp() });
		},

		delete(id) {
			return firestore.deleteDoc(firestore.doc(skins, id));
		}
	};
}

function toSkin(id, data) {
	return {
		id,
		name: data.name,
		colors: data.colors,
		headingFont: data.headingFont,
		bodyFont: data.bodyFont,
		garland: data.garland,
		createdBy: data.createdBy ?? null,
		createdAt: toMillis(data.createdAt),
		updatedAt: toMillis(data.updatedAt)
	};
}
