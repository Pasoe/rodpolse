// Fake of the slice of firebase-firestore.js that bingo uses, for local testing (see bingo/_docs/testing.md).
// The data lives in localStorage under "fake-firestore", so it survives reloads and is shared by the tabs of one origin.
// It follows Firestore's write semantics but does not enforce firestore.rules.
const KEY = "fake-firestore";
const listeners = new Set();

export class Timestamp {
	constructor(ms) {
		this.ms = ms;
	}
	toMillis() {
		return this.ms;
	}
	static fromMillis(ms) {
		return new Timestamp(ms);
	}
}
const DELETE = { sentinel: "delete" };
const SERVER_TIME = { sentinel: "serverTimestamp" };

const load = () => JSON.parse(localStorage.getItem(KEY) || "{}", (key, value) => (value && value.__ts !== undefined ? new Timestamp(value.__ts) : value));
const save = (store) => localStorage.setItem(KEY, JSON.stringify(store, (key, value) => (value instanceof Timestamp ? { __ts: value.ms } : value)));
const isMap = (value) => value && typeof value === "object" && !Array.isArray(value) && !(value instanceof Timestamp);

function resolve(value, existing) {
	if (value === SERVER_TIME) {
		return new Timestamp(Date.now());
	}
	if (value && value.sentinel === "increment") {
		return (typeof existing === "number" ? existing : 0) + value.by;
	}
	if (value && value.sentinel === "arrayUnion") {
		const list = Array.isArray(existing) ? [...existing] : [];
		return [...list, ...value.items.filter((item) => !list.includes(item))];
	}
	if (value && value.sentinel === "arrayRemove") {
		return Array.isArray(existing) ? existing.filter((item) => !value.items.includes(item)) : [];
	}
	return value;
}

// merge: true merges nested maps key by key, as Firestore does.
function deepMerge(target, data) {
	for (const [key, value] of Object.entries(data)) {
		if (value === DELETE) {
			delete target[key];
		} else if (isMap(value) && !value.sentinel) {
			target[key] = deepMerge(isMap(target[key]) ? { ...target[key] } : {}, value);
		} else {
			target[key] = resolve(value, target[key]);
		}
	}
	return target;
}

function apply(store, ref, data, options = {}) {
	const existing = store[ref.path] ? { ...store[ref.path] } : {};
	let next;
	if (options.merge) {
		next = deepMerge(existing, data);
	} else if (options.mergeFields) {
		next = existing;
		for (const field of options.mergeFields) {
			next[field] = isMap(data[field]) ? deepMerge({}, data[field]) : resolve(data[field], existing[field]);
		}
	} else {
		next = deepMerge({}, data);
	}
	store[ref.path] = next;
}

// update() fails on a missing document and replaces each field whole, maps included, as Firestore does. A dotted key
// such as "card.items" sets that field inside the map.
function applyUpdate(store, ref, data) {
	if (!(ref.path in store)) {
		throw new Error(`No document to update: ${ref.path}`);
	}
	const next = clone(store[ref.path]);
	for (const [path, value] of Object.entries(data)) {
		const keys = path.split(".");
		const key = keys.pop();
		let target = next;
		for (const part of keys) {
			target[part] = isMap(target[part]) ? target[part] : {};
			target = target[part];
		}
		if (value === DELETE) {
			delete target[key];
		} else {
			target[key] = isMap(value) && !value.sentinel ? deepMerge({}, value) : resolve(value, target[key]);
		}
	}
	store[ref.path] = next;
}

function snapshotOf(store, ref) {
	return { id: ref.id, ref: refOf(ref.path), exists: () => ref.path in store, data: () => store[ref.path] && clone(store[ref.path]) };
}

// A document reference with its parents, so ref.parent.parent is the document a subcollection belongs to.
function refOf(path) {
	const segments = path.split("/");
	const collectionPath = segments.slice(0, -1).join("/");
	const parentDoc = segments.length > 2 ? refOf(segments.slice(0, -2).join("/")) : null;
	return { type: "doc", path, id: segments.at(-1), parent: { type: "collection", path: collectionPath, id: segments.at(-2), parent: parentDoc } };
}

function clone(value) {
	if (value instanceof Timestamp) {
		return new Timestamp(value.ms);
	}
	if (Array.isArray(value)) {
		return value.map(clone);
	}
	if (value && typeof value === "object") {
		return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, clone(item)]));
	}
	return value;
}

const notify = () => setTimeout(() => listeners.forEach((listener) => listener()), 0);
window.addEventListener("storage", (event) => event.key === KEY && notify());

export function getFirestore() {
	return { type: "db" };
}

// doc(collection) without a path gets a new random ID, as in Firestore.
export function doc(parent, ...segments) {
	if (parent.type === "collection" && !segments.length) {
		segments = [autoId()];
	}
	const path = parent.type === "db" ? segments.join("/") : `${parent.path}/${segments.join("/")}`;
	return { type: "doc", path, id: path.split("/").pop() };
}

