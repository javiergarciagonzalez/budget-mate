export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type PlaceablePieceType = 'p' | 'n' | 'b' | 'r' | 'q';
export type PieceColor = 'w' | 'b';

export interface BoardPiece {
  square: string;
  type: PieceType;
  color: PieceColor;
  fixed?: boolean;
}

export interface Puzzle {
  id: string;
  number: number;
  title: string;
  subtitle: string;
  difficulty: 'Accesible' | 'Táctico' | 'Maestro';
  fixedPieces: BoardPiece[];
  /** Squares where White cannot deploy pieces initially (can still move onto them) */
  forbiddenSquares?: string[];
  /** Mathematical minimum budget verified under v2 rules */
  optimalCost: number;
  /** Club par budget (2-medal threshold in Story mode) */
  parCost: number;
  hint?: string;
}

export interface StoryWeek {
  id: string;
  weekNumber: number;
  title: string;
  subtitle: string;
  /** ISO date YYYY-MM-DD when this 9-level adventure unlocks */
  unlockDate: string;
  levels: Puzzle[];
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
