import { MILESTONES } from "./card.js";
import { normalizeInitials } from "./roster.js";

// The Leaderboard shows Ticks to Go only this close to the next Point; a Full Card is further off than a Line.
const MAX_SHOWN_TICKS_TO_GO = { line: 2, fullCard: 5 };

// Highest Score first; equal Scores rank by who reached them first. Players with the same Score and time share a rank.
// players maps initials to the Player data that Cards publish; Players of the roster missing from it rank with no
// Score.
export function rankPlayers(roster, players) {
	const standings = roster.map(normalizeInitials).map((initials) => {
		const data = players.get(initials);
		const score = data?.score ?? 0;
		const reachedAt = data?.reachedAt?.[score];
		const isInstantBingo = data?.instantBingo === true;
		return {
			initials,
			score,
			isInstantBingo,
			milestoneCount: score - (isInstantBingo ? 1 : 0),
			ticksToGo: data?.ticksToGo ?? null,
			time: reachedAt ?? Infinity
		};
	});
	standings.sort((a, b) => b.score - a.score || a.time - b.time || a.initials.localeCompare(b.initials));
	standings.forEach((standing, index) => {
		const above = standings[index - 1];
		standing.rank = above && above.score === standing.score && above.time === standing.time ? above.rank : index + 1;
	});
	return standings;
}

// How many Players have Ticked each Item, by Item text. Every Player of the roster found in players counts, the
// Card's own Player too.
export function countTicks(roster, players) {
	const counts = new Map();
	for (const initials of roster.map(normalizeInitials)) {
		for (const item of new Set(players.get(initials)?.ticked)) {
			counts.set(item, (counts.get(item) ?? 0) + 1);
		}
	}
	return counts;
}

// Empty when the Player's Card is too far off its next Milestone to show.
export function progressText(standing) {
	const next = MILESTONES[standing.milestoneCount];
	if (!next) {
		return `${MILESTONES[MILESTONES.length - 1].label}!`;
	}
	const maxShownTicksToGo = next === MILESTONES[MILESTONES.length - 1] ? MAX_SHOWN_TICKS_TO_GO.fullCard : MAX_SHOWN_TICKS_TO_GO.line;
	return standing.ticksToGo === null || standing.ticksToGo > maxShownTicksToGo ? "" : `${standing.ticksToGo} away from ${next.label}`;
}
