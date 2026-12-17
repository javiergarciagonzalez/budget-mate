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

export function isValidPlacementSquare(
  square: string,
  pieceType: PlaceablePieceType,
  fixedPieces: BoardPiece[],
  forbiddenSquares: string[] = []
): { ok: boolean; reason?: string } {
  if (fixedPieces.some((p) => p.square === square)) {
    return { ok: false, reason: 'Casilla ocupada por una pieza fija.' };
  }
  if (forbiddenSquares.includes(square)) {
    return { ok: false, reason: 'Casilla vigilada: no puedes desplegar piezas aquí.' };
  }
  if (pieceType === 'p') {
    const rank = square[1];
    if (rank === '1' || rank === '7' || rank === '8') {
      return {
        ok: false,
        reason: 'Los peones solo pueden desplegarse entre las filas 2 y 6.',
      };
    }
  }
  return { ok: true };
}

export function validateSetupPosition(
  fixedPieces: BoardPiece[],
  placedPieces: BoardPiece[],
  forbiddenSquares: string[] = []
): SetupValidation {
  if (placedPieces.length === 0) {
    return { valid: false, error: 'Compra y coloca al menos una pieza en el tablero.' };
  }

  const seenSquares = new Set<string>();
  for (const p of placedPieces) {
    if (p.color !== 'w' || p.type === 'k') {
      return { valid: false, error: 'Solo puedes desplegar piezas blancas de ataque.' };
    }
    if (seenSquares.has(p.square)) {
      return { valid: false, error: 'Hay dos piezas en la misma casilla.' };
    }
    seenSquares.add(p.square);

    const sqCheck = isValidPlacementSquare(
      p.square,
      p.type as PlaceablePieceType,
      fixedPieces,
      forbiddenSquares
    );
    if (!sqCheck.ok) {
      return { valid: false, error: sqCheck.reason };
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
        error: 'El rey negro no puede empezar ya en jaque antes de tu jugada.',
      };
    }
    const moves = chess.moves();
    if (moves.length === 0) {
      return { valid: false, error: 'Las blancas no tienen jugadas legales.' };
    }
    return { valid: true, fen };
  } catch {
    return {
      valid: false,
      error: 'Posición de ajedrez inválida (revisa jaques al rey).',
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

export function findForcedMate(fen: string): ForcedMateResult {
  const chess = new Chess(fen);
  const whiteMoves1 = chess.moves({ verbose: true });

  for (const m1 of whiteMoves1) {
    chess.move(m1);
    if (chess.isCheckmate()) {
      chess.undo();
      return { hasMate: true, mateIn: 1, firstMoveSan: m1.san };
    }
    chess.undo();
  }

  for (const m1 of whiteMoves1) {
    chess.move(m1);
    const blackMoves = chess.moves({ verbose: true });
    if (blackMoves.length === 0) {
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
      score += 10000;
      if (bMove.captured) score += 200;
      if (chess.isCheck()) score += 100;
      score += Math.min(whiteReplies.length, 20);
    } else {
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

/**
 * Verifies a full game replay on the server:
 * ensures placedPieces are legal, replays sanMoves (max 3 plies: W, B, W),
 * and checks that the final position is checkmate by White.
 */
export function verifyCompletedSolution(
  fixedPieces: BoardPiece[],
  placedPieces: BoardPiece[],
  sanMoves: string[],
  forbiddenSquares: string[] = []
): { valid: boolean; cost: number; movesUsed: 1 | 2; error?: string } {
  const setup = validateSetupPosition(fixedPieces, placedPieces, forbiddenSquares);
  if (!setup.valid || !setup.fen) {
    return { valid: false, cost: 0, movesUsed: 1, error: setup.error || 'Posición ilegal' };
  }
  if (!Array.isArray(sanMoves) || (sanMoves.length !== 1 && sanMoves.length !== 3)) {
    return { valid: false, cost: 0, movesUsed: 1, error: 'Secuencia de jugadas inválida' };
  }

  const chess = new Chess(setup.fen);
  try {
    for (const san of sanMoves) {
      chess.move(san);
    }
  } catch {
    return { valid: false, cost: 0, movesUsed: 1, error: 'Jugada ilegal en la secuencia' };
  }

  if (!chess.isCheckmate() || chess.turn() !== 'b') {
    return { valid: false, cost: 0, movesUsed: 1, error: 'La secuencia no termina en jaque mate' };
  }

  const cost = calculateBudget(placedPieces);
  const movesUsed: 1 | 2 = sanMoves.length === 1 ? 1 : 2;
  return { valid: true, cost, movesUsed };
}
