import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  HelpCircle,
  Lock,
  LogOut,
  RotateCcw,
  Share2,
  Trash2,
  Trophy,
  User,
  X,
} from 'lucide-react';
import {
  api,
  setAuthToken,
  type BootstrapResponse,
  type CommunityStatsDto,
  type DailyProgressDto,
  type StoryLevelProgressDto,
  type StoryWeekDto,
} from './api/client';
import { ChessBoard } from './components/ChessBoard';
import { ChessPieceSvg } from './components/ChessPieceSvg';

const ChessScene3D = lazy(() =>
  import('./components/ChessScene3D').then((m) => ({ default: m.ChessScene3D }))
);
import {
  calculateBudget,
  findForcedMate,
  getLegalMovesFromSquare,
  isValidPlacementSquare,
  pickBestBlackDefense,
  validateSetupPosition,
} from './engine/budgetSolver';
import {
  PIECE_COSTS,
  PIECE_NAMES_ES,
  type BoardPiece,
  type PlaceablePieceType,
  type Puzzle,
} from './types/chess';

type TopTab = 'daily' | 'story';
type PlayPhase = 'setup' | 'playing' | 'won' | 'lost';

const TRAY_PIECES: PlaceablePieceType[] = ['p', 'n', 'b', 'r', 'q'];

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

function formatCoinsSpoilerFree(cost: number): string {
  if (cost <= 0) return '';
  if (cost <= 10) return '🪙'.repeat(cost);
  return `${'🪙'.repeat(8)}+${cost - 8}`;
}

function formatUnlockDateEs(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  return d.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  });
}

