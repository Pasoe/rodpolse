import { FREE_INDEX, tickedItemsOf } from "../domain/card.js";
import { readStorage } from "../util/storage.js";

// Ticks are saved as Item texts, so editing the Item Pool drops Ticks on Items that are no longer on the Card.
// The Instant Bingo's Tick is saved as its Item text too, so editing the Instant Bingo Pool can drop it the same way.
// Next to them the device saves how many Resets and which Round it has seen, so it notices a new Reset by the Boss or
// a new Round. Ticks saved before Rounds existed count as Round 0.
export function createTickStore(storageKey, squares, instantBingoItem) {
	const resetsKey = `${storageKey}:resets`;
	const roundKey = `${storageKey}:round`;
	const instantBingoKey = `${storageKey}:instant-bingo`;
	const ticked = new Set([FREE_INDEX]);
	let savedItems = [];
	try {
		savedItems = JSON.parse(localStorage.getItem(storageKey)) || [];
	} catch {
		savedItems = [];
	}
	squares.forEach((item, index) => {
		if (item !== null && savedItems.includes(item)) {
			ticked.add(index);
		}
	});

	function save() {
		try {
			localStorage.setItem(storageKey, JSON.stringify(store.tickedItems));
			localStorage.setItem(instantBingoKey, store.isInstantBingo ? instantBingoItem : "");
			localStorage.setItem(resetsKey, String(store.resets));
			localStorage.setItem(roundKey, String(store.round));
		} catch {
			// Private browsing can block storage; the Card still works until the page is closed.
		}
	}

	const store = {
		ticked,
		isInstantBingo: readStorage(instantBingoKey) === instantBingoItem,
		resets: Number(readStorage(resetsKey)) || 0,
		round: Number(readStorage(roundKey)) || 0,
		get tickedItems() {
			return tickedItemsOf(squares, ticked);
		},
		toggle(index) {
			if (index === FREE_INDEX) {
				return;
			}
			if (ticked.has(index)) {
				ticked.delete(index);
			} else {
				ticked.add(index);
			}
			save();
		},
		toggleInstantBingo() {
			store.isInstantBingo = !store.isInstantBingo;
			save();
		},
		reset({ round, resets }) {
			ticked.clear();
			ticked.add(FREE_INDEX);
			store.isInstantBingo = false;
			store.resets = resets;
			store.round = round;
			save();
		}
	};
	return store;
}
