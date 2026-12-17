import type { Puzzle } from '../types/chess';

export const PUZZLES: Puzzle[] = [
  {
    id: 1,
    title: 'Mate de la Coz',
    subtitle: 'El rey negro está encerrado por sus propias piezas.',
    difficulty: 'Fácil',
    fixedPieces: [
      { square: 'h8', type: 'k', color: 'b', fixed: true },
      { square: 'g8', type: 'r', color: 'b', fixed: true },
      { square: 'g7', type: 'p', color: 'b', fixed: true },
      { square: 'h7', type: 'p', color: 'b', fixed: true },
      { square: 'a1', type: 'k', color: 'w', fixed: true },
    ],
    optimalCost: 3,
    hint: 'Un solo caballo en e5 o g5 salta a f7 para dar mate ahogado.',
  },
  {
    id: 2,
    title: 'El Pasillo',
    subtitle: 'Tres peones forman una jaula en la octava fila.',
    difficulty: 'Fácil',
    fixedPieces: [
      { square: 'g8', type: 'k', color: 'b', fixed: true },
      { square: 'f7', type: 'p', color: 'b', fixed: true },
      { square: 'g7', type: 'p', color: 'b', fixed: true },
      { square: 'h7', type: 'p', color: 'b', fixed: true },
      { square: 'g1', type: 'k', color: 'w', fixed: true },
    ],
    optimalCost: 1,
    hint: '¡Un peón en la séptima fila puede coronar dama o torre por solo 1 punto!',
  },
  {
    id: 3,
    title: 'Oposición Real',
    subtitle: 'Tu rey ya controla las casillas clave de escape.',
    difficulty: 'Fácil',
    fixedPieces: [
      { square: 'e8', type: 'k', color: 'b', fixed: true },
      { square: 'e6', type: 'k', color: 'w', fixed: true },
      { square: 'd7', type: 'p', color: 'b', fixed: true },
    ],
    optimalCost: 5,
    hint: 'Con el rey blanco en e6, una torre en la primera fila remata en la octava.',
  },
  {
    id: 4,
    title: 'Rincón de Alfil',
    subtitle: 'Un peón propio estorba al rey negro en la esquina.',
    difficulty: 'Medio',
    fixedPieces: [
      { square: 'a8', type: 'k', color: 'b', fixed: true },
      { square: 'a7', type: 'p', color: 'b', fixed: true },
      { square: 'b7', type: 'b', color: 'b', fixed: true },
      { square: 'c6', type: 'k', color: 'w', fixed: true },
    ],
    optimalCost: 5,
    hint: 'El rey blanco controla b7 y b8; una torre en la octava fila o en columna b decide.',
  },
  {
    id: 5,
    title: 'Doble Guardia',
    subtitle: 'La torre negra vigila la octava fila, pero no todo está perdido.',
    difficulty: 'Medio',
    fixedPieces: [
      { square: 'h8', type: 'k', color: 'b', fixed: true },
      { square: 'a8', type: 'r', color: 'b', fixed: true },
      { square: 'g7', type: 'p', color: 'b', fixed: true },
      { square: 'h7', type: 'p', color: 'b', fixed: true },
      { square: 'f6', type: 'k', color: 'w', fixed: true },
    ],
    optimalCost: 9,
    hint: 'Con la torre negra vigilando la octava fila, una dama en a7 puede rematar en g7.',
  },
  {
    id: 6,
    title: 'La Red del Caballo',
    subtitle: 'Rey negro en el borde con un alfil bloqueando su fuga.',
    difficulty: 'Medio',
    fixedPieces: [
      { square: 'h5', type: 'k', color: 'b', fixed: true },
      { square: 'g6', type: 'p', color: 'b', fixed: true },
      { square: 'g4', type: 'p', color: 'b', fixed: true },
      { square: 'f5', type: 'k', color: 'w', fixed: true },
    ],
    optimalCost: 5,
    hint: 'Una torre en la columna h corta al rey negro y permite rematar con tu rey.',
  },
  {
    id: 7,
    title: 'Muro de Piedra',
    subtitle: 'Dos peones negros protegen, pero también encierran.',
    difficulty: 'Medio',
    fixedPieces: [
      { square: 'c8', type: 'k', color: 'b', fixed: true },
      { square: 'b7', type: 'p', color: 'b', fixed: true },
      { square: 'c7', type: 'p', color: 'b', fixed: true },
      { square: 'd7', type: 'n', color: 'b', fixed: true },
      { square: 'a1', type: 'k', color: 'w', fixed: true },
    ],
    optimalCost: 1,
    hint: '¡Un peón en e7 puede coronar en e8 por solo 1 punto!',
  },
  {
    id: 8,
    title: 'Esquina Cerrada',
    subtitle: 'Tu rey en f6 controla g7 y g8. Remata con el mínimo material.',
    difficulty: 'Medio',
    fixedPieces: [
      { square: 'h8', type: 'k', color: 'b', fixed: true },
      { square: 'h7', type: 'p', color: 'b', fixed: true },
      { square: 'f6', type: 'k', color: 'w', fixed: true },
    ],
    optimalCost: 5,
    hint: 'Una torre desde la primera fila puede dar mate en la octava.',
  },
  {
    id: 9,
    title: 'Emboscada en a8',
    subtitle: 'La torre negra bloquea el escape, pero no defiende todo.',
    difficulty: 'Difícil',
    fixedPieces: [
      { square: 'a8', type: 'k', color: 'b', fixed: true },
      { square: 'b8', type: 'r', color: 'b', fixed: true },
      { square: 'b7', type: 'p', color: 'b', fixed: true },
      { square: 'c6', type: 'k', color: 'w', fixed: true },
    ],
    optimalCost: 3,
    hint: 'Con el rey en c6, un caballo puede dar mate en b6.',
  },
];

export function getDailyPuzzleIndex(date = new Date()): number {
  const epoch = new Date('2026-12-17T00:00:00Z').getTime();
  const todayUtc = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  const days = Math.max(0, Math.floor((todayUtc - epoch) / 86400000));
  return days % PUZZLES.length;
}
