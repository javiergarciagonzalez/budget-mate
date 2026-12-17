import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import express, { type Request, type Response } from 'express';
import {
  getDailyPuzzleForDate,
  isWeekUnlocked,
  STORY_WEEKS,
} from '../src/data/puzzles';
import {
  validateSetupPosition,
  verifyCompletedSolution,
} from '../src/engine/budgetSolver';
import type { BoardPiece } from '../src/types/chess';

const PORT = Number(process.env.PORT || 3000);
const DB_PATH =
  process.env.DATABASE_PATH || path.join(process.cwd(), 'data', 'budgetmate.db');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS players (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE COLLATE NOCASE,
    password_hash TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS daily_progress (
    player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    date_key TEXT NOT NULL,
    puzzle_id TEXT NOT NULL,
    attempts_used INTEGER NOT NULL DEFAULT 0,
    solved INTEGER NOT NULL DEFAULT 0,
    sealed INTEGER NOT NULL DEFAULT 0,
    best_cost INTEGER,
    best_moves INTEGER,
    solved_on_attempt INTEGER,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (player_id, date_key)
  );

  CREATE TABLE IF NOT EXISTS story_progress (
    player_id TEXT NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    week_id TEXT NOT NULL,
    level_id TEXT NOT NULL,
    best_cost INTEGER NOT NULL,
    best_moves INTEGER NOT NULL,
    medals INTEGER NOT NULL,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (player_id, level_id)
  );
`);

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, hashHex] = stored.split(':');
  if (!salt || !hashHex) return false;
  const hashBuf = Buffer.from(hashHex, 'hex');
  const derived = crypto.scryptSync(password, salt, 64);
  if (hashBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(hashBuf, derived);
}

interface PlayerRow {
  id: string;
  username: string | null;
}

function resolvePlayer(req: Request, createGuestIfMissing = true): PlayerRow | null {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) {
      const row = db
        .prepare(
          `SELECT p.id, p.username
           FROM sessions s
           JOIN players p ON p.id = s.player_id
           WHERE s.token = ?`
        )
        .get(token) as PlayerRow | undefined;
      if (row) return row;
    }
  }

  const guestToken = String(req.headers['x-guest-token'] || '').trim();
  if (!guestToken || guestToken.length < 8 || guestToken.length > 80) {
    return null;
  }

  const existing = db
    .prepare('SELECT id, username FROM players WHERE id = ?')
    .get(guestToken) as PlayerRow | undefined;
  if (existing) return existing;

  if (!createGuestIfMissing) return null;

  const now = new Date().toISOString();
  db.prepare('INSERT INTO players (id, username, password_hash, created_at) VALUES (?, NULL, NULL, ?)').run(
    guestToken,
    now
  );
  return { id: guestToken, username: null };
}

function mergeGuestIntoAccount(guestId: string, accountId: string) {
  if (!guestId || guestId === accountId) return;

  const guestRow = db
    .prepare('SELECT id, username FROM players WHERE id = ?')
    .get(guestId) as PlayerRow | undefined;
  // Only merge if guestRow is an anonymous guest
  if (!guestRow || guestRow.username !== null) return;

  // Merge story_progress
  const guestStories = db
    .prepare('SELECT week_id, level_id, best_cost, best_moves, medals, updated_at FROM story_progress WHERE player_id = ?')
    .all(guestId) as Array<{
    week_id: string;
    level_id: string;
    best_cost: number;
    best_moves: number;
    medals: number;
    updated_at: string;
  }>;

  for (const gs of guestStories) {
    const existing = db
      .prepare('SELECT best_cost, best_moves, medals FROM story_progress WHERE player_id = ? AND level_id = ?')
      .get(accountId, gs.level_id) as { best_cost: number; best_moves: number; medals: number } | undefined;

    if (!existing) {
      db.prepare(
        `INSERT INTO story_progress (player_id, week_id, level_id, best_cost, best_moves, medals, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      ).run(accountId, gs.week_id, gs.level_id, gs.best_cost, gs.best_moves, gs.medals, gs.updated_at);
    } else if (
      gs.best_cost < existing.best_cost ||
      (gs.best_cost === existing.best_cost && gs.best_moves < existing.best_moves)
    ) {
      db.prepare(
        `UPDATE story_progress
         SET best_cost = ?, best_moves = ?, medals = MAX(medals, ?), updated_at = ?
         WHERE player_id = ? AND level_id = ?`
      ).run(gs.best_cost, gs.best_moves, gs.medals, gs.updated_at, accountId, gs.level_id);
    }
  }

  // Merge daily_progress
  const guestDailies = db
    .prepare(
      'SELECT date_key, puzzle_id, attempts_used, solved, sealed, best_cost, best_moves, solved_on_attempt, updated_at FROM daily_progress WHERE player_id = ?'
    )
    .all(guestId) as Array<{
    date_key: string;
    puzzle_id: string;
    attempts_used: number;
    solved: number;
    sealed: number;
    best_cost: number | null;
    best_moves: number | null;
    solved_on_attempt: number | null;
    updated_at: string;
  }>;

  for (const gd of guestDailies) {
    const existing = db
      .prepare('SELECT solved, best_cost FROM daily_progress WHERE player_id = ? AND date_key = ?')
      .get(accountId, gd.date_key) as { solved: number; best_cost: number | null } | undefined;

    if (!existing) {
      db.prepare(
        `INSERT INTO daily_progress
         (player_id, date_key, puzzle_id, attempts_used, solved, sealed, best_cost, best_moves, solved_on_attempt, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        accountId,
        gd.date_key,
        gd.puzzle_id,
        gd.attempts_used,
        gd.solved,
        gd.sealed,
        gd.best_cost,
        gd.best_moves,
        gd.solved_on_attempt,
        gd.updated_at
      );
    }
  }
}

function getDailyCommunityStats(dateKey: string, playerBestCost: number | null) {
  const histRows = db
    .prepare(
      `SELECT best_cost AS cost, COUNT(*) AS count
       FROM daily_progress
       WHERE date_key = ? AND solved = 1 AND best_cost IS NOT NULL
       GROUP BY best_cost
       ORDER BY best_cost ASC`
    )
    .all(dateKey) as Array<{ cost: number; count: number }>;

  const totalSolved = histRows.reduce((acc, r) => acc + Number(r.count), 0);

  let betterThanPct: number | null = null;
  if (playerBestCost !== null && totalSolved > 1) {
    const worseOrEqualOther = histRows
      .filter((r) => Number(r.cost) > playerBestCost)
      .reduce((acc, r) => acc + Number(r.count), 0);
    betterThanPct = Math.round((worseOrEqualOther / (totalSolved - 1)) * 100);
  }

  const topPlayers = db
    .prepare(
      `SELECT COALESCE(p.username, 'Invitado') AS username,
              p.username IS NOT NULL AS isRegistered,
              d.best_cost AS bestCost,
              d.best_moves AS bestMoves,
              d.solved_on_attempt AS solvedOnAttempt
       FROM daily_progress d
       JOIN players p ON p.id = d.player_id
       WHERE d.date_key = ? AND d.solved = 1 AND d.best_cost IS NOT NULL
       ORDER BY d.best_cost ASC, d.best_moves ASC, d.solved_on_attempt ASC, d.updated_at ASC
       LIMIT 15`
    )
    .all(dateKey);

  return {
    totalSolved,
    histogram: histRows.map((r) => ({ cost: Number(r.cost), count: Number(r.count) })),
    betterThanPct,
    topPlayers,
  };
}

function calculatePlayerStreak(playerId: string, todayKey: string): number {
  const solvedDates = db
    .prepare(
      `SELECT date_key FROM daily_progress
       WHERE player_id = ? AND solved = 1
       ORDER BY date_key DESC`
    )
    .all(playerId) as Array<{ date_key: string }>;

  if (solvedDates.length === 0) return 0;
  const set = new Set(solvedDates.map((d) => d.date_key));

  const cursor = new Date(`${todayKey}T00:00:00Z`);
  if (!set.has(todayKey)) {
    // Check if yesterday was solved (streak still alive today)
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }

  let streak = 0;
  while (true) {
    const y = cursor.getUTCFullYear();
    const m = String(cursor.getUTCMonth() + 1).padStart(2, '0');
    const d = String(cursor.getUTCDate()).padStart(2, '0');
    const key = `${y}-${m}-${d}`;
    if (set.has(key)) {
      streak++;
      cursor.setUTCDate(cursor.getUTCDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

const app = express();
app.use(express.json());

app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

app.get('/api/bootstrap', (req: Request, res: Response) => {
  const player = resolvePlayer(req, true);
  if (!player) {
    res.status(400).json({ error: 'Falta token de sesión o invitado.' });
    return;
  }

  const now = new Date();
  const { puzzle, dayNumber, dateKey } = getDailyPuzzleForDate(now);

  const dailyRow = db
    .prepare(
      `SELECT attempts_used, solved, sealed, best_cost, best_moves, solved_on_attempt
       FROM daily_progress
       WHERE player_id = ? AND date_key = ?`
    )
    .get(player.id, dateKey) as
    | {
        attempts_used: number;
        solved: number;
        sealed: number;
        best_cost: number | null;
        best_moves: number | null;
        solved_on_attempt: number | null;
      }
    | undefined;

  const progress = {
    attemptsUsed: dailyRow?.attempts_used ?? 0,
    solved: Boolean(dailyRow?.solved),
    sealed: Boolean(dailyRow?.sealed),
    bestCost: dailyRow?.best_cost ?? null,
    bestMoves: dailyRow?.best_moves ?? null,
    solvedOnAttempt: dailyRow?.solved_on_attempt ?? null,
  };

  const community = getDailyCommunityStats(dateKey, progress.bestCost);
  const streak = calculatePlayerStreak(player.id, dateKey);

  const storyRows = db
    .prepare(
      `SELECT level_id, best_cost, best_moves, medals
       FROM story_progress
       WHERE player_id = ?`
    )
    .all(player.id) as Array<{
    level_id: string;
    best_cost: number;
    best_moves: number;
    medals: number;
  }>;

  const storyMap: Record<string, { bestCost: number; bestMoves: number; medals: number }> = {};
  for (const r of storyRows) {
    storyMap[r.level_id] = {
      bestCost: Number(r.best_cost),
      bestMoves: Number(r.best_moves),
      medals: Number(r.medals),
    };
  }

  const weeks = STORY_WEEKS.map((w) => ({
    ...w,
    unlocked: isWeekUnlocked(w, now),
  }));

  res.json({
    user: {
      id: player.id,
      username: player.username,
      isGuest: player.username === null,
    },
    streak,
    daily: {
      dateKey,
      dayNumber,
      puzzle,
      progress,
      community,
    },
    story: {
      weeks,
      progress: storyMap,
    },
  });
});

app.post('/api/auth/register', (req: Request, res: Response) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');

  if (!/^[a-zA-Z0-9_.-]{3,20}$/.test(username)) {
    res.status(400).json({
      error: 'El nombre debe tener entre 3 y 20 caracteres (letras, números, guion o punto).',
    });
    return;
  }
  if (password.length < 4) {
    res.status(400).json({ error: 'La contraseña debe tener al menos 4 caracteres.' });
    return;
  }

  const taken = db
    .prepare('SELECT id FROM players WHERE username = ?')
    .get(username) as { id: string } | undefined;
  if (taken) {
    res.status(409).json({ error: 'Ese nombre de jugador ya está ocupado.' });
    return;
  }

  const now = new Date().toISOString();
  const pwHash = hashPassword(password);
  const currentGuest = resolvePlayer(req, false);

  let playerId: string;
  if (currentGuest && currentGuest.username === null) {
    // Promote guest account directly so all progress transfers seamlessly
    db.prepare('UPDATE players SET username = ?, password_hash = ? WHERE id = ?').run(
      username,
      pwHash,
      currentGuest.id
    );
    playerId = currentGuest.id;
  } else {
    playerId = crypto.randomUUID();
    db.prepare('INSERT INTO players (id, username, password_hash, created_at) VALUES (?, ?, ?, ?)').run(
      playerId,
      username,
      pwHash,
      now
    );
  }

  const sessionToken = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token, player_id, created_at) VALUES (?, ?, ?)').run(
    sessionToken,
    playerId,
    now
  );

  res.json({
    token: sessionToken,
    user: { id: playerId, username, isGuest: false },
  });
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const username = String(req.body?.username || '').trim();
  const password = String(req.body?.password || '');

  const row = db
    .prepare('SELECT id, username, password_hash FROM players WHERE username = ?')
    .get(username) as { id: string; username: string; password_hash: string | null } | undefined;

  if (!row || !row.password_hash || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'Nombre de usuario o contraseña incorrectos.' });
    return;
  }

  const guestToken = String(req.headers['x-guest-token'] || '').trim();
  if (guestToken && guestToken !== row.id) {
    mergeGuestIntoAccount(guestToken, row.id);
  }

  const now = new Date().toISOString();
  const sessionToken = crypto.randomBytes(32).toString('hex');
  db.prepare('INSERT INTO sessions (token, player_id, created_at) VALUES (?, ?, ?)').run(
    sessionToken,
    row.id,
    now
  );

  res.json({
    token: sessionToken,
    user: { id: row.id, username: row.username, isGuest: false },
  });
});

app.post('/api/auth/logout', (req: Request, res: Response) => {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  }
  res.json({ ok: true });
});

app.post('/api/daily/start-attempt', (req: Request, res: Response) => {
  const player = resolvePlayer(req, true);
  if (!player) {
    res.status(400).json({ error: 'Sesión inválida.' });
    return;
  }

  const placedPieces = (req.body?.placedPieces || []) as BoardPiece[];
  const { puzzle, dateKey } = getDailyPuzzleForDate(new Date());

  const val = validateSetupPosition(
    puzzle.fixedPieces,
    placedPieces,
    puzzle.forbiddenSquares
  );
  if (!val.valid) {
    res.status(400).json({ error: val.error || 'Colocación ilegal.' });
    return;
  }

  const existing = db
    .prepare('SELECT attempts_used, solved, sealed FROM daily_progress WHERE player_id = ? AND date_key = ?')
    .get(player.id, dateKey) as
    | { attempts_used: number; solved: number; sealed: number }
    | undefined;

  if (existing && (existing.sealed || existing.attempts_used >= 3)) {
    res.status(403).json({ error: 'Ya has agotado o sellado tus 3 intentos de hoy.' });
    return;
  }

  const now = new Date().toISOString();
  const nextAttempts = (existing?.attempts_used ?? 0) + 1;

  if (!existing) {
    db.prepare(
      `INSERT INTO daily_progress
       (player_id, date_key, puzzle_id, attempts_used, solved, sealed, updated_at)
       VALUES (?, ?, ?, ?, 0, 0, ?)`
    ).run(player.id, dateKey, puzzle.id, nextAttempts, now);
  } else {
    db.prepare(
      `UPDATE daily_progress
       SET attempts_used = ?, updated_at = ?
       WHERE player_id = ? AND date_key = ?`
    ).run(nextAttempts, now, player.id, dateKey);
  }

  res.json({ attemptsUsed: nextAttempts });
});

app.post('/api/daily/fail-attempt', (req: Request, res: Response) => {
  const player = resolvePlayer(req, true);
  if (!player) {
    res.status(400).json({ error: 'Sesión inválida.' });
    return;
  }
  const { dateKey } = getDailyPuzzleForDate(new Date());
  const existing = db
    .prepare('SELECT attempts_used, solved, sealed FROM daily_progress WHERE player_id = ? AND date_key = ?')
    .get(player.id, dateKey) as
    | { attempts_used: number; solved: number; sealed: number }
    | undefined;

  if (existing && existing.attempts_used >= 3 && !existing.sealed) {
    db.prepare('UPDATE daily_progress SET sealed = 1, updated_at = ? WHERE player_id = ? AND date_key = ?').run(
      new Date().toISOString(),
      player.id,
      dateKey
    );
  }

  res.json({
    attemptsUsed: existing?.attempts_used ?? 0,
    sealed: Boolean(existing && (existing.sealed || existing.attempts_used >= 3)),
  });
});

app.post('/api/daily/solve', (req: Request, res: Response) => {
  const player = resolvePlayer(req, true);
  if (!player) {
    res.status(400).json({ error: 'Sesión inválida.' });
    return;
  }

  const placedPieces = (req.body?.placedPieces || []) as BoardPiece[];
  const sanMoves = (req.body?.sanMoves || []) as string[];
  const { puzzle, dateKey } = getDailyPuzzleForDate(new Date());

  const check = verifyCompletedSolution(
    puzzle.fixedPieces,
    placedPieces,
    sanMoves,
    puzzle.forbiddenSquares
  );
  if (!check.valid) {
    res.status(400).json({ error: check.error || 'Solución inválida.' });
    return;
  }

  const existing = db
    .prepare(
      `SELECT attempts_used, solved, sealed, best_cost, best_moves, solved_on_attempt
       FROM daily_progress
       WHERE player_id = ? AND date_key = ?`
    )
    .get(player.id, dateKey) as
    | {
        attempts_used: number;
        solved: number;
        sealed: number;
        best_cost: number | null;
        best_moves: number | null;
        solved_on_attempt: number | null;
      }
    | undefined;

  if (existing?.sealed) {
    res.status(403).json({ error: 'Tu tarjeta diaria de hoy ya está sellada.' });
    return;
  }

  const attemptsUsed = Math.max(1, existing?.attempts_used ?? 1);
  if (attemptsUsed > 3) {
    res.status(403).json({ error: 'Límite de 3 intentos superado.' });
    return;
  }

  let bestCost = check.cost;
  let bestMoves: number = check.movesUsed;
  if (existing?.solved && existing.best_cost !== null && existing.best_moves !== null) {
    if (
      existing.best_cost < bestCost ||
      (existing.best_cost === bestCost && existing.best_moves < bestMoves)
    ) {
      bestCost = existing.best_cost;
      bestMoves = existing.best_moves;
    }
  }

  const solvedOnAttempt = existing?.solved_on_attempt ?? attemptsUsed;
  const isPerfect = bestCost <= puzzle.optimalCost && bestMoves === 1;
  const sealed = attemptsUsed >= 3 || isPerfect ? 1 : 0;
  const now = new Date().toISOString();

  if (!existing) {
    db.prepare(
      `INSERT INTO daily_progress
       (player_id, date_key, puzzle_id, attempts_used, solved, sealed, best_cost, best_moves, solved_on_attempt, updated_at)
       VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`
    ).run(
      player.id,
      dateKey,
      puzzle.id,
      attemptsUsed,
      sealed,
      bestCost,
      bestMoves,
      solvedOnAttempt,
      now
    );
  } else {
    db.prepare(
      `UPDATE daily_progress
       SET solved = 1,
           sealed = ?,
           best_cost = ?,
           best_moves = ?,
           solved_on_attempt = ?,
           updated_at = ?
       WHERE player_id = ? AND date_key = ?`
    ).run(sealed, bestCost, bestMoves, solvedOnAttempt, now, player.id, dateKey);
  }

  const community = getDailyCommunityStats(dateKey, bestCost);
  const streak = calculatePlayerStreak(player.id, dateKey);

  res.json({
    progress: {
      attemptsUsed,
      solved: true,
      sealed: Boolean(sealed),
      bestCost,
      bestMoves,
      solvedOnAttempt,
    },
    community,
    streak,
  });
});

app.post('/api/daily/seal', (req: Request, res: Response) => {
  const player = resolvePlayer(req, true);
  if (!player) {
    res.status(400).json({ error: 'Sesión inválida.' });
    return;
  }
  const { dateKey } = getDailyPuzzleForDate(new Date());
  db.prepare(
    'UPDATE daily_progress SET sealed = 1, updated_at = ? WHERE player_id = ? AND date_key = ?'
  ).run(new Date().toISOString(), player.id, dateKey);

  const row = db
    .prepare('SELECT best_cost FROM daily_progress WHERE player_id = ? AND date_key = ?')
    .get(player.id, dateKey) as { best_cost: number | null } | undefined;

  res.json({
    sealed: true,
    community: getDailyCommunityStats(dateKey, row?.best_cost ?? null),
  });
});

app.post('/api/story/solve', (req: Request, res: Response) => {
  const player = resolvePlayer(req, true);
  if (!player) {
    res.status(400).json({ error: 'Sesión inválida.' });
    return;
  }

  const weekId = String(req.body?.weekId || '');
  const levelId = String(req.body?.levelId || '');
  const placedPieces = (req.body?.placedPieces || []) as BoardPiece[];
  const sanMoves = (req.body?.sanMoves || []) as string[];

  const week = STORY_WEEKS.find((w) => w.id === weekId);
  if (!week || !isWeekUnlocked(week, new Date())) {
    res.status(403).json({ error: 'Esta aventura semanal aún no se ha desbloqueado.' });
    return;
  }

  const levelIdx = week.levels.findIndex((l) => l.id === levelId);
  if (levelIdx === -1) {
    res.status(404).json({ error: 'Nivel no encontrado.' });
    return;
  }

  if (levelIdx > 0) {
    const prevLevel = week.levels[levelIdx - 1];
    const prevDone = db
      .prepare('SELECT level_id FROM story_progress WHERE player_id = ? AND level_id = ?')
      .get(player.id, prevLevel.id);
    if (!prevDone) {
      res.status(403).json({ error: 'Debes superar el nivel anterior primero.' });
      return;
    }
  }

  const level = week.levels[levelIdx];
  const check = verifyCompletedSolution(
    level.fixedPieces,
    placedPieces,
    sanMoves,
    level.forbiddenSquares
  );
  if (!check.valid) {
    res.status(400).json({ error: check.error || 'Solución inválida.' });
    return;
  }

  const medals =
    check.cost <= level.optimalCost ? 3 : check.cost <= level.parCost ? 2 : 1;

  const existing = db
    .prepare(
      'SELECT best_cost, best_moves, medals FROM story_progress WHERE player_id = ? AND level_id = ?'
    )
    .get(player.id, level.id) as
    | { best_cost: number; best_moves: number; medals: number }
    | undefined;

  const now = new Date().toISOString();
  let bestCost = check.cost;
  let bestMoves: number = check.movesUsed;
  let bestMedals = medals;

  if (!existing) {
    db.prepare(
      `INSERT INTO story_progress
       (player_id, week_id, level_id, best_cost, best_moves, medals, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(player.id, week.id, level.id, bestCost, bestMoves, bestMedals, now);
  } else {
    if (
      existing.best_cost < bestCost ||
      (existing.best_cost === bestCost && existing.best_moves < bestMoves)
    ) {
      bestCost = existing.best_cost;
      bestMoves = existing.best_moves;
    }
    bestMedals = Math.max(existing.medals, medals);
    db.prepare(
      `UPDATE story_progress
       SET best_cost = ?, best_moves = ?, medals = ?, updated_at = ?
       WHERE player_id = ? AND level_id = ?`
    ).run(bestCost, bestMoves, bestMedals, now, player.id, level.id);
  }

  res.json({
    levelProgress: {
      bestCost,
      bestMoves,
      medals: bestMedals,
    },
  });
});

// Serve frontend build in production
const distPath = path.join(process.cwd(), 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Budget Mate server listening on http://0.0.0.0:${PORT}`);
});
