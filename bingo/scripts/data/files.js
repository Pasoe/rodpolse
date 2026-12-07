import { baseUrl } from "../baseUrl.js";

export async function loadJson(fileName) {
	const response = await fetch(new URL(fileName, baseUrl), { cache: "no-cache" });
	if (!response.ok) {
		throw new Error(`Could not load ${fileName}.`);
	}
	return response.json();
}
