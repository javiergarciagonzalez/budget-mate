import { Chess, type Move, type Square } from 'chess.js';
import type { BoardPiece, PlaceablePieceType } from '../types/chess';
import { PIECE_COSTS } from '../types/chess';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export function buildFenFromPieces(pieces: BoardPiece[]): string {
  const map = new Map<string, BoardPiece>();
  for (const p of pieces) {
    map.set(p.square, p);
  }

  const rows: string[] = [];
  for (const rank of RANKS) {
    let row = '';
    let empty = 0;
    for (const file of FILES) {
      const sq = `${file}${rank}`;
      const piece = map.get(sq);
      if (!piece) {
        empty++;
      } else {
        if (empty > 0) {
          row += String(empty);
          empty = 0;
        }
        const char = piece.color === 'w' ? piece.type.toUpperCase() : piece.type.toLowerCase();
        row += char;
      }
    }
    if (empty > 0) {
      row += String(empty);
    }
    rows.push(row);
  }

  return `${rows.join('/')} w - - 0 1`;
}

export interface SetupValidation {
  valid: boolean;
  error?: string;
  fen?: string;
}

export function validateSetupPosition(
  fixedPieces: BoardPiece[],
  placedPieces: BoardPiece[]
): SetupValidation {
  if (placedPieces.length === 0) {
    return { valid: false, error: 'Coloca al menos 1 pieza blanca para atacar.' };
  }

  for (const p of placedPieces) {
    if (p.type === 'p' && (p.square.endsWith('1') || p.square.endsWith('8'))) {
      return { valid: false, error: 'Un peón no puede colocarse en la fila 1 ni en la fila 8.' };
    }
  }

  const allPieces = [...fixedPieces, ...placedPieces];
  const fen = buildFenFromPieces(allPieces);

  try {
    const chess = new Chess(fen);
    const blackKing = allPieces.find((p) => p.type === 'k' && p.color === 'b');
    if (blackKing && chess.isAttacked(blackKing.square as Square, 'w')) {
      return {
        valid: false,
        error: 'Posición ilegal: el rey negro no puede empezar ya en jaque.',
      };
    }
    // Double check that white has at least one legal move
    const moves = chess.moves();
    if (moves.length === 0) {
      return { valid: false, error: 'Las blancas no tienen jugadas legales en esta posición.' };
    }
    return { valid: true, fen };
  } catch {
    return {
      valid: false,
      error: 'Posición ilegal: el rey negro no puede empezar ya en jaque.',
    };
  }
}

export function calculateBudget(placedPieces: BoardPiece[]): number {
  return placedPieces.reduce((sum, p) => {
    if (p.type === 'k') return sum;
    return sum + PIECE_COSTS[p.type as PlaceablePieceType];
  }, 0);
}

export interface ForcedMateResult {
  hasMate: boolean;
  mateIn?: 1 | 2;
  firstMoveSan?: string;
}

/**
 * Deterministic client-side solver for Mate in 1 or Mate in 2.
 * Returns whether White has a forced checkmate within 2 moves.
 */
export function findForcedMate(fen: string): ForcedMateResult {
  const chess = new Chess(fen);
  const whiteMoves1 = chess.moves({ verbose: true });

  // Pass 1: check Mate in 1
  for (const m1 of whiteMoves1) {
    chess.move(m1);
    if (chess.isCheckmate()) {
      chess.undo();
      return { hasMate: true, mateIn: 1, firstMoveSan: m1.san };
    }
    chess.undo();
  }

  // Pass 2: check Mate in 2 (for every Black reply, White has Mate in 1)
  for (const m1 of whiteMoves1) {
    chess.move(m1);
    const blackMoves = chess.moves({ verbose: true });
    if (blackMoves.length === 0) {
      // Stalemate (not checkmate, already checked above)
      chess.undo();
      continue;
    }

    let allRepliesMated = true;
    for (const b1 of blackMoves) {
      chess.move(b1);
      const whiteMoves2 = chess.moves({ verbose: true });
      let foundMate2 = false;
      for (const m2 of whiteMoves2) {
        chess.move(m2);
        if (chess.isCheckmate()) {
          foundMate2 = true;
          chess.undo();
          break;
        }
        chess.undo();
      }
      chess.undo();

      if (!foundMate2) {
        allRepliesMated = false;
        break;
      }
    }

    chess.undo();
    if (allRepliesMated) {
      return { hasMate: true, mateIn: 2, firstMoveSan: m1.san };
    }
  }

  return { hasMate: false };
}

/**
 * Picks Black's best defensive reply after White's 1st move.
 * Prioritizes moves that avoid immediate Mate-in-1.
 */
export function pickBestBlackDefense(chess: Chess): Move | null {
  const blackMoves = chess.moves({ verbose: true });
  if (blackMoves.length === 0) return null;

  let bestMove = blackMoves[0];
  let bestScore = -Infinity;

  for (const bMove of blackMoves) {
    chess.move(bMove);
    const whiteReplies = chess.moves({ verbose: true });
    let mateReplies = 0;

    for (const wMove of whiteReplies) {
      chess.move(wMove);
      if (chess.isCheckmate()) {
        mateReplies++;
      }
      chess.undo();
    }

    let score = 0;
    if (mateReplies === 0) {
      // Escapes forced mate in 1!
      score += 10000;
      if (bMove.captured) score += 200;
      if (chess.isCheck()) score += 100;
      // Prefer more mobility
      score += Math.min(whiteReplies.length, 20);
    } else {
      // Still gets mated, delay/minimize mating lines
      score -= mateReplies * 50;
      if (bMove.captured) score += 10;
    }

    chess.undo();

    if (score > bestScore) {
      bestScore = score;
      bestMove = bMove;
    }
  }

  return bestMove;
}

export function getLegalMovesFromSquare(chess: Chess, square: Square): Move[] {
  return chess.moves({ square, verbose: true });
}
