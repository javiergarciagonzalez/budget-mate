import { useEffect, useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import {
  Check,
  ChevronRight,
  Crown,
  HelpCircle,
  LayoutGrid,
  Play,
  RotateCcw,
  Share2,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import { ChessBoard } from './components/ChessBoard';
import { ChessPieceSvg } from './components/ChessPieceSvg';
import { getDailyPuzzleIndex, PUZZLES } from './data/puzzles';
import {
  calculateBudget,
  findForcedMate,
  getLegalMovesFromSquare,
  pickBestBlackDefense,
  validateSetupPosition,
} from './engine/budgetSolver';
import {
  PIECE_COSTS,
  PIECE_EMOJIS,
  PIECE_NAMES_ES,
  type BoardPiece,
  type PlaceablePieceType,
  type Puzzle,
} from './types/chess';

type GameMode = 'setup' | 'playing' | 'won' | 'lost';

interface SolvedRecord {
  bestCost: number;
  pieces: PlaceablePieceType[];
}

const STORAGE_KEY = 'budget_mate_solved_v1';
const TRAY_PIECES: PlaceablePieceType[] = ['p', 'n', 'b', 'r', 'q'];

function loadSolvedRecords(): Record<number, SolvedRecord> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveSolvedRecord(puzzleId: number, cost: number, pieces: PlaceablePieceType[]) {
  const records = loadSolvedRecords();
  const prev = records[puzzleId];
  if (!prev || cost < prev.bestCost) {
    records[puzzleId] = { bestCost: cost, pieces };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(records));
    } catch {
      // Ignore storage quota errors
    }
  }
  return records;
}

function boardFromChess(chess: Chess, fixedSquares: Set<string>): BoardPiece[] {
  const result: BoardPiece[] = [];
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const cell = board[r][f];
      if (cell) {
        result.push({
          square: cell.square,
          type: cell.type,
          color: cell.color,
          fixed: fixedSquares.has(cell.square),
        });
      }
    }
  }
  return result;
}

