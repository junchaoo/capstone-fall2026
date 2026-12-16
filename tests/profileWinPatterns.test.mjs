import assert from 'node:assert/strict';
import test from 'node:test';
import { summarizeWinPatterns } from '../src/pages/profileWinPatterns.ts';

test('summarizes known outcomes by champion and normalized position', () => {
  const result = summarizeWinPatterns([
    { champion: 'Ahri', role: 'MIDDLE', won: true },
    { champion: 'Ahri', role: 'mid', won: false },
    { champion: 'Lux', role: 'UTILITY', won: true },
    { champion: 'Lux', role: 'SUPPORT', won: true },
    { champion: 'Lux', role: 'SUP', won: null },
  ]);
  assert.deepEqual(result.champions, [
    { name: 'Lux', wins: 2, losses: 0, games: 2, winRate: 1 },
    { name: 'Ahri', wins: 1, losses: 1, games: 2, winRate: 0.5 },
  ]);
  assert.deepEqual(result.positions, [
    { name: 'Support', wins: 2, losses: 0, games: 2, winRate: 1 },
    { name: 'Mid', wins: 1, losses: 1, games: 2, winRate: 0.5 },
  ]);
});

test('excludes unavailable labels and outcomes without discarding other known data', () => {
  const result = summarizeWinPatterns([
    { champion: 'Unknown champion', role: 'TOP', won: false },
    { champion: 'Ahri', role: 'UNKNOWN', won: true },
    { champion: ' ', role: 'JUNGLE', won: null },
  ]);
  assert.deepEqual(result.champions, [
    { name: 'Ahri', wins: 1, losses: 0, games: 1, winRate: 1 },
  ]);
  assert.deepEqual(result.positions, [
    { name: 'Top', wins: 0, losses: 1, games: 1, winRate: 0 },
  ]);
  assert.deepEqual(summarizeWinPatterns([]), { champions: [], positions: [] });
});
