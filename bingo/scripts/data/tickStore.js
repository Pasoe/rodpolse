import { FREE_INDEX, tickedItemsOf } from "../domain/card.js";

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
