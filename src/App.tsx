import { useCallback, useEffect, useMemo, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import {
  Award,
  BookOpen,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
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
import { ChessPieceSvg } from './components/ChessPieceSvg';
import { ChessScene3D } from './components/ChessScene3D';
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
  const [viewMode, setViewMode] = useState<'3d' | 'top'>('3d');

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
      setLoadError(err instanceof Error ? err.message : 'No se pudo cargar el servidor.');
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

  // Reset board state whenever switching active puzzle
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
      setFeedbackBanner('Selecciona primero una pieza del estuche inferior.');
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
      setFeedbackBanner(err instanceof Error ? err.message : 'No se pudo sellar.');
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

    // Story level share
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
        // Fallback to clipboard copy if user dismissed or unsupported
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
      <div className="min-h-dvh felt-bg flex items-center justify-center p-6">
        <div className="text-center space-y-2">
          <p className="font-serif-display text-2xl text-[#efe7d6]">Budget Mate</p>
          <p className="text-sm text-[#a39b8b]">Preparando el tablero del club…</p>
        </div>
      </div>
    );
  }

  if (loadError || !boot) {
    return (
      <div className="min-h-dvh felt-bg flex items-center justify-center p-6">
        <div className="vellum-sheet rounded-2xl p-6 max-w-sm w-full text-center space-y-4 shadow-2xl">
          <h1 className="font-serif-display text-xl font-semibold">Conexión interrumpida</h1>
          <p className="text-sm text-[#5c5448]">{loadError}</p>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void refreshBootstrap();
            }}
            className="w-full py-2.5 rounded-xl bg-[#231710] text-[#efe7d6] font-semibold text-sm cursor-pointer"
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  const storyProgressMap: Record<string, StoryLevelProgressDto> = boot.story.progress;

  return (
    <div className="min-h-dvh felt-bg flex flex-col text-[#efe7d6]">
      {/* Top Club Navigation */}
      <header className="sticky top-0 z-30 bg-[#1a120c]/95 backdrop-blur-md border-b border-[#3a281c]">
        <div className="max-w-xl mx-auto px-3.5 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-full brass-coin flex items-center justify-center shrink-0 font-serif-display font-bold text-base">
              ♚
            </div>
            <div className="truncate">
              <h1 className="font-serif-display font-semibold text-lg leading-none tracking-tight text-[#f5eedf]">
                Budget Mate
              </h1>
              <p className="text-[11px] text-[#b5a790] mt-0.5 truncate">
                {boot.streak > 0
                  ? `Racha de ${boot.streak} ${boot.streak === 1 ? 'día' : 'días'}`
                  : 'La economía del jaque mate'}
              </p>
            </div>
          </div>

          {/* Two Game Modes Switcher */}
          <nav className="flex items-center bg-[#120c08] p-1 rounded-xl border border-[#362418]">
            <button
              type="button"
              onClick={() => setActiveTab('daily')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === 'daily'
                  ? 'bg-[#efe7d6] text-[#1a1815] shadow'
                  : 'text-[#bbaea0] hover:text-[#efe7d6]'
              }`}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Diario</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('story')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                activeTab === 'story'
                  ? 'bg-[#efe7d6] text-[#1a1815] shadow'
                  : 'text-[#bbaea0] hover:text-[#efe7d6]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Historia</span>
            </button>
          </nav>

          {/* Actions: Ranking, Account, Rules */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowLeaderboard(true)}
              className="p-2 rounded-lg bg-[#281b12] hover:bg-[#342318] border border-[#422e20] text-[#dfb35c] transition cursor-pointer"
              title="Clasificación del día"
            >
              <Trophy className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthError(null);
                setShowAuthModal(true);
              }}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#281b12] hover:bg-[#342318] border border-[#422e20] text-xs font-medium text-[#efe7d6] transition cursor-pointer"
              title="Cuenta opcional para guardar tu progreso"
            >
              <User className="w-3.5 h-3.5 text-[#c89b45]" />
              <span className="hidden sm:inline max-w-[84px] truncate">
                {boot.user.username ?? 'Guardar'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setShowRules(true)}
              className="p-2 rounded-lg bg-[#281b12] hover:bg-[#342318] border border-[#422e20] text-[#c7baa5] transition cursor-pointer"
              title="Reglas del club"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Workspace */}
      <main className="flex-1 max-w-xl w-full mx-auto px-3.5 py-3 flex flex-col gap-3">
        {/* STORY MODE: CHAPTER & 9-LEVEL MAP VIEW */}
        {activeTab === 'story' && !activeStoryLevel && (
          <div className="space-y-3.5">
            {/* Weekly Chapters Tabs */}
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
                    className={`shrink-0 text-left px-3.5 py-2.5 rounded-xl border transition cursor-pointer ${
                      isSelected
                        ? 'bg-[#2a1c13] border-[#c89b45] text-[#f5eedf] shadow-lg'
                        : 'bg-[#18261e]/80 border-[#283b30] text-[#b4c0b8] hover:border-[#3e5949]'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span className="font-serif-display font-semibold text-sm">
                        Semana {week.weekNumber}
                      </span>
                      {!week.unlocked ? (
                        <span className="inline-flex items-center gap-1 text-[11px] px-1.5 py-0.5 rounded bg-[#101914] text-[#96a39a]">
                          <Lock className="w-3 h-3" />
                          {formatUnlockDateEs(week.unlockDate)}
                        </span>
                      ) : (
                        <span className="text-[11px] font-mono-chess text-[#dfb35c]">
                          {earned}/27 🪙
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#b5a790] mt-0.5">{week.title}</p>
                  </button>
                );
              })}
            </div>

            {/* Selected Week Vellum Scoresheet */}
            {selectedWeek && (
              <div className="vellum-sheet rounded-2xl p-4 sm:p-5 shadow-2xl border border-[#c8b99e]">
                <div className="flex items-start justify-between gap-3 border-b border-[#d4c6ac] pb-3.5">
                  <div>
                    <p className="text-xs font-semibold text-[#7a684b]">
                      Aventura semanal · 9 niveles
                    </p>
                    <h2 className="font-serif-display text-2xl font-semibold text-[#1a1815] mt-0.5">
                      {selectedWeek.title}
                    </h2>
                    <p className="text-xs text-[#544c40] mt-1">{selectedWeek.subtitle}</p>
                  </div>
                  {!selectedWeek.unlocked && (
                    <div className="shrink-0 px-3 py-1.5 rounded-lg bg-[#231710] text-[#efe7d6] text-xs font-semibold flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5 text-[#dfb35c]" />
                      <span>Estreno {formatUnlockDateEs(selectedWeek.unlockDate)}</span>
                    </div>
                  )}
                </div>

                {/* 3x3 Grid of the 9 Levels */}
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
                        className={`text-left p-3 rounded-xl border transition flex flex-col justify-between min-h-[104px] ${
                          !canPlay
                            ? 'bg-[#e3dac6]/70 border-[#cfc3aa] opacity-60 cursor-not-allowed'
                            : prog
                            ? 'bg-[#faf5ea] border-[#b89249] hover:shadow-md cursor-pointer'
                            : 'bg-[#f6efe0] border-[#c8b899] hover:border-[#231710] cursor-pointer'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="font-serif-display font-semibold text-sm text-[#1a1815] leading-snug">
                            {lvl.title}
                          </span>
                          {!canPlay && <Lock className="w-3.5 h-3.5 text-[#7c7262] shrink-0 mt-0.5" />}
                        </div>

                        <div className="mt-3 flex items-end justify-between">
                          <span className="text-[11px] text-[#665c4e]">
                            Óptimo {lvl.optimalCost} pts
                          </span>

                          {prog ? (
                            <div className="flex items-center gap-1">
                              <span className="font-mono-chess text-xs font-semibold text-[#231710] mr-1">
                                {prog.bestCost}p
                              </span>
                              {[1, 2, 3].map((m) => (
                                <span
                                  key={m}
                                  className={`w-3 h-3 rounded-full inline-block ${
                                    m <= prog.medals
                                      ? 'brass-coin'
                                      : 'bg-[#d5c8b0] border border-[#b8aa90]'
                                  }`}
                                />
                              ))}
                            </div>
                          ) : canPlay ? (
                            <span className="text-xs font-semibold text-[#8c5b20]">Jugar →</span>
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

        {/* ACTIVE BOARD VIEW (Daily Challenge OR Selected Story Level) */}
        {currentPuzzle && (
          <>
            {/* Puzzle Title & Seals Bar */}
            <div className="flex items-center justify-between gap-2 bg-[#1a2b22]/85 border border-[#2b4235] rounded-2xl px-3.5 py-2.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  {activeTab === 'story' && (
                    <button
                      type="button"
                      onClick={() => setActiveStoryLevelId(null)}
                      className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#dfb35c] hover:underline cursor-pointer mr-1"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      Mapa
                    </button>
                  )}
                  <h2 className="font-serif-display font-semibold text-base sm:text-lg text-[#f5eedf] truncate">
                    {activeTab === 'daily'
                      ? `Diario #${boot.daily.dayNumber} · ${currentPuzzle.title}`
                      : currentPuzzle.title}
                  </h2>
                </div>
                <p className="text-xs text-[#b7c4bc] truncate mt-0.5">{currentPuzzle.subtitle}</p>
              </div>

              {/* Right side: 3 Official Seals in Daily, or Par/Optimal in Story */}
              {activeTab === 'daily' && dailyProgress ? (
                <div className="shrink-0 flex flex-col items-end">
                  <span className="text-[11px] text-[#b7c4bc]">
                    {dailyProgress.sealed ? 'Tarjeta sellada' : 'Intentos hoy'}
                  </span>
                  <div className="flex items-center gap-1.5 mt-1">
                    {[1, 2, 3].map((idx) => {
                      const used = idx <= dailyProgress.attemptsUsed;
                      const wonOnThis =
                        dailyProgress.solved && dailyProgress.solvedOnAttempt === idx;
                      return (
                        <span
                          key={idx}
                          title={`Intento ${idx} de 3`}
                          className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold transition ${
                            wonOnThis
                              ? 'brass-coin'
                              : used
                              ? 'bg-[#9e2b25] text-[#f8e6e5] shadow-inner'
                              : 'border border-[#c89b45]/70 bg-[#101b15]'
                          }`}
                        >
                          {wonOnThis ? '★' : used ? '×' : ''}
                        </span>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="shrink-0 text-right">
                  <span className="text-[11px] text-[#b7c4bc] block">Par {currentPuzzle.parCost}p</span>
                  <span className="text-xs font-semibold text-[#dfb35c]">
                    Óptimo {currentPuzzle.optimalCost} pts
                  </span>
                </div>
              )}
            </div>

            {/* Budget Ledger & Camera Toggle Strip */}
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs text-[#b7c4bc]">Presupuesto:</span>
                  <span className="font-mono-chess font-semibold text-sm px-2 py-0.5 rounded-lg bg-[#231710] border border-[#453020] text-[#dfb35c]">
                    {budget} pts
                  </span>
                </div>
                <span className="text-xs text-[#9cb0a3]">
                  Óptimo:{' '}
                  <strong className="font-mono-chess text-[#efe7d6]">
                    {currentPuzzle.optimalCost} pts
                  </strong>
                </span>
              </div>

              <div className="flex items-center gap-2">
                {activeTab === 'story' && currentPuzzle.hint && phase === 'setup' && (
                  <button
                    type="button"
                    onClick={() => setShowHint((h) => !h)}
                    className="text-xs text-[#dfb35c] hover:underline cursor-pointer"
                  >
                    {showHint ? 'Ocultar pista' : 'Pista'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setViewMode((v) => (v === '3d' ? 'top' : '3d'))}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#1a2b22] hover:bg-[#22382c] border border-[#2f4a3b] text-xs text-[#dfe8e2] transition cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5 text-[#c89b45]" />
                  <span>{viewMode === '3d' ? 'Cenital' : 'Vista 3D'}</span>
                </button>
              </div>
            </div>

            {showHint && currentPuzzle.hint && phase === 'setup' && (
              <div className="rounded-xl px-3.5 py-2 text-xs bg-[#261b12] border border-[#5c4228] text-[#ebd9b9]">
                {currentPuzzle.hint}
              </div>
            )}

            {(feedbackBanner || (placedPieces.length > 0 && !setupValidation.valid && phase === 'setup')) && (
              <div className="rounded-xl px-3.5 py-2 text-xs bg-[#401715] border border-[#8c322d] text-[#f7dbd9]">
                {feedbackBanner || setupValidation.error}
              </div>
            )}

            {/* 3D Sculpted Chess Table */}
            <ChessScene3D
              pieces={displayedPieces}
              forbiddenSquares={currentPuzzle.forbiddenSquares}
              selectedSquare={selectedSquare}
              legalTargetSquares={legalTargetSquares}
              lastMove={lastMove}
              checkSquare={checkSquare}
              mode={phase}
              viewMode={viewMode}
              onSquareClick={handleBoardClick}
            />

            {/* DAILY SEALED SUMMARY CARD (when all 3 tries used or card sealed) */}
            {isDailyFinishedForToday && dailyProgress && (
              <div className="vellum-sheet rounded-2xl p-4 sm:p-5 shadow-2xl border border-[#c8b99e] space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#7a684b]">
                      Planilla oficial · Diario #{boot.daily.dayNumber}
                    </p>
                    <h3 className="font-serif-display text-xl font-semibold text-[#1a1815] mt-0.5">
                      {dailyProgress.solved
                        ? dailyProgress.bestCost! <= currentPuzzle.optimalCost
                          ? 'Presupuesto óptimo sellado'
                          : 'Jaque mate registrado'
                        : 'Tres intentos agotados'}
                    </h3>
                    <p className="text-xs text-[#544c40] mt-1">
                      {dailyProgress.solved
                        ? `Mejor marca hoy: ${dailyProgress.bestCost} pts en ${
                            dailyProgress.bestMoves
                          } ${dailyProgress.bestMoves === 1 ? 'jugada' : 'jugadas'} (intento ${
                            dailyProgress.solvedOnAttempt
                          }/3).`
                        : 'Mañana tendrás un nuevo tablero diario. Mientras tanto puedes avanzar en el Modo Historia.'}
                    </p>
                  </div>

                  {dailyProgress.solved && dailyProgress.bestCost !== null && (
                    <div className="shrink-0 -rotate-3 border-2 border-[#9e2b25] text-[#9e2b25] px-2.5 py-1 rounded font-serif-display font-bold text-xs uppercase tracking-wide">
                      {dailyProgress.bestCost <= currentPuzzle.optimalCost
                        ? `Óptimo · ${dailyProgress.bestCost}p`
                        : `Sellado · ${dailyProgress.bestCost}p`}
                    </div>
                  )}
                </div>

                {/* Live Community Histogram */}
                {communityStats && communityStats.histogram.length > 0 && (
                  <div className="bg-[#e5dcc8]/80 rounded-xl p-3 space-y-1.5 border border-[#cfc2a9]">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#332d24]">
                        Presupuestos del club hoy ({communityStats.totalSolved})
                      </span>
                      {communityStats.betterThanPct !== null && dailyProgress.solved && (
                        <span className="font-semibold text-[#7c5118]">
                          Mejor que el {communityStats.betterThanPct}%
                        </span>
                      )}
                    </div>
                    <div className="space-y-1">
                      {communityStats.histogram.map((bar) => {
                        const maxCount = Math.max(
                          1,
                          ...communityStats.histogram.map((b) => b.count)
                        );
                        const widthPct = Math.max(8, Math.round((bar.count / maxCount) * 100));
                        const isMine = dailyProgress.bestCost === bar.cost;
                        return (
                          <div key={bar.cost} className="flex items-center gap-2 text-xs">
                            <span className="font-mono-chess w-11 text-right text-[#473f33]">
                              {bar.cost} pts
                            </span>
                            <div className="flex-1 bg-[#d6cbb4] rounded-full h-3 overflow-hidden">
                              <div
                                style={{ width: `${widthPct}%` }}
                                className={`h-full rounded-full ${
                                  isMine ? 'bg-[#9e2b25]' : 'bg-[#6e5233]'
                                }`}
                              />
                            </div>
                            <span className="font-mono-chess w-6 text-[#5c5243]">{bar.count}</span>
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
                    className="flex-1 py-2.5 px-4 rounded-xl bg-[#231710] hover:bg-[#332218] text-[#efe7d6] font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Share2 className="w-4 h-4 text-[#dfb35c]" />
                    <span>Compartir sin spoilers</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleShare(true)}
                    className="py-2.5 px-3.5 rounded-xl bg-[#dfd4bc] hover:bg-[#d3c6aa] text-[#1a1815] font-semibold text-sm flex items-center gap-1.5 transition cursor-pointer"
                    title="Copiar resultado"
                  >
                    {copiedToast ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedToast ? 'Copiado' : 'Copiar'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('story')}
                    className="py-2.5 px-3.5 rounded-xl bg-[#dfd4bc] hover:bg-[#d3c6aa] text-[#1a1815] font-semibold text-sm transition cursor-pointer"
                  >
                    Ir a Historia →
                  </button>
                </div>
              </div>
            )}

            {/* SETUP CONTROLS: THE WOODEN PIECE CASE */}
            {phase === 'setup' && !isDailyFinishedForToday && (
              <div className="wood-case rounded-2xl p-3 border border-[#422e20] space-y-2.5">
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
                            ? 'bg-[#3b2819] border-[#dfb35c] shadow-[0_0_0_1px_rgba(223,179,92,0.35)]'
                            : 'bg-[#1a110b]/80 border-[#332217] hover:border-[#523827]'
                        }`}
                      >
                        <div className="w-7 h-7">
                          <ChessPieceSvg type={type} color="w" />
                        </div>
                        <span className="text-[11px] font-medium text-[#e8decb] mt-0.5">
                          {PIECE_NAMES_ES[type]}
                        </span>
                        <span className="mt-1 px-2 py-0.5 rounded-full brass-coin font-mono-chess text-[10px] font-bold leading-none">
                          {PIECE_COSTS[type]}p
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#b5a58e] px-1">
                  <span>Toca el tablero para colocar o retirar piezas</span>
                  <span>Peones: filas 2–6</span>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPlacedPieces([]);
                      setFeedbackBanner(null);
                    }}
                    disabled={placedPieces.length === 0}
                    className="px-3.5 py-2.5 rounded-xl bg-[#18100a] hover:bg-[#241810] border border-[#3b281c] disabled:opacity-40 text-xs font-semibold text-[#d9ccb8] flex items-center gap-1.5 transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Vaciar</span>
                  </button>

                  <button
                    type="button"
                    disabled={!setupValidation.valid || submitting}
                    onClick={() => void handleStartAttack()}
                    className="flex-1 py-2.5 px-4 rounded-xl brass-coin disabled:opacity-35 disabled:cursor-not-allowed font-bold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <span>
                      {!setupValidation.valid
                        ? 'Prepara tu ataque'
                        : activeTab === 'daily'
                        ? `Lanzar ataque · Sello ${(dailyProgress?.attemptsUsed ?? 0) + 1}/3 (${budget} pts)`
                        : `Probar ataque (${budget} pts)`}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* PLAYING CONTROLS: LIVE SCORESHEET */}
            {phase === 'playing' && (
              <div className="vellum-sheet rounded-2xl p-3.5 border border-[#c8b99e] flex items-center justify-between gap-3 shadow-lg">
                <div>
                  <p className="text-xs font-semibold text-[#1a1815]">
                    {movesLeft === 2
                      ? 'Tu turno: da jaque mate en 1 o 2 jugadas'
                      : 'Última jugada: remata al rey negro'}
                  </p>
                  <p className="font-mono-chess text-xs text-[#695d4c] mt-0.5">
                    {sanHistory.length > 0 ? `Planilla: ${sanHistory.join(' ')}` : 'Selecciona una pieza blanca para mover'}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {activeTab === 'story' && (
                    <button
                      type="button"
                      onClick={handleStoryRetryMoves}
                      className="px-3 py-2 rounded-xl bg-[#dfd4bc] hover:bg-[#d2c5a9] text-[#1a1815] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reiniciar</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleBackToSetup}
                    className="px-3 py-2 rounded-xl bg-[#231710] text-[#efe7d6] text-xs font-semibold cursor-pointer"
                  >
                    {activeTab === 'daily' ? 'Rendirse en este sello' : 'Editar piezas'}
                  </button>
                </div>
              </div>
            )}

            {/* VICTORY CERTIFICATE */}
            {phase === 'won' && (
              <div className="vellum-sheet rounded-2xl p-4 sm:p-5 border border-[#c8b99e] shadow-2xl space-y-3.5">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#7a684b]">
                      {activeTab === 'daily'
                        ? `Jaque mate · Diario #${boot.daily.dayNumber}`
                        : `Nivel superado · ${selectedWeek?.title}`}
                    </p>
                    <h3 className="font-serif-display text-xl font-semibold text-[#1a1815] mt-0.5">
                      {budget <= currentPuzzle.optimalCost
                        ? '¡Presupuesto mínimo alcanzado!'
                        : '¡Rey negro derribado!'}
                    </h3>
                    <p className="text-xs text-[#544c40] mt-1">
                      Inversión de <strong>{budget} pts</strong> (Óptimo: {currentPuzzle.optimalCost}{' '}
                      pts) · <span className="font-mono-chess">{sanHistory.join(' ')}</span>
                    </p>
                  </div>

                  <div className="shrink-0 -rotate-3 border-2 border-[#9e2b25] text-[#9e2b25] px-2.5 py-1 rounded font-serif-display font-bold text-xs uppercase">
                    {budget <= currentPuzzle.optimalCost ? 'Óptimo' : `${budget} pts`}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void handleShare(false)}
                    className="flex-1 py-2.5 px-3.5 rounded-xl bg-[#231710] hover:bg-[#332218] text-[#efe7d6] font-semibold text-sm flex items-center justify-center gap-2 transition cursor-pointer"
                  >
                    <Share2 className="w-4 h-4 text-[#dfb35c]" />
                    <span>Compartir</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleShare(true)}
                    className="py-2.5 px-3 rounded-xl bg-[#dfd4bc] hover:bg-[#d3c6aa] text-[#1a1815] font-semibold text-sm flex items-center gap-1.5 transition cursor-pointer"
                  >
                    {copiedToast ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedToast ? 'Copiado' : 'Copiar'}</span>
                  </button>

                  {/* If Daily mode and player still has attempts left & hasn't hit optimal yet */}
                  {activeTab === 'daily' &&
                    dailyProgress &&
                    !dailyProgress.sealed &&
                    dailyProgress.attemptsUsed < 3 && (
                      <>
                        <button
                          type="button"
                          onClick={() => setPhase('setup')}
                          className="py-2.5 px-3 rounded-xl brass-coin font-bold text-xs cursor-pointer"
                        >
                          Mejorar marca ({3 - dailyProgress.attemptsUsed} sello restante)
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSealDailyCard()}
                          className="py-2.5 px-3 rounded-xl bg-[#dfd4bc] text-[#1a1815] font-semibold text-xs cursor-pointer"
                        >
                          Plantarse
                        </button>
                      </>
                    )}

                  {/* Story mode progression */}
                  {activeTab === 'story' && selectedWeek && activeStoryLevel && (
                    <>
                      {budget > currentPuzzle.optimalCost && (
                        <button
                          type="button"
                          onClick={() => setPhase('setup')}
                          className="py-2.5 px-3 rounded-xl bg-[#dfd4bc] text-[#1a1815] font-semibold text-sm cursor-pointer"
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
                            className="py-2.5 px-3.5 rounded-xl brass-coin font-bold text-sm flex items-center gap-1 cursor-pointer"
                          >
                            <span>Siguiente</span>
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setActiveStoryLevelId(null)}
                            className="py-2.5 px-3.5 rounded-xl brass-coin font-bold text-sm cursor-pointer"
                          >
                            Volver al capítulo
                          </button>
                        );
                      })()}
                    </>
                  )}
                </div>
              </div>
            )}

            {/* FAILED ATTEMPT CARD */}
            {phase === 'lost' && (
              <div className="vellum-sheet rounded-2xl p-4 border border-[#9e2b25] shadow-xl space-y-3">
                <div>
                  <h3 className="font-serif-display text-lg font-semibold text-[#871f1a]">
                    Ataque rechazado
                  </h3>
                  <p className="text-xs text-[#4a4237] mt-1">
                    {setupHasMate.hasMate
                      ? `Tu colocación SÍ tenía mate forzado en ${setupHasMate.mateIn}, pero la jugada elegida dejó escapar al rey.`
                      : 'Con esa disposición de piezas el rey negro logra escapar a las 2 jugadas.'}
                  </p>
                </div>

                <div className="flex gap-2">
                  {activeTab === 'story' && (
                    <button
                      type="button"
                      onClick={handleStoryRetryMoves}
                      className="flex-1 py-2.5 px-3 rounded-xl bg-[#dfd4bc] text-[#1a1815] font-semibold text-xs cursor-pointer"
                    >
                      Reintentar jugadas
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPhase('setup')}
                    className="flex-1 py-2.5 px-3 rounded-xl bg-[#231710] text-[#efe7d6] font-semibold text-xs cursor-pointer"
                  >
                    {activeTab === 'daily' && (dailyProgress?.attemptsUsed ?? 0) >= 3
                      ? 'Ver planilla final'
                      : 'Volver al tablero'}
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* OPTIONAL ACCOUNT MODAL */}
      {showAuthModal && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowAuthModal(false)}
        >
          <div
            className="vellum-sheet rounded-2xl max-w-sm w-full p-5 shadow-2xl border border-[#c8b99e] space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif-display text-xl font-semibold text-[#1a1815]">
                {boot.user.isGuest ? 'Guardar progreso en el club' : 'Ficha de socio'}
              </h2>
              <button
                type="button"
                onClick={() => setShowAuthModal(false)}
                className="p-1 rounded-lg hover:bg-black/5 text-[#5c5448] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!boot.user.isGuest ? (
              <div className="space-y-4">
                <div className="p-3.5 rounded-xl bg-[#e4dac5] border border-[#cbbda2]">
                  <p className="text-xs text-[#615749]">Sesión activa como</p>
                  <p className="font-serif-display text-lg font-semibold text-[#1a1815]">
                    {boot.user.username}
                  </p>
                  <p className="text-xs text-[#544c40] mt-1">
                    Tu progreso en Historia, racha y clasificación diaria se sincronizan en todos
                    tus dispositivos.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleLogout()}
                  className="w-full py-2.5 rounded-xl bg-[#231710] text-[#efe7d6] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Cerrar sesión</span>
                </button>
              </div>
            ) : (
              <form onSubmit={(e) => void handleAuthSubmit(e)} className="space-y-3">
                <p className="text-xs text-[#544c40]">
                  No necesitas cuenta para jugar. Si creas una, todo tu progreso actual de invitado
                  se vinculará automáticamente y aparecerás con tu nombre en la clasificación.
                </p>

                <div className="flex rounded-xl bg-[#e2d8c3] p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthMode('register');
                      setAuthError(null);
                    }}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      authMode === 'register' ? 'bg-[#231710] text-[#efe7d6]' : 'text-[#544c40]'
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
                    className={`flex-1 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                      authMode === 'login' ? 'bg-[#231710] text-[#efe7d6]' : 'text-[#544c40]'
                    }`}
                  >
                    Ya tengo cuenta
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#383229] mb-1">
                    Nombre en el club
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    maxLength={20}
                    value={authUsername}
                    onChange={(e) => setAuthUsername(e.target.value)}
                    placeholder="Ej. Capablanca"
                    className="w-full px-3 py-2 rounded-xl bg-[#faf5ea] border border-[#c4b59b] text-sm text-[#1a1815] focus:outline-none focus:border-[#231710]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#383229] mb-1">
                    Contraseña
                  </label>
                  <input
                    type="password"
                    required
                    minLength={4}
                    value={authPassword}
                    onChange={(e) => setAuthPassword(e.target.value)}
                    placeholder="Mínimo 4 caracteres"
                    className="w-full px-3 py-2 rounded-xl bg-[#faf5ea] border border-[#c4b59b] text-sm text-[#1a1815] focus:outline-none focus:border-[#231710]"
                  />
                </div>

                {authError && (
                  <p className="text-xs font-semibold text-[#9e2b25]">{authError}</p>
                )}

                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full py-2.5 rounded-xl bg-[#231710] hover:bg-[#332218] text-[#efe7d6] font-semibold text-sm cursor-pointer"
                >
                  {authBusy
                    ? 'Guardando…'
                    : authMode === 'register'
                    ? 'Guardar mi progreso'
                    : 'Entrar'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}

      {/* DAILY LEADERBOARD & COMMUNITY MODAL */}
      {showLeaderboard && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowLeaderboard(false)}
        >
          <div
            className="vellum-sheet rounded-2xl max-w-md w-full max-h-[82dvh] flex flex-col shadow-2xl border border-[#c8b99e]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-4 border-b border-[#d4c6ac] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Award className="w-5 h-5 text-[#9e2b25]" />
                <div>
                  <h2 className="font-serif-display text-lg font-semibold text-[#1a1815] leading-none">
                    Clasificación · Diario #{boot.daily.dayNumber}
                  </h2>
                  <p className="text-xs text-[#615749] mt-1">
                    Ordenado por menor presupuesto, menos jugadas y primer intento
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowLeaderboard(false)}
                className="p-1 rounded-lg hover:bg-black/5 text-[#5c5448] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4">
              {communityStats && communityStats.topPlayers.length > 0 ? (
                <div className="space-y-1.5">
                  {communityStats.topPlayers.map((row, idx) => (
                    <div
                      key={`${row.username}-${idx}`}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#f7f0e2] border border-[#d8cbb2] text-xs"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="font-mono-chess font-bold text-[#7c5118] w-5">
                          #{idx + 1}
                        </span>
                        <span className="font-semibold text-[#1a1815]">{row.username}</span>
                        {row.solvedOnAttempt === 1 && (
                          <span title="Resuelto al primer intento">⚡</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 font-mono-chess">
                        <span className="text-[#695d4c]">M{row.bestMoves}</span>
                        <span className="px-2 py-0.5 rounded-full brass-coin font-bold">
                          {row.bestCost} pts
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-center text-[#5c5448] py-6">
                  Aún nadie ha sellado el desafío de hoy. ¡Sé el primero en abrir el marcador del
                  club!
                </p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* RULES MODAL */}
      {showRules && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setShowRules(false)}
        >
          <div
            className="vellum-sheet rounded-2xl max-w-md w-full p-5 shadow-2xl border border-[#c8b99e] space-y-3.5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="font-serif-display text-xl font-semibold text-[#1a1815]">
                Reglas de Budget Mate
              </h2>
              <button
                type="button"
                onClick={() => setShowRules(false)}
                className="p-1 rounded-lg hover:bg-black/5 text-[#5c5448] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="text-xs sm:text-sm text-[#363028] space-y-2.5 leading-relaxed">
              <p>
                Tu objetivo no es solo dar jaque mate en <strong>1 o 2 jugadas</strong>, sino
                comprar el <strong>ataque más barato posible</strong>.
              </p>
              <div className="grid grid-cols-5 gap-1.5 text-center bg-[#e5dcc8] p-2.5 rounded-xl font-mono-chess text-xs">
                <div>Peón 1p</div>
                <div>Caballo 3p</div>
                <div>Alfil 3p</div>
                <div>Torre 5p</div>
                <div>Dama 9p</div>
              </div>
              <ul className="list-disc pl-4 space-y-1 text-xs text-[#4a4237]">
                <li>
                  <strong>Sin jaque inicial:</strong> el rey negro no puede empezar ya amenazado.
                </li>
                <li>
                  <strong>Ley de infantería:</strong> los peones solo se despliegan en las filas 2 a
                  6 (nunca directamente en 7ª fila).
                </li>
                <li>
                  <strong>Casillas vigiladas (✕):</strong> no puedes colocar piezas encima al
                  inicio, aunque sí mover a ellas durante el ataque.
                </li>
                <li>
                  <strong>Desafío Diario:</strong> dispones de <strong>3 sellos (intentos)</strong>{' '}
                  al día para lograr y rebajar tu marca oficial.
                </li>
                <li>
                  <strong>Modo Historia:</strong> cada semana se estrena una aventura de{' '}
                  <strong>9 niveles</strong> sin límite de intentos.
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
