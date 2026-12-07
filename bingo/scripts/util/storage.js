export function readStorage(key) {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}
