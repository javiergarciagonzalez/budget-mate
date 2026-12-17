export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PlaceablePieceType = 'p' | 'n' | 'b' | 'r' | 'q';
export type PieceColor = 'w' | 'b';

export interface BoardPiece {
  square: string; // e.g. 'e4'
  type: PieceType;
  color: PieceColor;
  fixed?: boolean;
}

export interface Puzzle {
  id: number;
  title: string;
  subtitle: string;
  difficulty: 'Fácil' | 'Medio' | 'Difícil';
  /** Fixed pieces on the board (must include both 'k' and 'K') */
  fixedPieces: BoardPiece[];
  /** Optimal (minimum) budget in points verified by solver */
  optimalCost: number;
  /** Example optimal solution description shown only after solving */
  hint?: string;
}

export const PIECE_COSTS: Record<PlaceablePieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
};

export const PIECE_NAMES_ES: Record<PlaceablePieceType, string> = {
  p: 'Peón',
  n: 'Caballo',
  b: 'Alfil',
  r: 'Torre',
  q: 'Dama',
};

export const PIECE_EMOJIS: Record<PlaceablePieceType, string> = {
  p: '♟️',
  n: '♞',
  b: '♝',
  r: '♜',
  q: '♛',
};
