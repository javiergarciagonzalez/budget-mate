import type { BoardPiece, Puzzle, StoryWeek } from '../types/chess';

const GUEST_TOKEN_KEY = 'budgetmate_guest_token_v2';
const AUTH_TOKEN_KEY = 'budgetmate_auth_token_v2';

export function getGuestToken(): string {
  let token = localStorage.getItem(GUEST_TOKEN_KEY);
  if (!token) {
    token =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `guest-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    localStorage.setItem(GUEST_TOKEN_KEY, token);
  }
  return token;
}

export function getAuthToken(): string | null {
  return localStorage.getItem(AUTH_TOKEN_KEY);
}

export function setAuthToken(token: string | null) {
  if (token) {
    localStorage.setItem(AUTH_TOKEN_KEY, token);
  } else {
    localStorage.removeItem(AUTH_TOKEN_KEY);
  }
}

async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'x-guest-token': getGuestToken(),
    ...(options.headers as Record<string, string> | undefined),
  };
  const auth = getAuthToken();
  if (auth) {
    headers.Authorization = `Bearer ${auth}`;
  }

  const res = await fetch(path, { ...options, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Error ${res.status}`);
  }
  return data as T;
}

export interface DailyProgressDto {
  attemptsUsed: number;
  solved: boolean;
  sealed: boolean;
  bestCost: number | null;
  bestMoves: number | null;
  solvedOnAttempt: number | null;
}

export interface CommunityStatsDto {
  totalSolved: number;
  histogram: Array<{ cost: number; count: number }>;
  betterThanPct: number | null;
  topPlayers: Array<{
    username: string;
    isRegistered: number | boolean;
    bestCost: number;
    bestMoves: number;
    solvedOnAttempt: number;
  }>;
}

export interface StoryWeekDto extends StoryWeek {
  unlocked: boolean;
}

export interface StoryLevelProgressDto {
  bestCost: number;
  bestMoves: number;
  medals: number;
}

export interface BootstrapResponse {
  user: {
    id: string;
    username: string | null;
    isGuest: boolean;
  };
  streak: number;
  daily: {
    dateKey: string;
    dayNumber: number;
    puzzle: Puzzle;
    progress: DailyProgressDto;
    community: CommunityStatsDto;
  };
  story: {
    weeks: StoryWeekDto[];
    progress: Record<string, StoryLevelProgressDto>;
  };
}

export const api = {
  bootstrap: () => apiFetch<BootstrapResponse>('/api/bootstrap'),

  register: (username: string, password: string) =>
    apiFetch<{ token: string; user: BootstrapResponse['user'] }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  login: (username: string, password: string) =>
    apiFetch<{ token: string; user: BootstrapResponse['user'] }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),

  logout: () =>
    apiFetch<{ ok: boolean }>('/api/auth/logout', {
      method: 'POST',
    }),

  startDailyAttempt: (placedPieces: BoardPiece[]) =>
    apiFetch<{ attemptsUsed: number }>('/api/daily/start-attempt', {
      method: 'POST',
      body: JSON.stringify({ placedPieces }),
    }),

  failDailyAttempt: () =>
    apiFetch<{ attemptsUsed: number; sealed: boolean }>('/api/daily/fail-attempt', {
      method: 'POST',
    }),

  solveDaily: (placedPieces: BoardPiece[], sanMoves: string[]) =>
    apiFetch<{
      progress: DailyProgressDto;
      community: CommunityStatsDto;
      streak: number;
    }>('/api/daily/solve', {
      method: 'POST',
      body: JSON.stringify({ placedPieces, sanMoves }),
    }),

  sealDaily: () =>
    apiFetch<{ sealed: boolean; community: CommunityStatsDto }>('/api/daily/seal', {
      method: 'POST',
    }),

  solveStoryLevel: (
    weekId: string,
    levelId: string,
    placedPieces: BoardPiece[],
    sanMoves: string[]
  ) =>
    apiFetch<{ levelProgress: StoryLevelProgressDto }>('/api/story/solve', {
      method: 'POST',
      body: JSON.stringify({ weekId, levelId, placedPieces, sanMoves }),
    }),
};
