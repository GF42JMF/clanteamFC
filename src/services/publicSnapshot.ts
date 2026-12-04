import type { Match, Player } from '../types';

export type PublicPhoto = { id: string; url: string; title: string; match: string; source: string; date?: string };
export type PublicSnapshot = { savedAt: string; players: Player[]; matches: Match[]; photos: PublicPhoto[] };
type StorageLike = { getItem(key: string): string | null; setItem(key: string, value: string): void };
const storageKey = 'clan-public-history-v1';

function validSnapshot(value: unknown): value is PublicSnapshot {
  if (!value || typeof value !== 'object') return false;
  const s = value as PublicSnapshot;
  return typeof s.savedAt === 'string' && Number.isFinite(Date.parse(s.savedAt)) &&
    Array.isArray(s.players) && s.players.every(p => p && typeof p.id === 'string' && typeof p.name === 'string' && Number.isInteger(p.jerseyNumber) && ['GK', 'DEF', 'MID', 'FWD'].includes(p.position)) &&
    Array.isArray(s.matches) && s.matches.every(m => m && typeof m.id === 'string' && typeof m.opponent === 'string' && typeof m.date === 'string' && typeof m.result === 'string') &&
    Array.isArray(s.photos) && s.photos.every(p => p && typeof p.id === 'string' && typeof p.url === 'string' && typeof p.title === 'string');
}

// This cache contains only public sporting information, never accounts,
// sessions, dues, contact details or voter identities.
export function publicSnapshot(input: PublicSnapshot): PublicSnapshot {
  return {
    savedAt: input.savedAt,
    players: input.players.map(p => ({
      id: p.id, name: p.name, age: p.age || 0, phone: '', jerseyNumber: p.jerseyNumber,
      position: p.position, positions: p.positions?.filter(x => typeof x === 'string') || [],
      image: typeof p.image === 'string' ? p.image : '',
      stats: { matches: p.stats?.matches || 0, goals: p.stats?.goals || 0, assists: p.stats?.assists || 0, mvp: p.stats?.mvp || 0 },
    })),
    matches: input.matches.map(m => ({
      id: m.id, opponent: m.opponent, date: m.date, result: m.result, win: m.win,
      location: m.location, mvp: m.mvp,
      scorers: Array.isArray(m.scorers) ? m.scorers.map(s => ({ playerName: s.playerName, goals: s.goals })) : [],
      images: m.images?.filter(x => typeof x === 'string') || [],
      eligiblePlayerIds: m.eligiblePlayerIds?.filter(x => typeof x === 'string') || [],
      voteCloseAt: m.voteCloseAt,
      votes: m.votes ? Object.fromEntries(Object.entries(m.votes).filter(([, count]) => Number.isFinite(count))) : {},
      votedBy: [],
    })),
    photos: input.photos.map(p => ({ id: p.id, url: p.url, title: p.title, match: p.match, source: p.source, date: p.date })),
  };
}

export function createPublicSnapshotStore(fallback: PublicSnapshot, storage?: StorageLike) {
  let current = publicSnapshot(fallback);
  try {
    const value: unknown = JSON.parse(storage?.getItem(storageKey) || 'null');
    if (validSnapshot(value) && Date.parse(value.savedAt) >= Date.parse(current.savedAt)) current = publicSnapshot(value);
  } catch { /* A missing, corrupt or blocked browser cache uses the shipped copy. */ }
  const persist = () => {
    try { storage?.setItem(storageKey, JSON.stringify(current)); } catch { /* Retain the in-memory copy when storage is unavailable. */ }
  };
  return {
    get: () => structuredClone(current),
    saveClub(data: { players: Player[]; matches: Match[] }) {
      current = publicSnapshot({ ...current, players: data.players, matches: data.matches, savedAt: new Date().toISOString() });
      persist();
    },
    savePhotos(photos: PublicPhoto[]) {
      current = publicSnapshot({ ...current, photos });
      persist();
    },
  };
}