export function App() {
  const [boot, setBoot] = useState<BootstrapResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<TopTab>('daily');
  const [viewMode, setViewMode] = useState<'2d' | '3d'>('2d');

  // Story navigation state
  const [selectedWeekId, setSelectedWeekId] = useState<string>('week-1');
  const [activeStoryLevelId, setActiveStoryLevelId] = useState<string | null>(null);

  // Board gameplay state
  const [phase, setPhase] = useState<PlayPhase>('setup');
  const [selectedTrayPiece, setSelectedTrayPiece] = useState<PlaceablePieceType | null>('n');
  const [placedPieces, setPlacedPieces] = useState<BoardPiece[]>([]);
  const [feedbackBanner, setFeedbackBanner] = useState<string | null>(null);

  const [chessInstance, setChessInstance] = useState<Chess | null>(null);
  const [setupFen, setSetupFen] = useState<string | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [movesLeft, setMovesLeft] = useState<number>(2);
  const [sanHistory, setSanHistory] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<{ from: string; to: string } | null>(null);
  const [setupHasMate, setSetupHasMate] = useState<{ hasMate: boolean; mateIn?: 1 | 2 }>({
    hasMate: false,
  });
  const [submitting, setSubmitting] = useState(false);

  // Modals
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('register');
  const [authUsername, setAuthUsername] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [showHint, setShowHint] = useState(false);
  const [copiedToast, setCopiedToast] = useState(false);

  const refreshBootstrap = useCallback(async () => {
    try {
      setLoadError(null);
      const data = await api.bootstrap();
      setBoot(data);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'No se pudo conectar con el servidor.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshBootstrap();
  }, [refreshBootstrap]);

  const selectedWeek: StoryWeekDto | undefined = useMemo(
    () => boot?.story.weeks.find((w) => w.id === selectedWeekId) ?? boot?.story.weeks[0],
    [boot, selectedWeekId]
  );

  const activeStoryLevel: Puzzle | null = useMemo(() => {
    if (!selectedWeek || !activeStoryLevelId) return null;
    return selectedWeek.levels.find((l) => l.id === activeStoryLevelId) ?? null;
  }, [selectedWeek, activeStoryLevelId]);

  const currentPuzzle: Puzzle | null = useMemo(() => {
    if (!boot) return null;
    if (activeTab === 'daily') return boot.daily.puzzle;
    return activeStoryLevel;
  }, [boot, activeTab, activeStoryLevel]);

  useEffect(() => {
    setPhase('setup');
    setPlacedPieces([]);
    setSelectedTrayPiece('n');
    setFeedbackBanner(null);
    setChessInstance(null);
    setSetupFen(null);
    setSelectedSquare(null);
    setMovesLeft(2);
    setSanHistory([]);
    setLastMove(null);
    setShowHint(false);
    setCopiedToast(false);
  }, [currentPuzzle?.id, activeTab]);

  const fixedSquares = useMemo(
    () => new Set(currentPuzzle?.fixedPieces.map((p) => p.square) ?? []),
    [currentPuzzle]
  );

  const budget = useMemo(() => calculateBudget(placedPieces), [placedPieces]);

  const setupValidation = useMemo(() => {
    if (!currentPuzzle) return { valid: false, error: '' };
    return validateSetupPosition(
      currentPuzzle.fixedPieces,
      placedPieces,
      currentPuzzle.forbiddenSquares
    );
  }, [currentPuzzle, placedPieces]);

  const displayedPieces: BoardPiece[] = useMemo(() => {
    if (!currentPuzzle) return [];
    if (phase === 'setup' || !chessInstance) {
      return [...currentPuzzle.fixedPieces, ...placedPieces];
    }
    return boardFromChess(chessInstance, fixedSquares);
  }, [currentPuzzle, phase, chessInstance, placedPieces, fixedSquares]);

  const legalTargetSquares = useMemo(() => {
    if (phase !== 'playing' || !chessInstance || !selectedSquare) {
      return new Set<string>();
    }
    const moves = getLegalMovesFromSquare(chessInstance, selectedSquare as Square);
    return new Set(moves.map((m) => m.to));
  }, [phase, chessInstance, selectedSquare]);

  const checkSquare = useMemo(() => {
    if (phase !== 'setup' && chessInstance && chessInstance.inCheck()) {
      const turn = chessInstance.turn();
      const king = displayedPieces.find((p) => p.type === 'k' && p.color === turn);
      return king?.square ?? null;
    }
    return null;
  }, [phase, chessInstance, displayedPieces]);

  const dailyProgress: DailyProgressDto | null = boot?.daily.progress ?? null;
  const communityStats: CommunityStatsDto | null = boot?.daily.community ?? null;

  const isDailyFinishedForToday =
    activeTab === 'daily' &&
    Boolean(
      dailyProgress &&
        (dailyProgress.sealed || (dailyProgress.attemptsUsed >= 3 && phase === 'setup'))
    );

  const handleSquareClickSetup = (square: string) => {
    if (!currentPuzzle || isDailyFinishedForToday) return;
    setFeedbackBanner(null);

    if (fixedSquares.has(square)) return;

    const existingIdx = placedPieces.findIndex((p) => p.square === square);
    if (existingIdx !== -1) {
      setPlacedPieces((prev) => prev.filter((_, i) => i !== existingIdx));
      return;
    }

    if (!selectedTrayPiece) {
      setFeedbackBanner('Elige primero una pieza de la barra inferior.');
      return;
    }

    const check = isValidPlacementSquare(
      square,
      selectedTrayPiece,
      currentPuzzle.fixedPieces,
      currentPuzzle.forbiddenSquares
    );
    if (!check.ok) {
      setFeedbackBanner(check.reason || 'Casilla no permitida.');
      return;
    }

    setPlacedPieces((prev) => [
      ...prev,
      { square, type: selectedTrayPiece, color: 'w', fixed: false },
    ]);
  };

  const handleStartAttack = async () => {
    if (!currentPuzzle || !setupValidation.valid || !setupValidation.fen || submitting) return;

    if (activeTab === 'daily') {
      setSubmitting(true);
      try {
        const res = await api.startDailyAttempt(placedPieces);
        setBoot((prev) =>
          prev
            ? {
                ...prev,
                daily: {
                  ...prev.daily,
                  progress: {
                    ...prev.daily.progress,
                    attemptsUsed: res.attemptsUsed,
                  },
                },
              }
            : prev
        );
      } catch (err) {
        setFeedbackBanner(err instanceof Error ? err.message : 'No se pudo iniciar el intento.');
        setSubmitting(false);
        return;
      }
      setSubmitting(false);
    }

    const fen = setupValidation.fen;
    const chess = new Chess(fen);
    const mateInfo = findForcedMate(fen);

    setSetupFen(fen);
    setSetupHasMate({ hasMate: mateInfo.hasMate, mateIn: mateInfo.mateIn });
    setChessInstance(chess);
    setSelectedSquare(null);
    setMovesLeft(2);
    setSanHistory([]);
    setLastMove(null);
    setFeedbackBanner(null);
    setPhase('playing');
  };

  const handleRecordWin = async (finalMoves: string[]) => {
    if (!currentPuzzle || !boot) return;

    if (activeTab === 'daily') {
      try {
        const res = await api.solveDaily(placedPieces, finalMoves);
        setBoot((prev) =>
          prev
            ? {
                ...prev,
                streak: res.streak,
                daily: {
                  ...prev.daily,
                  progress: res.progress,
                  community: res.community,
                },
              }
            : prev
        );
      } catch (err) {
        setFeedbackBanner(err instanceof Error ? err.message : 'Error guardando resultado.');
      }
    } else if (selectedWeek && activeStoryLevel) {
      try {
        const res = await api.solveStoryLevel(
          selectedWeek.id,
          activeStoryLevel.id,
          placedPieces,
          finalMoves
        );
        setBoot((prev) =>
          prev
            ? {
                ...prev,
                story: {
                  ...prev.story,
                  progress: {
                    ...prev.story.progress,
                    [activeStoryLevel.id]: res.levelProgress,
                  },
                },
              }
            : prev
        );
      } catch (err) {
        setFeedbackBanner(err instanceof Error ? err.message : 'Error guardando progreso.');
      }
    }
  };

  const handleRecordDailyFailure = async () => {
    if (activeTab !== 'daily') return;
    try {
      const res = await api.failDailyAttempt();
      setBoot((prev) =>
        prev
          ? {
              ...prev,
              daily: {
                ...prev.daily,
                progress: {
                  ...prev.daily.progress,
                  attemptsUsed: res.attemptsUsed,
                  sealed: res.sealed,
                },
              },
            }
          : prev
      );
    } catch {
      // Ignore network hiccup
    }
  };

  const handleSquareClickPlaying = (square: string) => {
    if (!chessInstance || chessInstance.turn() !== 'w') return;

    if (selectedSquare && legalTargetSquares.has(square)) {
      const nextChess = new Chess(chessInstance.fen());
      const candidates = getLegalMovesFromSquare(nextChess, selectedSquare as Square).filter(
        (m) => m.to === square
      );
      if (candidates.length === 0) return;

      let chosen = candidates[0];
      if (candidates.length > 1) {
        const matePromo = candidates.find((m) => {
          nextChess.move(m);
          const ok = nextChess.isCheckmate();
          nextChess.undo();
          return ok;
        });
        chosen = matePromo || candidates.find((m) => m.promotion === 'q') || candidates[0];
      }

      const wMove = nextChess.move(chosen);
      const nextSan = [...sanHistory, wMove.san];
      setLastMove({ from: wMove.from, to: wMove.to });
      setSelectedSquare(null);

      if (nextChess.isCheckmate()) {
        setChessInstance(nextChess);
        setSanHistory(nextSan);
        setMovesLeft((m) => m - 1);
        setPhase('won');
        void handleRecordWin(nextSan);
        return;
      }

      if (nextChess.isStalemate() || nextChess.isDraw()) {
        setChessInstance(nextChess);
        setSanHistory(nextSan);
        setFeedbackBanner('Tablas por ahogado: el rey negro no tiene jugadas legales.');
        setPhase('lost');
        void handleRecordDailyFailure();
        return;
      }

      const remaining = movesLeft - 1;
      setMovesLeft(remaining);

      if (remaining <= 0) {
        setChessInstance(nextChess);
        setSanHistory(nextSan);
        setFeedbackBanner('Se agotaron las 2 jugadas sin lograr jaque mate.');
        setPhase('lost');
        void handleRecordDailyFailure();
        return;
      }

      const blackReply = pickBestBlackDefense(nextChess);
      if (blackReply) {
        const bMove = nextChess.move(blackReply);
        nextSan.push(bMove.san);
        setLastMove({ from: bMove.from, to: bMove.to });
      }

      setChessInstance(nextChess);
      setSanHistory(nextSan);
      return;
    }

    const piece = chessInstance.get(square as Square);
    if (piece && piece.color === 'w') {
      setSelectedSquare(selectedSquare === square ? null : square);
    } else {
      setSelectedSquare(null);
    }
  };

  const handleBoardClick = (square: string) => {
    if (phase === 'setup') {
      handleSquareClickSetup(square);
    } else if (phase === 'playing') {
      handleSquareClickPlaying(square);
    }
  };

  const handleStoryRetryMoves = () => {
    if (!setupFen || activeTab === 'daily') return;
    setChessInstance(new Chess(setupFen));
    setSelectedSquare(null);
    setMovesLeft(2);
    setSanHistory([]);
    setLastMove(null);
    setFeedbackBanner(null);
    setPhase('playing');
  };

  const handleBackToSetup = () => {
    if (activeTab === 'daily' && phase === 'playing') {
      void handleRecordDailyFailure();
    }
    setPhase('setup');
    setChessInstance(null);
    setSelectedSquare(null);
    setLastMove(null);
    setSanHistory([]);
    setFeedbackBanner(null);
  };

  const handleSealDailyCard = async () => {
    try {
      const res = await api.sealDaily();
      setBoot((prev) =>
        prev
          ? {
              ...prev,
              daily: {
                ...prev.daily,
                progress: { ...prev.daily.progress, sealed: res.sealed },
                community: res.community,
              },
            }
          : prev
      );
      setPhase('setup');
    } catch (err) {
      setFeedbackBanner(err instanceof Error ? err.message : 'No se pudo cerrar el intento.');
    }
  };

  const buildShareText = (): string => {
    if (!boot || !currentPuzzle) return '';
    if (activeTab === 'daily') {
      const dp = boot.daily.progress;
      const num = boot.daily.dayNumber;
      if (!dp.solved || dp.bestCost === null) {
        return `Budget Mate · Diario #${num}\n❌❌❌ (Sin mate hoy)\nhttps://budgetmate.garciagon.com`;
      }
      const coins = formatCoinsSpoilerFree(dp.bestCost);
      const isOpt = dp.bestCost <= currentPuzzle.optimalCost;
      const firstTry = dp.solvedOnAttempt === 1 ? ' ⚡' : '';
      const pctLine =
        boot.daily.community.betterThanPct !== null && boot.daily.community.betterThanPct > 0
          ? `\nMejor que el ${boot.daily.community.betterThanPct}% hoy`
          : '';
      return `Budget Mate · Diario #${num}\n${coins} (${dp.bestCost} pts${
        isOpt ? ' · Óptimo' : ''
      })\nIntento ${dp.solvedOnAttempt ?? dp.attemptsUsed}/3${firstTry} · Mate en ${
        dp.bestMoves ?? 1
      }${pctLine}\nhttps://budgetmate.garciagon.com`;
    }

    const coins = formatCoinsSpoilerFree(budget);
    const isOpt = budget <= currentPuzzle.optimalCost;
    const movesUsed = Math.max(1, 2 - movesLeft);
    return `Budget Mate · ${selectedWeek?.title ?? 'Historia'} (${currentPuzzle.title})\n${coins} (${budget} pts${
      isOpt ? ' · Óptimo' : ''
    }) · Mate en ${movesUsed}\nhttps://budgetmate.garciagon.com`;
  };

  const handleShare = async (forceCopy = false) => {
    const text = buildShareText();
    if (!forceCopy && typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({ text });
        return;
      } catch {
        // Fallback to clipboard copy
      }
    }
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Ignore
    }
    setCopiedToast(true);
    setTimeout(() => setCopiedToast(false), 2400);
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res =
        authMode === 'register'
          ? await api.register(authUsername, authPassword)
          : await api.login(authUsername, authPassword);
      setAuthToken(res.token);
      setShowAuthModal(false);
      setAuthUsername('');
      setAuthPassword('');
      await refreshBootstrap();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Error de autenticación');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // Ignore
    }
    setAuthToken(null);
    setShowAuthModal(false);
    await refreshBootstrap();
  };

  if (loading) {
    return (
      <div className="min-h-dvh bg-[#f3f5f8] flex items-center justify-center p-6">
        <div className="text-center space-y-1.5">
          <p className="font-display text-xl font-bold text-[#111318]">Budget Mate</p>
          <p className="text-sm text-slate-500">Cargando tablero…</p>
        </div>
      </div>
    );
  }

  if (loadError || !boot) {
    return (
      <div className="min-h-dvh bg-[#f3f5f8] flex items-center justify-center p-6">
        <div className="bg-white rounded-3xl p-6 max-w-sm w-full text-center space-y-4 border border-slate-200 shadow-sm">
          <h1 className="font-display text-lg font-bold text-[#111318]">Sin conexión</h1>
          <p className="text-sm text-slate-500">{loadError}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void refreshBootstrap();
            }}
            className="w-full py-2.5 rounded-full bg-[#111318] text-white font-semibold text-sm cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  const storyProgressMap: Record<string, StoryLevelProgressDto> = boot.story.progress;

  return (
    <div className="h-dvh overflow-hidden bg-[#f3f5f8] text-[#111318] flex flex-col">
      {/* Minimal Contemporary Header */}
      <header className="shrink-0 z-30 bg-white/85 backdrop-blur-xl border-b border-slate-200/80">
        <div className="max-w-xl mx-auto px-3.5 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:flex w-8 h-8 rounded-xl bg-[#111318] text-white items-center justify-center shrink-0 font-display font-bold text-sm">
              BM
            </div>
            <div>
              <h1 className="font-display font-bold text-[15px] sm:text-base leading-none text-[#111318] whitespace-nowrap">
                Budget Mate
              </h1>
              {boot.streak > 0 && (
                <p className="text-[11px] font-medium text-[#2B4ACB] mt-0.5">
                  Racha {boot.streak}d
                </p>
              )}
            </div>
          </div>

          {/* Mode Pill Switcher */}
          <nav className="flex items-center bg-slate-100 p-0.5 rounded-full border border-slate-200/70">
            <button
              type="button"
              onClick={() => setActiveTab('daily')}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                activeTab === 'daily'
                  ? 'bg-white text-[#111318] shadow-xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Diario
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('story')}
              className={`px-3 py-1 rounded-full text-xs font-semibold transition cursor-pointer ${
                activeTab === 'story'
                  ? 'bg-white text-[#111318] shadow-xs'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              Historia
            </button>
          </nav>

          {/* Actions */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setShowLeaderboard(true)}
              className="p-2 rounded-full bg-slate-100 hover:bg-slate-200/80 text-slate-700 transition cursor-pointer"
              title="Clasificación"
            >
              <Trophy className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthError(null);
                setShowAuthModal(true);
              }}
              className="flex items-center gap-1.5 p-2 sm:px-3 sm:py-1.5 rounded-full bg-slate-100 hover:bg-slate-200/80 text-xs font-semibold text-slate-800 transition cursor-pointer"
              title="Cuenta opcional"
            >
              <User className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-[#2B4ACB]" />
              <span className="hidden sm:inline max-w-[84px] truncate">
                {boot.user.username ?? 'Cuenta'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowRules(true)}
              className="p-2 rounded-full bg-slate-100 hover:bg-slate-200/80 text-slate-600 transition cursor-pointer"
              title="Cómo jugar"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main
        className={`flex-1 min-h-0 max-w-xl w-full mx-auto px-3 sm:px-4 py-2 sm:py-3 flex flex-col gap-2 ${
          currentPuzzle ? 'overflow-hidden' : 'overflow-y-auto'
        }`}
      >
        {/* STORY MODE: WEEKLY 9-LEVEL CHAPTERS */}
        {activeTab === 'story' && !activeStoryLevel && (
          <div className="space-y-4">
            <div className="flex gap-2 overflow-x-auto pb-1">
              {boot.story.weeks.map((week) => {
                const isSelected = week.id === selectedWeek?.id;
                const earned = week.levels.reduce(
                  (acc, l) => acc + (storyProgressMap[l.id]?.medals ?? 0),
                  0
                );
                return (
                  <button
                    key={week.id}
                    type="button"
                    onClick={() => setSelectedWeekId(week.id)}
                    className={`shrink-0 text-left px-4 py-2.5 rounded-2xl border transition cursor-pointer ${
                      isSelected
                        ? 'bg-[#111318] border-[#111318] text-white shadow-sm'
                        : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-display font-bold text-xs">
                        Semana {week.weekNumber}
                      </span>
                      {!week.unlocked ? (
                        <span className="inline-flex items-center gap-1 text-[11px] opacity-75">
                          <Lock className="w-3 h-3" />
                          {formatUnlockDateEs(week.unlockDate)}
                        </span>
                      ) : (
                        <span
                          className={`text-[11px] font-mono-chess ${
                            isSelected ? 'text-blue-300' : 'text-[#2B4ACB]'
                          }`}
                        >
                          {earned}/27
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-xs mt-0.5 ${
                        isSelected ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {week.title}
                    </p>
                  </button>
                );
              })}
            </div>

            {selectedWeek && (
              <div className="bg-white rounded-3xl p-5 border border-slate-200/90 shadow-[0_4px_24px_rgba(15,23,42,0.04)]">
                <div className="flex items-start justify-between gap-3 pb-4 border-b border-slate-100">
                  <div>
                    <p className="text-xs font-medium text-[#2B4ACB]">
                      Semana {selectedWeek.weekNumber} · 9 niveles
                    </p>
                    <h2 className="font-display text-2xl font-bold text-[#111318] mt-0.5">
                      {selectedWeek.title}
                    </h2>
                    <p className="text-xs text-slate-500 mt-1">{selectedWeek.subtitle}</p>
                  </div>
                  {!selectedWeek.unlocked && (
                    <div className="shrink-0 px-3 py-1.5 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-slate-500" />
                      <span>{formatUnlockDateEs(selectedWeek.unlockDate)}</span>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 mt-4">
                  {selectedWeek.levels.map((lvl, idx) => {
                    const prog = storyProgressMap[lvl.id];
                    const prevSolved =
                      idx === 0 || Boolean(storyProgressMap[selectedWeek.levels[idx - 1].id]);
                    const canPlay = selectedWeek.unlocked && prevSolved;

                    return (
                      <button
                        key={lvl.id}
                        type="button"
                        disabled={!canPlay}
                        onClick={() => setActiveStoryLevelId(lvl.id)}
                        className={`text-left p-3.5 rounded-2xl border transition flex flex-col justify-between min-h-[104px] ${
                          !canPlay
                            ? 'bg-slate-50 border-slate-200/60 text-slate-400 cursor-not-allowed'
                            : prog
                            ? 'bg-blue-50/40 border-blue-200 hover:border-[#2B4ACB] cursor-pointer'
                            : 'bg-white border-slate-200 hover:border-[#111318] cursor-pointer'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-display font-semibold text-sm leading-snug">
                            {lvl.title}
                          </span>
                          {!canPlay && <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />}
                        </div>

                        <div className="mt-3 flex items-end justify-between">
                          <span className="text-[11px] text-slate-500">
                            Óptimo {lvl.optimalCost}p
                          </span>

                          {prog ? (
                            <div className="flex items-center gap-1">
                              <span className="font-mono-chess text-xs font-semibold text-[#111318] mr-1">
                                {prog.bestCost}p
                              </span>
                              {[1, 2, 3].map((m) => (
                                <span
                                  key={m}
                                  className={`w-2.5 h-2.5 rounded-full ${
                                    m <= prog.medals ? 'bg-[#2B4ACB]' : 'bg-slate-200'
                                  }`}
                                />
                              ))}
                            </div>
                          ) : canPlay ? (
                            <span className="text-xs font-semibold text-[#2B4ACB]">Jugar</span>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ACTIVE PUZZLE BOARD VIEW */}
        {currentPuzzle && (
          <>
            {/* Clean Info Header (compact, zero-scroll friendly) */}
            <div className="shrink-0 bg-white rounded-2xl px-3.5 py-2 border border-slate-200/80 shadow-[0_2px_12px_rgba(15,23,42,0.03)] space-y-1.5">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    {activeTab === 'story' && (
                      <button
                        type="button"
                        onClick={() => setActiveStoryLevelId(null)}
                        className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#2B4ACB] hover:underline cursor-pointer mr-1"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        Niveles
                      </button>
                    )}
                    <h2 className="font-display font-bold text-base text-[#111318] truncate">
                      {activeTab === 'daily'
                        ? `#${boot.daily.dayNumber} ${currentPuzzle.title}`
                        : currentPuzzle.title}
                    </h2>
                  </div>
                  <p className="text-xs text-slate-500 leading-snug mt-0.5">
                    {currentPuzzle.subtitle}
                  </p>
                </div>

                {/* Budget counter */}
                <div className="shrink-0 text-right">
                  <div className="flex items-baseline justify-end gap-1">
                    <span className="font-display font-bold text-lg leading-none text-[#111318]">
                      {budget}
                    </span>
                    <span className="text-xs text-slate-400">
                      / {currentPuzzle.optimalCost}p ópt.
                    </span>
                  </div>
                </div>
              </div>

              {/* Sub-bar: 2D/3D segmented switch on left, Attempts / Hint on right */}
              <div className="flex items-center justify-between pt-1.5 border-t border-slate-100">
                <div className="inline-flex items-center bg-slate-100 p-0.5 rounded-full border border-slate-200/70">
                  <button
                    type="button"
                    onClick={() => setViewMode('2d')}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                      viewMode === '2d'
                        ? 'bg-white text-[#111318] shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    2D
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('3d')}
                    className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold transition cursor-pointer ${
                      viewMode === '3d'
                        ? 'bg-white text-[#111318] shadow-xs'
                        : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    3D
                  </button>
                </div>

                {activeTab === 'daily' && dailyProgress ? (
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-slate-400">
                      Intento {Math.min(3, dailyProgress.attemptsUsed + (phase === 'setup' ? 1 : 0))}/3
                    </span>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3].map((idx) => {
                        const used = idx <= dailyProgress.attemptsUsed;
                        const wonOnThis =
                          dailyProgress.solved && dailyProgress.solvedOnAttempt === idx;
                        return (
                          <span
                            key={idx}
                            title={`Intento ${idx} de 3`}
                            className={`w-2.5 h-2.5 rounded-full transition ${
                              wonOnThis
                                ? 'bg-[#2B4ACB] ring-2 ring-blue-200'
                                : used
                                ? 'bg-[#E5484D]'
                                : 'bg-slate-200'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-2.5">
                    <span className="text-[11px] text-slate-400">
                      Par {currentPuzzle.parCost}p
                    </span>
                    {currentPuzzle.hint && phase === 'setup' && (
                      <button
                        type="button"
                        onClick={() => setShowHint((h) => !h)}
                        className="text-[11px] font-semibold text-[#2B4ACB] hover:underline cursor-pointer"
                      >
                        {showHint ? 'Ocultar pista' : 'Pista'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Responsive Square Board Area: shrinks automatically to fit 100dvh with zero vertical scroll */}
            <div
              className="flex-1 min-h-0 w-full flex items-center justify-center relative"
              style={{ containerType: 'size' }}
            >
              {viewMode === '3d' ? (
                <Suspense
                  fallback={
                    <div
                      style={{
                        width: 'min(100cqw, 100cqh, 500px)',
                        height: 'min(100cqw, 100cqh, 500px)',
                      }}
                      className="rounded-3xl bg-[#E6EAF1] border border-[#D5DCE6] flex items-center justify-center text-xs font-medium text-slate-500"
                    >
                      Cargando vista 3D…
                    </div>
                  }
                >
                  <ChessScene3D
                    pieces={displayedPieces}
                    forbiddenSquares={currentPuzzle.forbiddenSquares}
                    selectedSquare={selectedSquare}
                    legalTargetSquares={legalTargetSquares}
                    lastMove={lastMove}
                    checkSquare={checkSquare}
                    mode={phase}
                    viewMode="3d"
                    onSquareClick={handleBoardClick}
                  />
                </Suspense>
              ) : (
                <ChessBoard
                  pieces={displayedPieces}
                  forbiddenSquares={currentPuzzle.forbiddenSquares}
                  selectedSquare={selectedSquare}
                  legalTargetSquares={legalTargetSquares}
                  lastMove={lastMove}
                  checkSquare={checkSquare}
                  mode={phase}
                  onSquareClick={handleBoardClick}
                />
              )}

              {/* Floating Hint / Validation Toast (never pushes layout height) */}
              {showHint && currentPuzzle.hint && phase === 'setup' && (
                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-20 w-[92%] max-w-md rounded-2xl px-3.5 py-2 text-xs bg-white/95 backdrop-blur-md border border-blue-200 shadow-lg text-slate-700 text-center">
                  {currentPuzzle.hint}
                </div>
              )}

              {(feedbackBanner ||
                (placedPieces.length > 0 && !setupValidation.valid && phase === 'setup')) && (
                <div className="absolute bottom-2 left-1/2 -translate-x-1/2 z-20 w-[92%] max-w-md rounded-2xl px-3.5 py-2 text-xs font-medium bg-rose-50/95 backdrop-blur-md border border-rose-200 shadow-lg text-rose-700 text-center">
                  {feedbackBanner || setupValidation.error}
                </div>
              )}
            </div>

            {/* DAILY COMPLETED / SEALED SUMMARY */}
            {isDailyFinishedForToday && dailyProgress && (
              <div className="shrink-0 max-h-[42dvh] overflow-y-auto bg-white rounded-2xl sm:rounded-3xl p-4 border border-slate-200 shadow-sm space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#2B4ACB]">
                      Desafío Diario #{boot.daily.dayNumber}
                    </p>
                    <h3 className="font-display text-xl font-bold text-[#111318] mt-0.5">
                      {dailyProgress.solved
                        ? dailyProgress.bestCost! <= currentPuzzle.optimalCost
                          ? 'Presupuesto óptimo conseguido'
                          : 'Jaque mate completado'
                        : 'Intentos de hoy agotados'}
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      {dailyProgress.solved
                        ? `${dailyProgress.bestCost} puntos · Mate en ${
                            dailyProgress.bestMoves
                          } · Intento ${dailyProgress.solvedOnAttempt}/3`
                        : 'Mañana tendrás un nuevo tablero diario. Hoy puedes seguir jugando en Historia.'}
                    </p>
                  </div>

                  {dailyProgress.solved && dailyProgress.bestCost !== null && (
                    <span className="shrink-0 px-3 py-1 rounded-full bg-blue-50 text-[#2B4ACB] font-display font-bold text-xs">
                      {dailyProgress.bestCost} pts
                    </span>
                  )}
                </div>

                {communityStats && communityStats.histogram.length > 0 && (
                  <div className="bg-slate-50 rounded-2xl p-3.5 space-y-2 border border-slate-100">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-slate-700">
                        Distribución hoy ({communityStats.totalSolved})
                      </span>
                      {communityStats.betterThanPct !== null && dailyProgress.solved && (
                        <span className="font-semibold text-[#2B4ACB]">
                          Mejor que el {communityStats.betterThanPct}%
                        </span>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      {communityStats.histogram.map((bar) => {
                        const maxCount = Math.max(
                          1,
                          ...communityStats.histogram.map((b) => b.count)
                        );
                        const widthPct = Math.max(8, Math.round((bar.count / maxCount) * 100));
                        const isMine = dailyProgress.bestCost === bar.cost;
                        return (
                          <div key={bar.cost} className="flex items-center gap-2 text-xs">
                            <span className="font-mono-chess w-10 text-right text-slate-500">
                              {bar.cost}p
                            </span>
                            <div className="flex-1 bg-slate-200/70 rounded-full h-2.5 overflow-hidden">
                              <div
                                style={{ width: `${widthPct}%` }}
                                className={`h-full rounded-full ${
                                  isMine ? 'bg-[#2B4ACB]' : 'bg-slate-400'
                                }`}
                              />
                            </div>
                            <span className="font-mono-chess w-6 text-slate-500">{bar.count}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleShare(false)}
                    className="flex-1 py-2.5 px-4 rounded-full bg-[#111318] hover:bg-slate-800 text-white font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>Compartir resultado</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShare(true)}
                    className="py-2.5 px-4 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-sm flex items-center gap-1.5 transition cursor-pointer"
                  >
                    {copiedToast ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedToast ? 'Copiado' : 'Copiar'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('story')}
                    className="py-2.5 px-4 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-sm transition cursor-pointer"
                  >
                    Modo Historia
                  </button>
                </div>
              </div>
            )}

            {/* SETUP DOCK */}
            {phase === 'setup' && !isDailyFinishedForToday && (
              <div className="shrink-0 bg-white rounded-2xl sm:rounded-3xl p-2.5 sm:p-3 border border-slate-200/90 shadow-[0_4px_24px_rgba(15,23,42,0.04)] space-y-2">
                <div className="grid grid-cols-5 gap-1.5">
                  {TRAY_PIECES.map((type) => {
                    const isSelected = selectedTrayPiece === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setSelectedTrayPiece(isSelected ? null : type)}
                        className={`flex flex-col items-center justify-center py-1.5 px-1 rounded-xl sm:rounded-2xl border transition cursor-pointer ${
                          isSelected
                            ? 'bg-blue-50/70 border-[#2B4ACB] ring-1 ring-[#2B4ACB]'
                            : 'bg-slate-50/70 border-slate-200/70 hover:bg-slate-100/70'
                        }`}
                      >
                        <div className="w-6 h-6 sm:w-7 sm:h-7">
                          <ChessPieceSvg type={type} color="w" />
                        </div>
                        <span className="text-[11px] font-semibold text-slate-700 mt-0.5 leading-tight">
                          {PIECE_NAMES_ES[type]}
                        </span>
                        <span
                          className={`mt-0.5 px-2 py-0.5 rounded-full font-mono-chess text-[10px] font-semibold leading-none ${
                            isSelected
                              ? 'bg-[#2B4ACB] text-white'
                              : 'bg-slate-200/80 text-slate-700'
                          }`}
                        >
                          {PIECE_COSTS[type]}p
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPlacedPieces([]);
                      setFeedbackBanner(null);
                    }}
                    disabled={placedPieces.length === 0}
                    className="px-3.5 py-2 sm:py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-xs font-semibold text-slate-700 flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Limpiar</span>
                  </button>

                  <button
                    type="button"
                    disabled={!setupValidation.valid || submitting}
                    onClick={() => void handleStartAttack()}
                    className="flex-1 py-2 sm:py-2.5 px-4 rounded-full bg-[#111318] hover:bg-slate-800 disabled:bg-slate-200 disabled:text-slate-400 disabled:cursor-not-allowed text-white font-semibold text-xs sm:text-sm transition cursor-pointer"
                  >
                    {!setupValidation.valid
                      ? 'Coloca tus piezas en el tablero'
                      : activeTab === 'daily'
                      ? `Jugar intento ${(dailyProgress?.attemptsUsed ?? 0) + 1}/3 · ${budget} pts`
                      : `Probar ataque · ${budget} pts`}
                  </button>
                </div>
              </div>
            )}

            {/* ACTIVE PLAY BAR */}
            {phase === 'playing' && (
              <div className="shrink-0 bg-white rounded-2xl sm:rounded-3xl px-4 py-3 border border-slate-200 shadow-sm flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-semibold text-[#111318]">
                    {movesLeft === 2
                      ? 'Tu turno · Mate en 1 o 2 jugadas'
                      : 'Última jugada · Da jaque mate ahora'}
                  </p>
                  <p className="font-mono-chess text-xs text-slate-500 mt-0.5">
                    {sanHistory.length > 0
                      ? sanHistory.join('  ')
                      : 'Toca una pieza blanca para ver sus movimientos'}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  {activeTab === 'story' && (
                    <button
                      type="button"
                      onClick={handleStoryRetryMoves}
                      className="px-3.5 py-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reiniciar</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleBackToSetup}
                    className="px-3.5 py-2 rounded-full bg-[#111318] text-white text-xs font-semibold cursor-pointer"
                  >
                    {activeTab === 'daily' ? 'Cancelar intento' : 'Editar piezas'}
                  </button>
                </div>
              </div>
            )}

            {/* WIN CARD */}
            {phase === 'won' && (
              <div className="shrink-0 max-h-[40dvh] overflow-y-auto bg-white rounded-2xl sm:rounded-3xl p-4 border border-slate-200 shadow-sm space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#2B4ACB]">
                      {budget <= currentPuzzle.optimalCost ? 'Presupuesto óptimo' : 'Jaque mate'}
                    </p>
                    <h3 className="font-display text-xl font-bold text-[#111318] mt-0.5">
                      Resuelto con {budget} puntos
                    </h3>
                    <p className="text-xs text-slate-500 mt-1">
                      Óptimo: {currentPuzzle.optimalCost} pts ·{' '}
                      <span className="font-mono-chess text-slate-700">{sanHistory.join(' ')}</span>
                    </p>
                  </div>

                  <span className="shrink-0 px-3 py-1 rounded-full bg-blue-50 text-[#2B4ACB] font-display font-bold text-xs">
                    {budget <= currentPuzzle.optimalCost ? 'Óptimo' : `${budget}p`}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleShare(false)}
                    className="flex-1 py-2.5 px-4 rounded-full bg-[#111318] hover:bg-slate-800 text-white font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                    <span>Compartir</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleShare(true)}
                    className="py-2.5 px-3.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-sm flex items-center gap-1.5 transition cursor-pointer"
                  >
                    {copiedToast ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedToast ? 'Copiado' : 'Copiar'}</span>
                  </button>

                  {activeTab === 'daily' &&
                    dailyProgress &&
                    !dailyProgress.sealed &&
                    dailyProgress.attemptsUsed < 3 && (
                      <>
                        <button
                          type="button"
                          onClick={() => setPhase('setup')}
                          className="py-2.5 px-3.5 rounded-full bg-blue-50 text-[#2B4ACB] font-semibold text-xs cursor-pointer"
                        >
                          Mejorar ({3 - dailyProgress.attemptsUsed} restante)
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSealDailyCard()}
                          className="py-2.5 px-3.5 rounded-full bg-slate-100 text-slate-700 font-semibold text-xs cursor-pointer"
                        >
                          Plantarse
                        </button>
                      </>
                    )}

                  {activeTab === 'story' && selectedWeek && activeStoryLevel && (
                    <>
                      {budget > currentPuzzle.optimalCost && (
                        <button
                          type="button"
                          onClick={() => setPhase('setup')}
                          className="py-2.5 px-3.5 rounded-full bg-slate-100 text-slate-800 font-semibold text-sm cursor-pointer"
                        >
                          Mejorar
                        </button>
                      )}
                      {(() => {
                        const idx = selectedWeek.levels.findIndex(
                          (l) => l.id === activeStoryLevel.id
                        );
                        const nextLvl =
                          idx >= 0 && idx + 1 < selectedWeek.levels.length
                            ? selectedWeek.levels[idx + 1]
                            : null;
                        return nextLvl ? (
                          <button
                            type="button"
                            onClick={() => setActiveStoryLevelId(nextLvl.id)}
                            className="py-2.5 px-4 rounded-full bg-[#2B4ACB] text-white font-semibold text-sm flex items-center gap-1 cursor-pointer"
                          >
                            <span>Siguiente</span>
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setActiveStoryLevelId(null)}
                            className="py-2.5 px-4 rounded-full bg-[#2B4ACB] text-white font-semibold text-sm cursor-pointer"
                          >
                            Mapa
                          </button>
                        );
                      })()}
                    </>
                  )}
                </div>
              </div>
            )}

            {/* LOSS CARD */}
            {phase === 'lost' && (
              <div className="shrink-0 bg-white rounded-2xl sm:rounded-3xl p-3.5 border border-rose-200 shadow-sm space-y-2.5">
                <div>
                  <h3 className="font-display text-base font-bold text-rose-600">
                    El rey negro escapó
                  </h3>
                  <p className="text-xs text-slate-600 mt-1">
                    {setupHasMate.hasMate
                      ? `Tu colocación sí tenía mate forzado en ${setupHasMate.mateIn}, pero con otra jugada inicial.`
                      : 'Con esas piezas no existe mate forzado en 2 jugadas.'}
                  </p>
                </div>

                <div className="flex gap-2">
                  {activeTab === 'story' && (
                    <button
                      type="button"
                      onClick={handleStoryRetryMoves}
                      className="flex-1 py-2.5 px-3 rounded-full bg-slate-100 text-slate-800 font-semibold text-xs cursor-pointer"
                    >
                      Reintentar jugadas
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPhase('setup')}
                    className="flex-1 py-2.5 px-3 rounded-full bg-[#111318] text-white font-semibold text-xs cursor-pointer"
                  >
                    {activeTab === 'daily' && (dailyProgress?.attemptsUsed ?? 0) >= 3
                      ? 'Ver resumen del día'
                      : 'Ajustar piezas'}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* ACCOUNT MODAL */}
      {showAuthModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowAuthModal(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-sm w-full p-6 shadow-xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#111318]">
                {boot.user.isGuest ? 'Guardar progreso' : 'Tu cuenta'}
              </h2>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!boot.user.isGuest ? (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200/80">
                  <p className="text-xs text-slate-500">Conectado como</p>
                  <p className="font-display text-lg font-bold text-[#111318]">
                    {boot.user.username}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Tu progreso en Historia, racha y clasificación diaria están sincronizados.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="w-full py-2.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Cerrar sesión</span>
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleAuthSubmit(e)} className="space-y-3.5">
                <p className="text-xs text-slate-500">
                  Jugar es libre sin registro. Si creas una cuenta, conservas tu avance actual y
                  apareces con tu nombre en el ranking.
                </p>

                <div className="flex rounded-full bg-slate-100 p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('register');
                      setAuthError(null);
                    }}
                    className={`flex-1 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                      authMode === 'register' ? 'bg-white text-[#111318] shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    Crear cuenta
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('login');
                      setAuthError(null);
                    }}
                    className={`flex-1 py-1.5 rounded-full text-xs font-semibold cursor-pointer ${
                      authMode === 'login' ? 'bg-white text-[#111318] shadow-xs' : 'text-slate-500'
                    }`}
                  >
                    Iniciar sesión
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Usuario
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={20}
                    value={authUsername}
                    onChange={(e) => setAuthUsername(e.target.value)}
                    placeholder="Tu apodo"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:outline-none focus:border-[#2B4ACB]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Contraseña
                  </label>
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder="Mínimo 4 caracteres"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-50 border border-slate-200 text-sm focus:outline-none focus:border-[#2B4ACB]"
                  />
                </div>

                {authError && <p className="text-xs font-semibold text-rose-600">{authError}</p>}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-2.5 rounded-full bg-[#111318] hover:bg-slate-800 text-white font-semibold text-sm cursor-pointer"
                >
                  {authBusy
                    ? 'Guardando…'
                    : authMode === 'register'
                    ? 'Crear cuenta'
                    : 'Entrar'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* LEADERBOARD MODAL */}
      {showLeaderboard && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowLeaderboard(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full max-h-[80dvh] flex flex-col shadow-xl border border-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 border-b border-slate-100 flex items-center justify-between">
              <div>
                <h2 className="font-display text-lg font-bold text-[#111318]">
                  Clasificación · Diario #{boot.daily.dayNumber}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Menor presupuesto · Menos jugadas · Primer intento
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowLeaderboard(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-2">
              {communityStats && communityStats.topPlayers.length > 0 ? (
                communityStats.topPlayers.map((row, idx) => (
                  <div
                    key={`${row.username}-${idx}`}
                    className="flex items-center justify-between px-3.5 py-2.5 rounded-2xl bg-slate-50 border border-slate-100 text-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono-chess font-semibold text-slate-400 w-5">
                        {idx + 1}
                      </span>
                      <span className="font-semibold text-[#111318]">{row.username}</span>
                      {row.solvedOnAttempt === 1 && <span title="Al primer intento">⚡</span>}
                    </div>
                    <div className="flex items-center gap-2 font-mono-chess">
                      <span className="text-slate-400">M{row.bestMoves}</span>
                      <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#2B4ACB] font-semibold">
                        {row.bestCost}p
                      </span>
                    </div>
                  </div>
                ))
              ) : (
                <p className="text-sm text-center text-slate-400 py-8">
                  Aún nadie ha completado el desafío de hoy.
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* RULES MODAL */}
      {showRules && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowRules(false)}
        >
          <div
            className="bg-white rounded-3xl max-w-md w-full p-6 shadow-xl border border-slate-200 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#111318]">Cómo jugar</h2>
              <button
                type="button"
                onClick={() => setShowRules(false)}
                className="p-1.5 rounded-full hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs sm:text-sm text-slate-600 space-y-3 leading-relaxed">
              <p>
                Compra y coloca tus propias piezas blancas para dar jaque mate en{' '}
                <strong className="text-[#111318]">1 o 2 jugadas</strong> gastando el{' '}
                <strong className="text-[#2B4ACB]">menor presupuesto posible</strong>.
              </p>
              <div className="grid grid-cols-5 gap-1.5 text-center bg-slate-50 p-2.5 rounded-2xl font-mono-chess text-xs text-slate-700 border border-slate-100">
                <div>Peón 1p</div>
                <div>Caballo 3p</div>
                <div>Alfil 3p</div>
                <div>Torre 5p</div>
                <div>Dama 9p</div>
              </div>
              <ul className="list-disc pl-4 space-y-1.5 text-xs text-slate-500">
                <li>El rey negro no puede empezar ya en jaque.</li>
                <li>Los peones solo se colocan entre las filas 2 y 6.</li>
                <li>
                  Las casillas marcadas con <strong className="text-rose-500">✕</strong> no permiten
                  colocar piezas al inicio, pero sí mover a ellas después.
                </li>
                <li>
                  <strong className="text-[#111318]">Diario:</strong> máximo 3 intentos al día.
                </li>
                <li>
                  <strong className="text-[#111318]">Historia:</strong> una aventura nueva de 9
                  niveles cada semana, sin límite de intentos.
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
