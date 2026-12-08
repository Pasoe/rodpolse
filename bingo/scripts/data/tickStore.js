import { FREE_INDEX, tickedItemsOf } from "../domain/card.js";
import { readStorage } from "../util/storage.js";

// A Card's Ticks, which follow the Player's card in Firestore (see data/gameStore.js), so every device of the Account
// shows the same. Ticks are stored as Item texts, so editing the Item Pool drops Ticks on Items that are no longer on
// the Card. A card from another Round counts as no Ticks.
export function createTickStore(squares) {
	const ticked = new Set([FREE_INDEX]);
	const store = {
		ticked,
		isInstantBingo: false,
		get tickedItems() {
			return tickedItemsOf(squares, ticked);
		},
		// Takes the Ticks from the stored card, if it is from this Round.
		apply(card, round) {
			const items = card?.round === round && Array.isArray(card.items) ? card.items : [];
			ticked.clear();
			ticked.add(FREE_INDEX);
			squares.forEach((item, index) => {
				if (item !== null && items.includes(item)) {
					ticked.add(index);
				}
			});
			store.isInstantBingo = card?.round === round && card.instantBingo === true;
		},
		// Ticks or unticks a Square here at once, and returns the change to save: { item, isTicked }, or null for the
		// Free Square.
		toggle(index) {
			if (index === FREE_INDEX) {
				return null;
			}
			if (ticked.has(index)) {
				ticked.delete(index);
			} else {
				ticked.add(index);
			}
			return { item: squares[index], isTicked: ticked.has(index) };
		},
		toggleInstantBingo() {
			store.isInstantBingo = !store.isInstantBingo;
			return { instantBingo: store.isInstantBingo };
		},
		// The whole card to save, in the given Round.
		cardIn(round) {
			return { round, items: store.tickedItems, instantBingo: store.isInstantBingo };
		}
	};
	return store;
}

// Before Accounts, each device kept its Ticks in localStorage under bingo:<seed>|<player>, beside the Instant Bingo's
// Item, the Resets and the Round it had seen. Returns them as a card for the given Round, or null if there are none,
// or they are from another Round or from before a Reset the Player has had since.
export function readSavedCard(storageKey, round, resets, instantBingoItem) {
	if (Number(readStorage(`${storageKey}:round`)) !== round || (Number(readStorage(`${storageKey}:resets`)) || 0) < resets) {
		return null;
	}
	let items = [];
	try {
		items = JSON.parse(readStorage(storageKey)) || [];
	} catch {
		items = [];
	}
	const instantBingo = readStorage(`${storageKey}:instant-bingo`) === instantBingoItem;
	if (!Array.isArray(items) || (!items.length && !instantBingo)) {
		return null;
	}
	return { round, items: items.filter((item) => typeof item === "string").slice(0, 24), instantBingo };
}

export function forgetSavedCard(storageKey) {
	try {
		for (const suffix of ["", ":round", ":resets", ":instant-bingo"]) {
			localStorage.removeItem(`${storageKey}${suffix}`);
		}
	} catch {
		// Private browsing can block storage; there is nothing saved then either.
	}
}
