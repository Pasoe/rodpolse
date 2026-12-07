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

export function doc(parent, ...segments) {
	const path = parent.type === "db" ? segments.join("/") : `${parent.path}/${segments.join("/")}`;
	return { type: "doc", path, id: path.split("/").pop() };
}

export function collection(parent, name) {
	return { type: "collection", path: `${parent.path}/${name}` };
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

export function onSnapshot(ref, next, error) {
	const emit = () => {
		try {
			const store = load();
			if (ref.type === "doc") {
				next({ id: ref.id, exists: () => ref.path in store, data: () => store[ref.path] && clone(store[ref.path]) });
				return;
			}
			const prefix = `${ref.path}/`;
			const docs = Object.keys(store)
				.filter((path) => path.startsWith(prefix) && !path.slice(prefix.length).includes("/"))
				.sort()
				.map((path) => ({ id: path.slice(prefix.length), data: () => clone(store[path]) }));
			next({ docs });
		} catch (failure) {
			error?.(failure);
		}
	};
	listeners.add(emit);
	setTimeout(emit, 0);
	return () => listeners.delete(emit);
}

export async function setDoc(ref, data, options) {
	const store = load();
	apply(store, ref, data, options);
	save(store);
	notify();
}

export function writeBatch() {
	const writes = [];
	return {
		set(ref, data, options) {
			writes.push([ref, data, options]);
		},
		async commit() {
			const store = load();
			writes.forEach(([ref, data, options]) => apply(store, ref, data, options));
			save(store);
			notify();
		}
	};
}
