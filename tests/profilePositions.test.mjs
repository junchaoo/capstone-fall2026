import assert from 'node:assert/strict';
import test from 'node:test';
import { summarizePositions } from '../src/pages/profilePositions.ts';

test('counts and normalizes known positions without including unavailable games', () => {
  const result = summarizePositions(['TOP', 'top', 'MIDDLE', 'MID', 'UTILITY', 'BOT', '', 'UNKNOWN']);
  assert.equal(result.knownGames, 6);
  assert.equal(result.unknownGames, 2);
  assert.deepEqual(result.positions.map(({ name, games }) => [name, games]), [
    ['Top', 2], ['Jungle', 0], ['Mid', 2], ['Bot', 1], ['Support', 1],
  ]);
  assert.equal(result.positions[0].percentage.toFixed(1), '33.3');
  assert.equal(result.positions[1].percentage, 0);
});

test('reports no known positions without dividing by zero', () => {
  const result = summarizePositions(['UNKNOWN', '—']);
  assert.equal(result.knownGames, 0);
  assert.equal(result.unknownGames, 2);
  assert.ok(result.positions.every((position) => position.percentage === 0));
});
