import { PUZZLES } from '../src/data/puzzles';
import { findForcedMate, validateSetupPosition } from '../src/engine/budgetSolver';
import type { BoardPiece, PlaceablePieceType } from '../src/types/chess';
import { PIECE_COSTS } from '../src/types/chess';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const RANKS = ['1', '2', '3', '4', '5', '6', '7', '8'];
const ALL_SQUARES = FILES.flatMap((f) => RANKS.map((r) => `${f}${r}`));
const PIECE_TYPES: PlaceablePieceType[] = ['p', 'n', 'b', 'r', 'q'];

function findMinCostForPuzzle(fixedPieces: BoardPiece[]): { cost: number; solution: string } | null {
  const occupied = new Set(fixedPieces.map((p) => p.square));
  const freeSquares = ALL_SQUARES.filter((s) => !occupied.has(s));

  // Try 1 piece (1, 3, 5, 9)
  const sortedTypes = [...PIECE_TYPES].sort((a, b) => PIECE_COSTS[a] - PIECE_COSTS[b]);

  for (const t1 of sortedTypes) {
    for (const sq1 of freeSquares) {
      const placed: BoardPiece[] = [{ square: sq1, type: t1, color: 'w' }];
      const val = validateSetupPosition(fixedPieces, placed);
      if (!val.valid || !val.fen) continue;
      const res = findForcedMate(val.fen);
      if (res.hasMate) {
        return { cost: PIECE_COSTS[t1], solution: `${t1}@${sq1} (${res.firstMoveSan}, mate in ${res.mateIn})` };
      }
    }
  }

  // Try 2 pieces up to cost 8 (e.g. p+p=2, p+n=4, p+b=4, n+n=6, n+b=6, p+r=6, r+n=8)
  const twoPieceCombos: Array<[PlaceablePieceType, PlaceablePieceType, number]> = [];
  for (let i = 0; i < sortedTypes.length; i++) {
    for (let j = i; j < sortedTypes.length; j++) {
      const cost = PIECE_COSTS[sortedTypes[i]] + PIECE_COSTS[sortedTypes[j]];
      if (cost <= 8) {
        twoPieceCombos.push([sortedTypes[i], sortedTypes[j], cost]);
      }
    }
  }
  twoPieceCombos.sort((a, b) => a[2] - b[2]);

  for (const [t1, t2, cost] of twoPieceCombos) {
    for (let i = 0; i < freeSquares.length; i++) {
      const sq1 = freeSquares[i];
      if (t1 === 'p' && (sq1.endsWith('1') || sq1.endsWith('8'))) continue;
      for (let j = 0; j < freeSquares.length; j++) {
        if (i === j) continue;
        const sq2 = freeSquares[j];
        if (t2 === 'p' && (sq2.endsWith('1') || sq2.endsWith('8'))) continue;
        const placed: BoardPiece[] = [
          { square: sq1, type: t1, color: 'w' },
          { square: sq2, type: t2, color: 'w' },
        ];
        const val = validateSetupPosition(fixedPieces, placed);
        if (!val.valid || !val.fen) continue;
        const res = findForcedMate(val.fen);
        if (res.hasMate) {
          return {
            cost,
            solution: `${t1}@${sq1} + ${t2}@${sq2} (${res.firstMoveSan}, mate in ${res.mateIn})`,
          };
        }
      }
    }
  }

  return null;
}

for (const puzzle of PUZZLES) {
  const best = findMinCostForPuzzle(puzzle.fixedPieces);
  console.log(`Puzzle #${puzzle.id} "${puzzle.title}": optimal=${best?.cost ?? 'NONE'} | ${best?.solution ?? 'none'}`);
}
