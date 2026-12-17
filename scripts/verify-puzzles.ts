import { DAILY_PUZZLES, STORY_WEEKS } from '../src/data/puzzles';
import { findForcedMate, validateSetupPosition } from '../src/engine/budgetSolver';
import { PIECE_COSTS, type PlaceablePieceType, type Puzzle } from '../src/types/chess';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['1', '2', '3', '4', '5', '4', '3', '2'];
const ALL_SQUARES = FILES.flatMap((f) => ['1', '2', '3', '4', '5', '6', '7', '8'].map((r) => `${f}${r}`));

function dist(a: string, b: string): number {
  return Math.max(
    Math.abs(a.charCodeAt(0) - b.charCodeAt(0)),
    Math.abs(Number(a[1]) - Number(b[1]))
  );
}

function computeFastOptimal(puzzle: Puzzle): { cost: number; desc: string } | null {
  const occ = new Set([
    ...puzzle.fixedPieces.map((p) => p.square),
    ...(puzzle.forbiddenSquares ?? []),
  ]);
  const free = ALL_SQUARES.filter((s) => !occ.has(s));
  const bKing = puzzle.fixedPieces.find((p) => p.type === 'k' && p.color === 'b')!.square;

  const types: PlaceablePieceType[] = ['p', 'n', 'b', 'r', 'q'];
  let best1: { cost: number; desc: string } | null = null;

  for (const t of types) {
    if (best1 && PIECE_COSTS[t] >= best1.cost) continue;
    for (const sq of free) {
      if (t === 'p' && (sq[1] === '1' || sq[1] === '7' || sq[1] === '8')) continue;
      // Pruning: pawns and knights must be within distance 4 of black king to mate in 2
      if ((t === 'p' || t === 'n') && dist(sq, bKing) > 4) continue;
      const val = validateSetupPosition(
        puzzle.fixedPieces,
        [{ square: sq, type: t, color: 'w' }],
        puzzle.forbiddenSquares
      );
      if (val.valid && val.fen) {
        const res = findForcedMate(val.fen);
        if (res.hasMate) {
          best1 = { cost: PIECE_COSTS[t], desc: `${t}@${sq} (${res.firstMoveSan}, M${res.mateIn})` };
          break;
        }
      }
    }
  }

  if (best1 && best1.cost <= 3) return best1;

  // Check 2-piece combos near Black King (cost 2: p+p, cost 4: p+n, p+b)
  const near = free.filter((s) => dist(s, bKing) <= 3);
  const nearPawn = near.filter((s) => s[1] !== '1' && s[1] !== '7' && s[1] !== '8');

  const combos: Array<[PlaceablePieceType, PlaceablePieceType, number]> = [
    ['p', 'p', 2],
    ['p', 'n', 4],
    ['p', 'b', 4],
  ];

  for (const [t1, t2, cost] of combos) {
    if (best1 && cost >= best1.cost) continue;
    const sqs1 = t1 === 'p' ? nearPawn : near;
    const sqs2 = t2 === 'p' ? nearPawn : free.filter((s) => dist(s, bKing) <= 4);
    for (const s1 of sqs1) {
      for (const s2 of sqs2) {
        if (s1 === s2) continue;
        if (t1 === t2 && s1 > s2) continue;
        const val = validateSetupPosition(
          puzzle.fixedPieces,
          [
            { square: s1, type: t1, color: 'w' },
            { square: s2, type: t2, color: 'w' },
          ],
          puzzle.forbiddenSquares
        );
        if (val.valid && val.fen) {
          const res = findForcedMate(val.fen);
          if (res.hasMate) {
            return { cost, desc: `${t1}@${s1}+${t2}@${s2} (${res.firstMoveSan}, M${res.mateIn})` };
          }
        }
      }
    }
  }

  return best1;
}

void RANKS;
const allPuzzles = [...DAILY_PUZZLES, ...STORY_WEEKS.flatMap((w) => w.levels)];
for (const p of allPuzzles) {
  const best = computeFastOptimal(p);
  const tag = best && best.cost === p.optimalCost ? 'OK' : 'DIFF';
  console.log(`${tag} ${p.id} (decl=${p.optimalCost}, real=${best?.cost ?? 'NONE'}): ${best?.desc ?? ''}`);
}