function autoId() {
	const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
	return Array.from(crypto.getRandomValues(new Uint8Array(20)), (byte) => chars[byte % chars.length]).join("");
}

export function collection(parent, ...segments) {
	const path = parent.type === "db" ? segments.join("/") : `${parent.path}/${segments.join("/")}`;
	return { type: "collection", path };
}

// Every collection with this ID, wherever it is nested.
export function collectionGroup(db, id) {
	return { type: "collectionGroup", id };
}

// Queries support where() with "==" and "in", and orderBy(), which leaves out documents without the field, as Firestore
// does. Firestore also needs a composite index for some queries, and a collection-group index for where() on a
// collection group; the fake doesn't.
export function query(ref, ...constraints) {
	return { ...ref, constraints: [...(ref.constraints ?? []), ...constraints] };
}

export function where(field, op, value) {
	if (op !== "==" && op !== "in") {
		throw new Error(`The fake Firestore doesn't support where(…, "${op}", …).`);
	}
	return { kind: "where", field, op, value };
}

export function orderBy(field, direction = "asc") {
	return { kind: "orderBy", field, direction };
}

function queryDocs(store, ref) {
	const isInQuery = ref.type === "collectionGroup"
		? (path) => path.split("/").at(-2) === ref.id
		: (path) => path.startsWith(`${ref.path}/`) && !path.slice(ref.path.length + 1).includes("/");
	let docs = Object.keys(store)
		.filter(isInQuery)
		.sort()
		.map((path) => ({ path, data: store[path] }));
	for (const constraint of ref.constraints ?? []) {
		if (constraint.kind === "where") {
			const { field, op, value } = constraint;
			docs = docs.filter(({ data }) => (op === "==" ? data[field] === value : value.includes(data[field])));
		}
	}
	const orders = (ref.constraints ?? []).filter((constraint) => constraint.kind === "orderBy");
	for (const { field } of orders) {
		docs = docs.filter(({ data }) => field in data);
	}
	const comparable = (value) => (value instanceof Timestamp ? value.ms : value);
	docs.sort((a, b) => {
		for (const { field, direction } of orders) {
			const [x, y] = [comparable(a.data[field]), comparable(b.data[field])];
			if (x !== y) {
				return (x < y ? -1 : 1) * (direction === "desc" ? -1 : 1);
			}
		}
		return 0;
	});
	return docs.map(({ path, data }) => ({ id: path.split("/").at(-1), ref: refOf(path), exists: () => true, data: () => clone(data) }));
}

export function serverTimestamp() {
	return SERVER_TIME;
}

export function deleteField() {
	return DELETE;
}

export function increment(by) {
	return { sentinel: "increment", by };
}

export function arrayUnion(...items) {
	return { sentinel: "arrayUnion", items };
}

export function arrayRemove(...items) {
	return { sentinel: "arrayRemove", items };
}

export function onSnapshot(ref, next, error) {
	const emit = () => {
		try {
			const store = load();
			if (ref.type === "doc") {
				next(snapshotOf(store, ref));
				return;
			}
			next({ docs: queryDocs(store, ref) });
		} catch (failure) {
			error?.(failure);
		}
	};
	listeners.add(emit);
	setTimeout(emit, 0);
	return () => listeners.delete(emit);
}

export async function getDoc(ref) {
	return snapshotOf(load(), ref);
}

export async function getDocs(ref) {
	return { docs: queryDocs(load(), ref) };
}

export async function setDoc(ref, data, options) {
	const store = load();
	apply(store, ref, data, options);
	save(store);
	notify();
}

export async function updateDoc(ref, data) {
	const store = load();
	applyUpdate(store, ref, data);
	save(store);
	notify();
}

export async function deleteDoc(ref) {
	const store = load();
	delete store[ref.path];
	save(store);
	notify();
}

// Writes are collected and applied together, so a failing one leaves the data untouched.
function collectWrites(writer) {
	const writes = [];
	writer.set = (ref, data, options) => {
		writes.push((store) => apply(store, ref, data, options));
		return writer;
	};
	writer.update = (ref, data) => {
		writes.push((store) => applyUpdate(store, ref, data));
		return writer;
	};
	return () => {
		const store = load();
		writes.forEach((write) => write(store));
		save(store);
		notify();
	};
}

export function writeBatch() {
	const batch = {};
	const commit = collectWrites(batch);
	batch.commit = async () => commit();
	return batch;
}

// Runs once: no other client can change the data between the transaction's reads and its writes here.
export async function runTransaction(db, updateFunction) {
	const transaction = { get: async (ref) => snapshotOf(load(), ref) };
	const commit = collectWrites(transaction);
	const result = await updateFunction(transaction);
	commit();
	return result;
}
