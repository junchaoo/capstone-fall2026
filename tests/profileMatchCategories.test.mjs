import assert from 'node:assert/strict';
import test from 'node:test';
import { getMatchCategory } from '../src/pages/profileMatchCategories.ts';

test('categorizes ranked, ARAM, and Arena queues separately', () => {
  assert.equal(getMatchCategory({ queueId: 420, gameMode: 'CLASSIC' }), 'ranked');
  assert.equal(getMatchCategory({ queueId: 440, gameMode: 'CLASSIC' }), 'ranked');
  assert.equal(getMatchCategory({ queueId: 450, gameMode: 'ARAM' }), 'aram');
  assert.equal(getMatchCategory({ queueId: 1700, gameMode: 'CHERRY' }), 'arena');
});

test('uses game mode for uncatalogued ARAM and Arena queue IDs', () => {
  assert.equal(getMatchCategory({ queueId: 9999, gameMode: 'ARAM' }), 'aram');
  assert.equal(getMatchCategory({ queueId: 9999, gameMode: 'CHERRY' }), 'arena');
});

test('does not classify normal or unknown matches as ranked', () => {
  assert.equal(getMatchCategory({ queueId: 400, gameMode: 'CLASSIC' }), null);
  assert.equal(getMatchCategory({ queueId: null, gameMode: null }), null);
});
