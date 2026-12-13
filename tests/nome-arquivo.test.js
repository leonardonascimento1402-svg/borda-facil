import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nomePrecisaTrocar, sanitizarNome } from '../src/nome-arquivo.js';

const EXEMPLOS = [
  ['h2297 natal sino nazare.PES', 'H2297_NATAL_SINO_NAZARE.PES'],
  ['h2297 natal sino nazaré.PES', 'H2297_NATAL_SINO_NAZARE.PES'],
  ['coração da vovó.pes', 'CORACAO_DA_VOVO.PES'],
  ['coração.pes'.normalize('NFD'), 'CORACAO.PES'],
  ['ARENA_500_9.PES', 'ARENA_500_9.PES'],
  ['a - b__c (1).PES', 'A_B_C_1.PES'],
  ['logo.dst', 'LOGO.DST'],
  ['natal.pes.PES', 'NATAL.PES'],
  ['natal v1.5', 'NATAL_V1_5.PES'],
  ['sem final', 'SEM_FINAL.PES'],
  ['🌸🌸.pes', 'BORDADO.PES'],
  ['', 'BORDADO.PES'],
  ['.PES', 'BORDADO.PES'],
];

for (const [entrada, esperado] of EXEMPLOS) {
  test(`"${entrada}" vira "${esperado}"`, () => assert.equal(sanitizarNome(entrada), esperado));
}

test('corta em 32 caracteres sem deixar _ no fim', () => {
  assert.equal(sanitizarNome(`${'a'.repeat(40)}.pes`), `${'A'.repeat(32)}.PES`);
  assert.equal(sanitizarNome(`${'a'.repeat(31)} b.pes`), `${'A'.repeat(31)}.PES`);
});

test('o formato verdadeiro do arquivo manda no final do nome', () => {
  assert.equal(sanitizarNome('logo.pes', 'DST'), 'LOGO.DST');
});

test('limpar duas vezes dá o mesmo nome, que sempre é aceito', () => {
  for (const [entrada] of EXEMPLOS) {
    const limpo = sanitizarNome(entrada);
    assert.equal(sanitizarNome(limpo), limpo);
    assert.equal(nomePrecisaTrocar(limpo), false);
  }
});
