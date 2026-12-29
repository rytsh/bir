export interface Match {
  id: string;
  round: number;
  matchInRound: number;
  p1: string | null;
  p2: string | null;
  score1: number | null;
  score2: number | null;
  winner: string | null;
}

export const createMatch = (id: string, round: number, matchInRound: number, p1: string | null = null, p2: string | null = null): Match => ({
  id, round, matchInRound, p1, p2, score1: null, score2: null, winner: null,
});

/** Single-elimination bracket. Byes are spread out, and every first-round match has at least one player. */
export function createBracket(players: string[]): Match[] {
  const size = 2 ** Math.ceil(Math.log2(Math.max(2, players.length)));
  const count = size / 2;
  const byes = size - players.length;
  const byeMatches = new Set(Array.from({ length: byes }, (_, index) => Math.floor((index * count) / byes)));
  const queue = [...players];
  const matches: Match[] = [];
  for (let round = 1, inRound = count; inRound >= 1; round++, inRound /= 2) {
    for (let index = 0; index < inRound; index++) {
      const match = createMatch(`r${round}-m${index}`, round, index);
      if (round === 1) {
        match.p1 = queue.shift() ?? null;
        match.p2 = byeMatches.has(index) ? null : queue.shift() ?? null;
        if (!match.p2) match.winner = match.p1;
      }
      matches.push(match);
    }
  }
  advanceWinners(matches);
  return matches;
}

/** Moves winners to the next round. A match whose players changed loses its old result. */
export function advanceWinners(matches: Match[]): void {
  const find = (round: number, index: number): Match | undefined => matches.find((match) => match.round === round && match.matchInRound === index);
  for (const match of [...matches].sort((a, b) => a.round - b.round)) {
    if (match.round === 1) continue;
    const p1 = find(match.round - 1, match.matchInRound * 2)?.winner ?? null;
    const p2 = find(match.round - 1, match.matchInRound * 2 + 1)?.winner ?? null;
    if (p1 === match.p1 && p2 === match.p2) continue;
    Object.assign(match, { p1, p2, score1: null, score2: null, winner: null });
  }
}
