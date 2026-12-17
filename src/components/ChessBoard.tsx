import React from 'react';
import type { BoardPiece } from '../types/chess';
import { ChessPieceSvg } from './ChessPieceSvg';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

export interface ChessBoard2DProps {
  pieces: BoardPiece[];
  forbiddenSquares?: string[];
  selectedSquare: string | null;
  legalTargetSquares: Set<string>;
  lastMove: { from: string; to: string } | null;
  checkSquare: string | null;
  mode: 'setup' | 'playing' | 'won' | 'lost';
  onToggleViewMode: () => void;
  onSquareClick: (square: string) => void;
}

export const ChessBoard: React.FC<ChessBoard2DProps> = ({
  pieces,
  forbiddenSquares = [],
  selectedSquare,
  legalTargetSquares,
  lastMove,
  checkSquare,
  mode,
  onToggleViewMode,
  onSquareClick,
}) => {
  const pieceMap = new Map<string, BoardPiece>();
  for (const p of pieces) {
    pieceMap.set(p.square, p);
  }
  const forbiddenSet = new Set(forbiddenSquares);

  return (
    <div className="relative w-full aspect-square sm:aspect-[11/10] max-w-[520px] mx-auto rounded-3xl overflow-hidden bg-gradient-to-b from-[#E8ECF2] to-[#DFE4EC] border border-[#D5DCE6] shadow-[0_12px_36px_rgba(15,23,42,0.08)] flex items-center justify-center p-3 sm:p-5 select-none">
      {/* Floating View Switcher Pill in the exact same spot as 3D */}
      <button
        type="button"
        onClick={onToggleViewMode}
        className="absolute top-3 right-3 z-10 px-3 py-1.5 rounded-full bg-white/95 hover:bg-white backdrop-blur-md border border-slate-200/80 shadow-sm text-xs font-semibold text-slate-800 transition cursor-pointer"
      >
        Vista 3D
      </button>

      {/* Monolith Graphite Rim matching 3D board */}
      <div className="aspect-square h-full max-w-full rounded-2xl bg-[#1E222A] p-2 sm:p-2.5 shadow-[0_14px_32px_rgba(15,23,42,0.18)] flex items-center justify-center">
        <div className="grid grid-cols-8 grid-rows-8 w-full h-full rounded-xl overflow-hidden ring-1 ring-white/10">
          {RANKS.map((rank, rIdx) =>
            FILES.map((file, fIdx) => {
              const square = `${file}${rank}`;
              const isLight = (rIdx + fIdx) % 2 === 0;
              const piece = pieceMap.get(square);
              const isSelected = selectedSquare === square;
              const isLegalTarget = legalTargetSquares.has(square);
              const isLastMove =
                lastMove && (lastMove.from === square || lastMove.to === square);
              const isCheck = checkSquare === square;
              const isForbidden = mode === 'setup' && forbiddenSet.has(square);
              const isPurchased = piece && !piece.fixed && piece.color === 'w';

              let bgClass = isLight ? 'bg-[#F5F7FA]' : 'bg-[#94A0B4]';
              if (isLastMove) {
                bgClass = isLight ? 'bg-[#DBE4FF]' : 'bg-[#748FFC]';
              }
              if (isSelected) {
                bgClass = 'bg-[#4C6EF5]';
              }
              if (isCheck) {
                bgClass = 'bg-[#E5484D]';
              }

              return (
                <button
                  key={square}
                  type="button"
                  onClick={() => onSquareClick(square)}
                  className={`relative flex items-center justify-center p-0.5 transition-colors duration-100 focus:outline-none ${bgClass} ${
                    mode === 'setup' && !piece?.fixed && !isForbidden
                      ? 'cursor-pointer active:brightness-95'
                      : mode === 'playing'
                      ? 'cursor-pointer'
                      : 'cursor-default'
                  }`}
                  aria-label={`Casilla ${square}`}
                >
                  {/* Rank coordinate */}
                  {fIdx === 0 && (
                    <span
                      className={`absolute top-0.5 left-1 text-[9px] font-semibold leading-none pointer-events-none ${
                        isSelected || isCheck
                          ? 'text-white/90'
                          : isLight
                          ? 'text-[#738096]'
                          : 'text-[#F5F7FA]/90'
                      }`}
                    >
                      {rank}
                    </span>
                  )}

                  {/* File coordinate */}
                  {rIdx === 7 && (
                    <span
                      className={`absolute bottom-0.5 right-1 text-[9px] font-semibold uppercase leading-none pointer-events-none ${
                        isSelected || isCheck
                          ? 'text-white/90'
                          : isLight
                          ? 'text-[#738096]'
                          : 'text-[#F5F7FA]/90'
                      }`}
                    >
                      {file}
                    </span>
                  )}

                  {/* Forbidden / Guarded square marker */}
                  {isForbidden && !piece && (
                    <span className="text-[#E5484D] font-bold text-sm leading-none pointer-events-none">
                      ✕
                    </span>
                  )}

                  {/* Legal move dot / capture ring */}
                  {isLegalTarget && !piece && (
                    <span className="w-3 h-3 rounded-full bg-[#2B4ACB]/85 pointer-events-none" />
                  )}
                  {isLegalTarget && piece && (
                    <span className="absolute inset-1 rounded-full ring-[3px] ring-[#2B4ACB] pointer-events-none" />
                  )}

                  {/* Crisp 2D Staunton Vector Piece */}
                  {piece && (
                    <div className="relative w-[84%] h-[84%] flex items-center justify-center pointer-events-none drop-shadow-[0_2px_2px_rgba(15,23,42,0.18)]">
                      <ChessPieceSvg type={piece.type} color={piece.color} />
                      {/* Klein Cobalt base bar on purchased pieces (matching 3D cobalt ring) */}
                      {isPurchased && (
                        <span
                          className="absolute -bottom-0.5 w-4 h-1 rounded-full bg-[#2B4ACB] ring-1 ring-white"
                          title="Pieza comprada"
                        />
                      )}
                    </div>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