export function App() {
  const dailyIndex = useMemo(() => getDailyPuzzleIndex(), []);
  const [puzzleIndex, setPuzzleIndex] = useState<number>(dailyIndex);
  const puzzle: Puzzle = PUZZLES[puzzleIndex];

  const [mode, setMode] = useState<GameMode>('setup');
  const [selectedTrayPiece, setSelectedTrayPiece] = useState<PlaceablePieceType | null>('n');
  const [placedPieces, setPlacedPieces] = useState<BoardPiece[]>([]);
  const [solvedRecords, setSolvedRecords] = useState<Record<number, SolvedRecord>>(() =>
    loadSolvedRecords()
  );

  // Playing phase state
  const [setupFen, setSetupFen] = useState<string | null>(null);
  const [chessInstance, setChessInstance] = useState<Chess | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [movesLeft, setMovesLeft] = useState<number>(2);
  const [moveHistory, setMoveHistory] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [playStatusMsg, setPlayStatusMsg] = useState<string>('');
  const [setupHasMate, setSetupHasMate] = useState<{ hasMate: boolean; mateIn?: 1 | 2 }>({
    hasMate: false,
  });

  // Modals & UI feedback
  const [showHelp, setShowHelp] = useState(false);
  const [showPuzzleList, setShowPuzzleList] = useState(false);
  const [copiedShare, setCopiedShare] = useState(false);
  const [showHint, setShowHint] = useState(false);

  const fixedSquares = useMemo(
    () => new Set(puzzle.fixedPieces.map((p) => p.square)),
    [puzzle]
  );

  const budget = useMemo(() => calculateBudget(placedPieces), [placedPieces]);
  const setupValidation = useMemo(
    () => validateSetupPosition(puzzle.fixedPieces, placedPieces),
    [puzzle.fixedPieces, placedPieces]
  );

  // Reset board when switching puzzles
  useEffect(() => {
    setMode('setup');
    setPlacedPieces([]);
    setSelectedTrayPiece('n');
    setSetupFen(null);
    setChessInstance(null);
    setSelectedSquare(null);
    setMovesLeft(2);
    setMoveHistory([]);
    setLastMove(null);
    setPlayStatusMsg('');
    setShowHint(false);
    setCopiedShare(false);
  }, [puzzleIndex]);

  const displayedPieces: BoardPiece[] = useMemo(() => {
    if (mode === 'setup' || !chessInstance) {
      return [...puzzle.fixedPieces, ...placedPieces];
    }
    return boardFromChess(chessInstance, fixedSquares);
  }, [mode, chessInstance, puzzle.fixedPieces, placedPieces, fixedSquares]);

  const legalTargetSquares = useMemo(() => {
    if (mode !== 'playing' || !chessInstance || !selectedSquare) {
      return new Set<string>();
    }
    const moves = getLegalMovesFromSquare(chessInstance, selectedSquare as Square);
    return new Set(moves.map((m) => m.to));
  }, [mode, chessInstance, selectedSquare]);

  const checkSquare = useMemo(() => {
    if (mode !== 'setup' && chessInstance && chessInstance.inCheck()) {
      const turn = chessInstance.turn();
      const kingPiece = displayedPieces.find((p) => p.type === 'k' && p.color === turn);
      return kingPiece?.square ?? null;
    }
    return null;
  }, [mode, chessInstance, displayedPieces]);

  const handleSquareClickSetup = (square: string) => {
    if (fixedSquares.has(square)) return;

    const existingIdx = placedPieces.findIndex((p) => p.square === square);
    if (existingIdx !== -1) {
      // Tap placed piece to remove it
      setPlacedPieces((prev) => prev.filter((_, idx) => idx !== existingIdx));
      return;
    }

    if (!selectedTrayPiece) return;

    if (selectedTrayPiece === 'p' && (square.endsWith('1') || square.endsWith('8'))) {
      return;
    }

    setPlacedPieces((prev) => [
      ...prev,
      { square, type: selectedTrayPiece, color: 'w', fixed: false },
    ]);
  };

  const handleStartPlaying = () => {
    if (!setupValidation.valid || !setupValidation.fen) return;
    const fen = setupValidation.fen;
    const chess = new Chess(fen);
    const mateCheck = findForcedMate(fen);

    setSetupFen(fen);
    setSetupHasMate({ hasMate: mateCheck.hasMate, mateIn: mateCheck.mateIn });
    setChessInstance(chess);
    setSelectedSquare(null);
    setMovesLeft(2);
    setMoveHistory([]);
    setLastMove(null);
    setPlayStatusMsg('Tu turno: busca jaque mate en 1 o 2 jugadas.');
    setMode('playing');
  };

  const handleRetryMoves = () => {
    if (!setupFen) return;
    const chess = new Chess(setupFen);
    setChessInstance(chess);
    setSelectedSquare(null);
    setMovesLeft(2);
    setMoveHistory([]);
    setLastMove(null);
    setPlayStatusMsg('Tu turno: busca jaque mate en 1 o 2 jugadas.');
    setMode('playing');
  };

  const handleBackToSetup = () => {
    setMode('setup');
    setChessInstance(null);
    setSelectedSquare(null);
    setLastMove(null);
    setMoveHistory([]);
    setPlayStatusMsg('');
  };

  const handleSquareClickPlaying = (square: string) => {
    if (!chessInstance || chessInstance.turn() !== 'w') return;

    // If a square is selected and target is legal, execute move
    if (selectedSquare && legalTargetSquares.has(square)) {
      const nextChess = new Chess(chessInstance.fen());
      const legalMoves = getLegalMovesFromSquare(nextChess, selectedSquare as Square).filter(
        (m) => m.to === square
      );
      if (legalMoves.length === 0) return;

      // Prefer queen promotion if promoting, or check if underpromotion gives immediate mate
      let chosenMove = legalMoves[0];
      if (legalMoves.length > 1) {
        const matePromo = legalMoves.find((m) => {
          nextChess.move(m);
          const isMate = nextChess.isCheckmate();
          nextChess.undo();
          return isMate;
        });
        chosenMove =
          matePromo || legalMoves.find((m) => m.promotion === 'q') || legalMoves[0];
      }

      const wMove = nextChess.move(chosenMove);
      const nextHistory = [...moveHistory, wMove.san];
      setLastMove({ from: wMove.from, to: wMove.to });
      setSelectedSquare(null);

      // Check immediate Checkmate
      if (nextChess.isCheckmate()) {
        setChessInstance(nextChess);
        setMoveHistory(nextHistory);
        setMovesLeft((m) => m - 1);
        setMode('won');
        const usedTypes = placedPieces.map((p) => p.type as PlaceablePieceType);
        const updated = saveSolvedRecord(puzzle.id, budget, usedTypes);
        setSolvedRecords(updated);
        return;
      }

      // Check Stalemate
      if (nextChess.isStalemate() || nextChess.isDraw()) {
        setChessInstance(nextChess);
        setMoveHistory(nextHistory);
        setPlayStatusMsg('¡Tablas por ahogado! El rey negro no tiene jugadas legales.');
        setMode('lost');
        return;
      }

      const remaining = movesLeft - 1;
      setMovesLeft(remaining);

      if (remaining <= 0) {
        setChessInstance(nextChess);
        setMoveHistory(nextHistory);
        setPlayStatusMsg('Se agotaron las 2 jugadas sin lograr jaque mate.');
        setMode('lost');
        return;
      }

      // Black's defensive reply
      const blackReply = pickBestBlackDefense(nextChess);
      if (blackReply) {
        const bMove = nextChess.move(blackReply);
        nextHistory.push(bMove.san);
        setLastMove({ from: bMove.from, to: bMove.to });
      }

      setChessInstance(nextChess);
      setMoveHistory(nextHistory);
      setPlayStatusMsg('Última jugada: ¡da jaque mate ahora!');
      return;
    }

    // Select a White piece
    const piece = chessInstance.get(square as Square);
    if (piece && piece.color === 'w') {
      setSelectedSquare(selectedSquare === square ? null : square);
    } else {
      setSelectedSquare(null);
    }
  };

  const handleSquareClick = (square: string) => {
    if (mode === 'setup') {
      handleSquareClickSetup(square);
    } else if (mode === 'playing') {
      handleSquareClickPlaying(square);
    }
  };

  const handleShare = async () => {
    const emojis = placedPieces
      .map((p) => PIECE_EMOJIS[p.type as PlaceablePieceType])
      .join('');
    const movesUsed = 2 - movesLeft;
    const isOptimal = budget <= puzzle.optimalCost;
    const badge = isOptimal ? ' 🏆' : '';
    const text = `Budget Mate #${puzzle.id} — ${budget} pts (${emojis})${badge}\nMate en ${movesUsed} | Óptimo: ${puzzle.optimalCost} pts`;

    try {
      await navigator.clipboard.writeText(text);
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2200);
    } catch {
      // Fallback
      setCopiedShare(true);
      setTimeout(() => setCopiedShare(false), 2200);
    }
  };

  const handleNextPuzzle = () => {
    setPuzzleIndex((prev) => (prev + 1) % PUZZLES.length);
  };

  const isDaily = puzzleIndex === dailyIndex;
  const solvedCount = Object.keys(solvedRecords).length;

  return (
    <div className="min-h-dvh bg-[#0b1120] text-slate-100 flex flex-col">
      {/* Header */}
      <header className="border-b border-slate-800/80 bg-slate-900/60 backdrop-blur-md sticky top-0 z-20">
        <div className="max-w-lg mx-auto px-3.5 py-2.5 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/40 flex items-center justify-center text-emerald-400">
              <Crown className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h1 className="font-bold text-base tracking-tight leading-none">Budget Mate</h1>
                <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                  #{puzzle.id}
                </span>
                {isDaily && (
                  <span className="text-[10px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    Hoy
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400 mt-0.5 leading-none">
                {puzzle.title} · {puzzle.difficulty}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowPuzzleList(true)}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition cursor-pointer"
              title="Elegir puzle"
            >
              <LayoutGrid className="w-3.5 h-3.5 text-emerald-400" />
              <span>
                {solvedCount}/{PUZZLES.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowHelp(true)}
              className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition cursor-pointer"
              aria-label="Cómo jugar"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-lg w-full mx-auto px-3.5 py-3 flex flex-col gap-3">
        {/* Budget & Objective Strip */}
        <div className="grid grid-cols-3 gap-2">
          <div className="rounded-xl bg-slate-900/90 border border-slate-800 px-3 py-2 flex flex-col">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              Presupuesto
            </span>
            <div className="flex items-baseline gap-1 mt-0.5">
              <span
                className={`text-lg font-bold tabular-nums ${
                  budget === 0
                    ? 'text-slate-400'
                    : budget <= puzzle.optimalCost
                    ? 'text-emerald-400'
                    : budget <= puzzle.optimalCost + 2
                    ? 'text-amber-400'
                    : 'text-slate-100'
                }`}
              >
                {budget}
              </span>
              <span className="text-xs text-slate-400">pts</span>
            </div>
          </div>

          <div className="rounded-xl bg-slate-900/90 border border-slate-800 px-3 py-2 flex flex-col">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              Óptimo
            </span>
            <div className="flex items-baseline gap-1 mt-0.5">
              <span className="text-lg font-bold text-emerald-400 tabular-nums">
                {puzzle.optimalCost}
              </span>
              <span className="text-xs text-slate-400">pts</span>
            </div>
          </div>

          <div className="rounded-xl bg-slate-900/90 border border-slate-800 px-3 py-2 flex flex-col">
            <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
              Objetivo
            </span>
            <span className="text-sm font-semibold text-slate-200 mt-1 leading-tight">
              Mate en 1-2
            </span>
          </div>
        </div>

        {/* Status / Subtitle Banner */}
        {mode === 'setup' && (
          <div
            className={`rounded-xl px-3 py-2 text-xs font-medium border flex items-center justify-between gap-2 ${
              placedPieces.length > 0 && !setupValidation.valid
                ? 'bg-rose-950/60 border-rose-500/40 text-rose-200'
                : 'bg-slate-900/70 border-slate-800 text-slate-300'
            }`}
          >
            <span>
              {placedPieces.length > 0 && !setupValidation.valid
                ? setupValidation.error
                : puzzle.subtitle}
            </span>
            {puzzle.hint && (
              <button
                type="button"
                onClick={() => setShowHint((h) => !h)}
                className="shrink-0 text-[11px] font-semibold text-amber-300 hover:text-amber-200 underline underline-offset-2 cursor-pointer"
              >
                {showHint ? 'Ocultar pista' : 'Pista'}
              </button>
            )}
          </div>
        )}

        {mode === 'setup' && showHint && puzzle.hint && (
          <div className="rounded-xl px-3 py-2 text-xs bg-amber-950/40 border border-amber-500/30 text-amber-200">
            💡 {puzzle.hint}
          </div>
        )}

        {mode === 'playing' && (
          <div className="rounded-xl px-3 py-2 text-xs font-medium bg-emerald-950/40 border border-emerald-500/30 text-emerald-200 flex items-center justify-between">
            <span>{playStatusMsg}</span>
            <span className="font-mono text-[11px] text-emerald-300/90">
              {moveHistory.join(' ')}
            </span>
          </div>
        )}

        {/* Chessboard */}
        <ChessBoard
          pieces={displayedPieces}
          selectedSquare={selectedSquare}
          legalTargetSquares={legalTargetSquares}
          lastMove={lastMove}
          checkSquare={checkSquare}
          mode={mode}
          onSquareClick={handleSquareClick}
        />

        {/* Bottom Controls */}
        {mode === 'setup' && (
          <div className="flex flex-col gap-2.5 mt-0.5">
            {/* Piece Tray */}
            <div className="grid grid-cols-5 gap-1.5">
              {TRAY_PIECES.map((type) => {
                const isSelected = selectedTrayPiece === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setSelectedTrayPiece(isSelected ? null : type)}
                    className={`relative flex flex-col items-center justify-center py-2 px-1 rounded-xl border transition cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-500/20 border-emerald-400 shadow-lg shadow-emerald-500/10 scale-[1.02]'
                        : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div className="w-8 h-8">
                      <ChessPieceSvg type={type} color="w" />
                    </div>
                    <span className="text-[11px] font-semibold text-slate-200 mt-0.5 leading-none">
                      {PIECE_NAMES_ES[type]}
                    </span>
                    <span
                      className={`mt-1 text-[10px] font-bold px-1.5 py-0.5 rounded-full leading-none ${
                        isSelected
                          ? 'bg-emerald-400 text-slate-950'
                          : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {PIECE_COSTS[type]} pt{PIECE_COSTS[type] > 1 ? 's' : ''}
                    </span>
                  </button>
                );
              })}
            </div>

            <p className="text-[11px] text-center text-slate-400">
              Toca una casilla vacía para colocar · Toca tu pieza para quitarla
            </p>

            {/* Action Buttons */}
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setPlacedPieces([])}
                disabled={placedPieces.length === 0}
                className="px-3.5 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-slate-200 font-semibold text-sm flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Limpiar</span>
              </button>

              <button
                type="button"
                onClick={handleStartPlaying}
                disabled={!setupValidation.valid}
                className="flex-1 py-3 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed text-slate-950 font-bold text-sm flex items-center justify-center gap-2 transition shadow-lg shadow-emerald-500/20 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>
                  {setupValidation.valid
                    ? `¡Jugar ataque! (${budget} pts)`
                    : 'Coloca tus piezas'}
                </span>
              </button>
            </div>
          </div>
        )}

        {mode === 'playing' && (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleBackToSetup}
              className="flex-1 py-3 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
              <span>Editar piezas</span>
            </button>
            <button
              type="button"
              onClick={handleRetryMoves}
              className="flex-1 py-3 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm flex items-center justify-center gap-1.5 transition cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Reiniciar jugadas</span>
            </button>
          </div>
        )}

        {mode === 'won' && (
          <div className="rounded-2xl bg-gradient-to-br from-emerald-950/90 to-slate-900 border border-emerald-500/40 p-4 flex flex-col gap-3 shadow-xl">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="flex items-center gap-1.5 text-emerald-300 font-bold text-base">
                  {budget <= puzzle.optimalCost ? (
                    <>
                      <Trophy className="w-5 h-5 text-amber-400" />
                      <span>¡Presupuesto óptimo!</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-5 h-5 text-emerald-400" />
                      <span>¡Jaque Mate!</span>
                    </>
                  )}
                </div>
                <p className="text-xs text-slate-300 mt-1">
                  Mate en {2 - movesLeft} {2 - movesLeft === 1 ? 'jugada' : 'jugadas'} con{' '}
                  <strong className="text-white">{budget} pts</strong> (Óptimo:{' '}
                  {puzzle.optimalCost} pts) ·{' '}
                  <span className="font-mono text-emerald-300">{moveHistory.join(' ')}</span>
                </p>
              </div>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleShare}
                className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-1.5 transition cursor-pointer"
              >
                {copiedShare ? <Check className="w-4 h-4" /> : <Share2 className="w-4 h-4" />}
                <span>{copiedShare ? '¡Copiado!' : 'Compartir'}</span>
              </button>

              {budget > puzzle.optimalCost && (
                <button
                  type="button"
                  onClick={handleBackToSetup}
                  className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm transition cursor-pointer"
                >
                  Mejorar
                </button>
              )}

              <button
                type="button"
                onClick={handleNextPuzzle}
                className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-semibold text-sm flex items-center gap-1 transition cursor-pointer"
              >
                <span>Siguiente</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {mode === 'lost' && (
          <div className="rounded-2xl bg-rose-950/50 border border-rose-500/40 p-4 flex flex-col gap-3">
            <div>
              <h3 className="font-bold text-rose-200 text-sm">{playStatusMsg}</h3>
              <p className="text-xs text-rose-200/80 mt-1">
                {setupHasMate.hasMate
                  ? `Pista: tu colocación actual SÍ tiene mate forzado en ${setupHasMate.mateIn}. ¡Prueba otra primera jugada!`
                  : 'Con estas piezas no hay mate forzado en 2 jugadas. Añade o mueve tus piezas.'}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={handleBackToSetup}
                className="flex-1 py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-sm transition cursor-pointer"
              >
                Editar piezas
              </button>
              <button
                type="button"
                onClick={handleRetryMoves}
                className="flex-1 py-2.5 px-3 rounded-xl bg-rose-500 hover:bg-rose-400 text-slate-950 font-bold text-sm transition cursor-pointer"
              >
                Reintentar jugadas
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Help Modal */}
      {showHelp && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowHelp(false)}
        >
          <div
            className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full p-5 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold">¿Cómo se juega a Budget Mate?</h2>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="text-sm text-slate-300 space-y-2.5 leading-relaxed">
              <p>
                Cada día tienes un rey negro y piezas defensivas fijas (marcadas con un punto
                negro).
              </p>
              <p>
                <strong className="text-white">1. Construye tu ataque:</strong> coloca piezas
                blancas en el tablero intentando gastar el{' '}
                <strong className="text-emerald-400">menor presupuesto posible</strong>.
              </p>
              <ul className="grid grid-cols-2 gap-1.5 text-xs bg-slate-800/70 p-2.5 rounded-xl">
                <li>♟️ Peón = 1 pt</li>
                <li>♞ Caballo = 3 pts</li>
                <li>♝ Alfil = 3 pts</li>
                <li>♜ Torre = 5 pts</li>
                <li>♛ Dama = 9 pts</li>
              </ul>
              <p>
                <strong className="text-white">2. Da Jaque Mate:</strong> el rey negro no puede
                empezar ya en jaque. Pulsa <em>¡Jugar ataque!</em> y consigue jaque mate forzado en{' '}
                <strong className="text-white">1 o 2 jugadas</strong>.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Puzzle Selector Modal */}
      {showPuzzleList && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowPuzzleList(false)}
        >
          <div
            className="bg-slate-900 border border-slate-700 rounded-2xl max-w-md w-full max-h-[80dvh] flex flex-col shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-slate-800">
              <h2 className="text-base font-bold">Puzles de Budget Mate</h2>
              <button
                type="button"
                onClick={() => setShowPuzzleList(false)}
                className="p-1 rounded-lg hover:bg-slate-800 text-slate-400 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-3 overflow-y-auto space-y-2">
              {PUZZLES.map((p, idx) => {
                const rec = solvedRecords[p.id];
                const isOptimal = rec && rec.bestCost <= p.optimalCost;
                const isCurrent = idx === puzzleIndex;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setPuzzleIndex(idx);
                      setShowPuzzleList(false);
                    }}
                    className={`w-full text-left p-3 rounded-xl border flex items-center justify-between transition cursor-pointer ${
                      isCurrent
                        ? 'bg-emerald-500/15 border-emerald-500/50'
                        : 'bg-slate-800/60 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-white">
                          #{p.id} {p.title}
                        </span>
                        {idx === dailyIndex && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300">
                            Hoy
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-slate-400">
                        {p.difficulty} · Óptimo: {p.optimalCost} pts
                      </span>
                    </div>

                    <div className="text-right">
                      {rec ? (
                        <span
                          className={`text-xs font-bold px-2 py-1 rounded-lg ${
                            isOptimal
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-emerald-500/20 text-emerald-300'
                          }`}
                        >
                          {isOptimal ? '🏆 ' : '✓ '}
                          {rec.bestCost} pts
                        </span>
                      ) : (
                        <span className="text-xs text-slate-500">Sin resolver</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
