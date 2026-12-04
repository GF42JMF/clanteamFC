import test from 'node:test';
import assert from 'node:assert/strict';
import { createPublicSnapshotStore } from '../../src/services/publicSnapshot.ts';

const fallback = {
  savedAt: '2026-12-01T12:00:00.000Z',
  players: [{ id: 'p1', name: 'Jugador', age: 28, phone: '', jerseyNumber: 10, position: 'MID', stats: { matches: 2, goals: 1, assists: 0, mvp: 0 } }],
  matches: [{ id: 'm1', opponent: 'Rival', date: '2026-01-01', result: '2 - 1', win: true, location: 'Cancha', mvp: '', scorers: [], images: [], votedBy: [] }],
  photos: [],
};

test('a blocked browser cache still loads the shipped public history and keeps successful updates in memory', () => {
  const storage = { getItem() { throw new Error('Storage blocked'); }, setItem() { throw new Error('Storage full'); } };
  const cache = createPublicSnapshotStore(fallback, storage);
  assert.equal(cache.get().players.length, 1);
  const copy = cache.get(); copy.players.length = 0;
  assert.equal(cache.get().players.length, 1);
  cache.saveClub({ players: [{ ...fallback.players[0], name: 'Nombre actualizado' }], matches: fallback.matches });
  assert.equal(cache.get().players[0].name, 'Nombre actualizado');
});

test('corrupt or older cached data cannot replace the verified history shipped with the site', () => {
  for (const value of ['not-json', JSON.stringify({ savedAt: '2026-12-02', players: null }), JSON.stringify({ ...fallback, savedAt: '2020-01-01', players: [] })]) {
    const cache = createPublicSnapshotStore(fallback, { getItem: () => value, setItem() {} });
    assert.equal(cache.get().players.length, 1);
    assert.equal(cache.get().matches.length, 1);
  }
});

test('only public sporting fields survive a save and a later browser visit', () => {
  let stored = null;
  const storage = { getItem: () => stored, setItem(_key, value) { stored = value; } };
  const cache = createPublicSnapshotStore(fallback, storage);
  const players = [{ ...fallback.players[0], phone: 'private-phone', email: 'private-email', passwordHash: 'private-hash' }];
  const matches = [{ ...fallback.matches[0], votedBy: ['private-user-id'] }];
  cache.saveClub({ players, matches, users: ['private-account'], dues: ['private-payment'] });
  assert.ok(!stored.includes('private-'));
  const restored = createPublicSnapshotStore(fallback, storage).get();
  assert.equal(restored.players[0].phone, '');
  assert.deepEqual(restored.matches[0].votedBy, []);
  assert.equal(restored.matches[0].result, '2 - 1');
  assert.equal(players[0].phone, 'private-phone');
});

test('gallery updates do not falsely mark the sporting history as freshly verified', () => {
  const cache = createPublicSnapshotStore(fallback);
  cache.savePhotos([{ id: 'photo', url: 'https://example.test/photo.jpg', title: 'Partido', match: 'Rival', source: 'gallery', secret: 'private-value' }]);
  assert.equal(cache.get().savedAt, fallback.savedAt);
  assert.equal(cache.get().photos.length, 1);
  assert.ok(!JSON.stringify(cache.get()).includes('private-value'));
});
