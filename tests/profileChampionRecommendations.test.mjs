import assert from 'node:assert/strict';
import test from 'node:test';
import { parseChampionCatalog, recommendChampions } from '../src/pages/profileChampionRecommendations.ts';

const catalog = [
  { id: 'Ahri', name: 'Ahri', tags: ['Mage', 'Assassin'], icon: 'ahri.png' },
  { id: 'Lux', name: 'Lux', tags: ['Mage', 'Support'], icon: 'lux.png' },
  { id: 'Akali', name: 'Akali', tags: ['Assassin'], icon: 'akali.png' },
  { id: 'Darius', name: 'Darius', tags: ['Fighter'], icon: 'darius.png' },
  { id: 'MonkeyKing', name: 'Wukong', tags: ['Fighter'], icon: 'wukong.png' },
];

test('recommends unseen champions sharing classes with winning champions', () => {
  const matches = [
    { champion: 'Ahri', won: true },
    { champion: 'Ahri', won: true },
    { champion: 'Ahri', won: false },
    { champion: 'MonkeyKing', won: null },
    { champion: 'Darius', won: false },
  ];
  assert.deepEqual(recommendChampions(matches, catalog).map((result) => [
    result.champion.name, result.similarTo, result.sharedTags, result.wins, result.losses,
  ]), [
    ['Akali', 'Ahri', ['Assassin'], 2, 1],
    ['Lux', 'Ahri', ['Mage'], 2, 1],
  ]);
});

test('uses losses to weigh evidence and returns no suggestions without known wins', () => {
  const matches = [
    { champion: 'Ahri', won: true },
    { champion: 'Ahri', won: false },
    { champion: 'Wukong', won: true },
  ];
  const result = recommendChampions(matches, catalog);
  assert.equal(result[0].champion.name, 'Darius');
  assert.equal(result[0].similarTo, 'Wukong');
  assert.deepEqual(recommendChampions([{ champion: 'Ahri', won: false }], catalog), []);
  assert.deepEqual(recommendChampions([{ champion: 'unknown', won: true }], catalog), []);
});

test('parses valid catalog entries and rejects malformed data', () => {
  const data = { data: { Ahri: { id: 'Ahri', name: 'Ahri', tags: ['Mage'], image: { full: 'Ahri.png' } } } };
  assert.deepEqual(parseChampionCatalog(data, '1.2.3'), [{
    id: 'Ahri', name: 'Ahri', tags: ['Mage'],
    icon: 'https://ddragon.leagueoflegends.com/cdn/1.2.3/img/champion/Ahri.png',
  }]);
  assert.throws(() => parseChampionCatalog({ data: {} }, '1.2.3'));
  assert.throws(() => parseChampionCatalog({ data: { bad: { name: 'Bad' } } }, '1.2.3'));
});
