import React from 'react';
import type { BoardPiece } from '../types/chess';
import { ChessPieceSvg } from './ChessPieceSvg';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

interface ChessBoardProps {
  pieces: BoardPiece[];
  selectedSquare: string | null;
  legalTargetSquares: Set<string>;
  lastMove: { from: string; to: string } | null;
  checkSquare: string | null;
  mode: 'setup' | 'playing' | 'won' | 'lost';
  onSquareClick: (square: string) => void;
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  pieces,
  selectedSquare,
  legalTargetSquares,
  lastMove,
  checkSquare,
  mode,
  onSquareClick,
}) => {
  const pieceMap = new Map<string, BoardPiece>();
  for (const p of pieces) {
    pieceMap.set(p.square, p);
  }

  return (
    <div className="w-full max-w-[440px] mx-auto select-none">
      <div className="relative aspect-square w-full rounded-xl overflow-hidden shadow-2xl ring-2 ring-slate-700/80 bg-slate-800">
        <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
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

              let bgClass = isLight ? 'bg-[#e8ebd0]' : 'bg-[#6d9454]';
              if (isLastMove) {
                bgClass = isLight ? 'bg-[#f6f669]' : 'bg-[#baca2b]';
              }
              if (isSelected) {
                bgClass = 'bg-amber-300';
              }
              if (isCheck) {
                bgClass = 'bg-rose-500';
              }

              return (
                <button
                  key={square}
                  type="button"
                  onClick={() => onSquareClick(square)}
                  className={`relative flex items-center justify-center p-0.5 transition-colors duration-100 focus:outline-none ${bgClass} ${
                    mode === 'setup' && !piece?.fixed
                      ? 'cursor-pointer active:brightness-95'
                      : mode === 'playing'
                      ? 'cursor-pointer'
                      : 'cursor-default'
                  }`}
                  aria-label={`Casilla ${square}${piece ? ` con ${piece.type}` : ''}`}
                >
                  {/* Rank label on left edge */}
                  {fIdx === 0 && (
                    <span
                      className={`absolute top-0.5 left-1 text-[9px] font-bold leading-none pointer-events-none ${
                        isLight ? 'text-[#6d9454]' : 'text-[#e8ebd0]'
                      }`}
                    >
                      {rank}
                    </span>
                  )}

                  {/* File label on bottom edge */}
                  {rIdx === 7 && (
                    <span
                      className={`absolute bottom-0.5 right-1 text-[9px] font-bold leading-none pointer-events-none ${
                        isLight ? 'text-[#6d9454]' : 'text-[#e8ebd0]'
                      }`}
                    >
                      {file}
                    </span>
                  )}

                  {/* Legal move indicator */}
                  {isLegalTarget && !piece && (
                    <span className="w-3.5 h-3.5 rounded-full bg-slate-900/30 pointer-events-none" />
                  )}
                  {isLegalTarget && piece && (
                    <span className="absolute inset-0.5 rounded-full ring-4 ring-slate-900/35 pointer-events-none" />
                  )}

                  {/* Piece */}
                  {piece && (
                    <div className="relative w-[88%] h-[88%] flex items-center justify-center pointer-events-none">
                      <ChessPieceSvg type={piece.type} color={piece.color} />
                      {/* Small subtle lock dot for fixed pieces during setup */}
                      {mode === 'setup' && piece.fixed && (
                        <span
                          className="absolute -top-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-slate-900/75 ring-1 ring-white/60"
                          title="Pieza fija del tablero"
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
