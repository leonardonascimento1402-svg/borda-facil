import assert from 'node:assert/strict';
import { test } from 'node:test';
import { escreverDST, lerDST } from '../src/formatos/dst.js';
import { CORTE, PONTO, SALTO, medir, prepararParaGravar } from '../src/formatos/padrao.js';
import { escreverPES, lerPES } from '../src/formatos/pes.js';
import { CASOS, criarPadrao, lerReferencia, padraoDeReferencia, soPontos } from './apoio.js';

for (const caso of CASOS) {
  const padrao = padraoDeReferencia(caso);

  test(`${caso}: PES gravado é idêntico ao do pyembroidery`, () => {
    assert.deepEqual(escreverPES(padrao), lerReferencia(`${caso}.pes`));
  });

  test(`${caso}: DST gravado é idêntico ao do pyembroidery`, () => {
    assert.deepEqual(escreverDST(padrao), lerReferencia(`${caso}.dst`));
  });

  test(`${caso}: lê pontos e cores do PES`, () => {
    const lido = lerPES(lerReferencia(`${caso}.pes`));
    assert.equal(lido.versao, '#PES0001');
    assert.deepEqual(soPontos(lido), soPontos(padrao));
    assert.deepEqual(lido.cores, padrao.cores);
  });

  test(`${caso}: lê pontos do DST`, () => {
    const lido = lerDST(lerReferencia(`${caso}.dst`));
    assert.deepEqual(soPontos(lido), soPontos(padrao));
    assert.equal(lido.cores.length, padrao.cores.length);
  });
}

test('converter DST com corte em PES não desloca o desenho', () => {
  const doDST = lerDST(lerReferencia('tres-cores.dst'));
  assert.ok(doDST.pontos.some((p) => p[2] === CORTE));
  const convertido = lerPES(escreverPES(doDST));
  assert.deepEqual(soPontos(convertido), soPontos(doDST));
});

test('DST guarda todas as distâncias de -121 a 121', () => {
  const pontos = [[0, 0, SALTO]];
  for (let d = -121; d <= 121; d++) pontos.push([d, 0 - d, PONTO], [0, 0, PONTO]);
  const padrao = { nome: 'PASSOS', pontos, cores: [] };
  assert.deepEqual(soPontos(lerDST(escreverDST(padrao))), soPontos(padrao));
});

test('PES guarda distâncias curtas e longas', () => {
  const pontos = [[0, 0, SALTO], [0, 0, PONTO]];
  for (const d of [-2047, -65, -64, -63, -1, 0, 1, 62, 63, 64, 2047]) pontos.push([d, 0 - d, PONTO], [0, 0, PONTO]);
  const padrao = { ...criarPadrao(), pontos };
  assert.deepEqual(soPontos(lerPES(escreverPES(padrao))), soPontos(padrao));
});

test('PES recusa distância que não cabe no formato', () => {
  const padrao = { ...criarPadrao(), pontos: [[0, 0, SALTO], [3000, 0, PONTO]] };
  assert.throws(() => escreverPES(padrao), RangeError);
});

test('gravadores recusam bordado vazio e lista de cores errada', () => {
  const vazio = { nome: 'VAZIO', pontos: [], cores: [] };
  assert.throws(() => escreverPES(vazio));
  assert.throws(() => escreverDST(vazio));
  assert.throws(() => escreverPES({ ...criarPadrao({ trocas: 1 }), cores: [] }));
});

test('preparar para gravar centraliza sem mudar o tamanho', () => {
  const original = criarPadrao({ larguraMm: 80, alturaMm: 40 });
  const pronto = prepararParaGravar(original);
  assert.deepEqual(medir(pronto), medir(original));
  const xs = soPontos(pronto).map((p) => p[0]);
  assert.equal(Math.min(...xs), -400);
  assert.equal(Math.max(...xs), 400);
});
