import type { HighScoreEntry } from './types';

const STORAGE_KEY = 'guau_bros_highscores_v1';
const NAME_KEY = 'guau_bros_last_name_v1';
const MAX_ENTRIES = 8;

const DEFAULT_SCORES: HighScoreEntry[] = [
  { id: 'seed-1', name: 'TOBY', score: 12500, stage: 3, catsCaught: 3, date: 'Parque' },
  { id: 'seed-2', name: 'CANELA', score: 8400, stage: 2, catsCaught: 2, date: 'Tejados' },
  { id: 'seed-3', name: 'ROCKY', score: 5200, stage: 2, catsCaught: 1, date: 'Tejados' },
  { id: 'seed-4', name: 'LUNA', score: 3100, stage: 1, catsCaught: 1, date: 'Parque' },
  { id: 'seed-5', name: 'CHISPA', score: 1500, stage: 1, catsCaught: 0, date: 'Parque' },
];

export function loadHighScores(): HighScoreEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return DEFAULT_SCORES.map((e) => ({ ...e }));
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) {
      return DEFAULT_SCORES.map((e) => ({ ...e }));
    }
    return parsed
      .filter(
        (x): x is HighScoreEntry =>
          x && typeof x.score === 'number' && typeof x.name === 'string' && x.score >= 0
      )
      .sort((a, b) => b.score - a.score)
      .slice(0, MAX_ENTRIES);
  } catch {
    return DEFAULT_SCORES.map((e) => ({ ...e }));
  }
}

export function getTopScore(): number {
  const list = loadHighScores();
  return list.length > 0 ? list[0].score : 0;
}

export function qualifiesForBoard(score: number): boolean {
  if (score <= 0) return false;
  const list = loadHighScores();
  if (list.length < MAX_ENTRIES) return true;
  return score > list[list.length - 1].score;
}

export function saveHighScore(
  name: string,
  score: number,
  stage: number,
  catsCaught: number
): { list: HighScoreEntry[]; savedId: string; isTopOne: boolean } {
  const cleanName = (name.trim().toUpperCase().replace(/[^A-ZÁÉÍÓÚÑÜ0-9 ]/g, '').slice(0, 10) || 'TOBY');
  const now = new Date();
  const dateStr = now.toLocaleDateString('es-ES', { day: '2-digit', month: 'short' });
  const savedId = `hs-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const entry: HighScoreEntry = {
    id: savedId,
    name: cleanName,
    score: Math.floor(score),
    stage,
    catsCaught,
    date: dateStr,
  };

  const existing = loadHighScores();
  const combined = [...existing, entry]
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_ENTRIES);

  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(combined));
    localStorage.setItem(NAME_KEY, cleanName);
  } catch {
    // Private browsing safe fallback
  }

  return {
    list: combined,
    savedId,
    isTopOne: combined[0]?.id === savedId,
  };
}

export function getLastPlayerName(): string {
  try {
    return localStorage.getItem(NAME_KEY) || 'TOBY';
  } catch {
    return 'TOBY';
  }
}
