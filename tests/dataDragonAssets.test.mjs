import assert from 'node:assert/strict';
import test from 'node:test';
import { getStandardAssetImages } from '../src/pages/dataDragonAssets.ts';

test('selects purchasable Summoner’s Rift items instead of same-named mode variants', () => {
  const images = getStandardAssetImages({
    1056: { name: "Doran's Ring", image: { full: '1056.png' }, maps: { 11: true }, gold: { purchasable: true } },
    771056: { name: "Doran's Ring", image: { full: '771056.png' }, maps: { 11: false }, gold: { purchasable: true } },
    6671: { name: 'Galeforce', image: { full: '6671.png' }, maps: { 11: true }, gold: { purchasable: false } },
  }, '1.2.3', 'item');
  assert.deepEqual(images, { "doran's ring": 'https://ddragon.leagueoflegends.com/cdn/1.2.3/img/item/1056.png' });
});

test('selects standard summoner spells instead of alternate mode variants', () => {
  const images = getStandardAssetImages({
    SummonerFlash: { name: 'Flash', image: { full: 'SummonerFlash.png' } },
    SummonerFlash_Jade: { name: 'Flash', image: { full: 'SummonerFlash_Jade.png' } },
    SummonerCherryFlash: { name: 'Flash', image: { full: 'SummonerCherryFlash.png' } },
  }, '1.2.3', 'spell');
  assert.deepEqual(images, { flash: 'https://ddragon.leagueoflegends.com/cdn/1.2.3/img/spell/SummonerFlash.png' });
});
