import assert from 'node:assert/strict';
import { test } from 'node:test';
import { escreverDST } from '../src/formatos/dst.js';
import { FIM, PONTO, SALTO } from '../src/formatos/padrao.js';
import { escreverPES } from '../src/formatos/pes.js';
import { MENSAGENS, arquivoPronto, conferirArquivo } from '../src/validador.js';
import { criarPadrao, soPontos } from './apoio.js';

const pes = (opcoes) => escreverPES(criarPadrao(opcoes));
const texto = (s) => new TextEncoder().encode(s);
const codigos = (bytes, nome = 'TESTE.PES') => conferirArquivo(bytes, nome).problemas.map((p) => p.codigo);
const inicioPEC = (bytes) => new DataView(bytes.buffer).getUint32(8, true);

test('arquivo bom passa sem nenhum aviso', () => {
  const r = conferirArquivo(pes(), 'TESTE.PES');
  assert.equal(r.status, 'ok');
  assert.deepEqual(r.problemas, []);
  assert.equal(r.bastidor, '10x10');
  assert.equal(conferirArquivo(escreverDST(criarPadrao()), 'TESTE.DST').status, 'ok');
});

test('E01: não é arquivo de bordado', () => {
  for (const conteudo of ['', 'abc', '%PDF-1.7', '<!doctype html><html></html>']) {
    const r = conferirArquivo(texto(conteudo), 'x.PES');
    assert.deepEqual(r.problemas, [{ codigo: 'E01', mensagemSimples: MENSAGENS.E01 }]);
    assert.equal(r.status, 'erro');
    assert.equal(r.padrao, null);
  }
});

test('E02: PES cortado em qualquer lugar antes do fim dos pontos', () => {
  const bytes = pes({ larguraMm: 10, alturaMm: 10, totalPontos: 30 });
  const bloco = inicioPEC(bytes) + 512;
  const fim = bloco + (bytes[bloco + 2] | (bytes[bloco + 3] << 8));
  for (let n = 4; n < fim; n++) assert.deepEqual(codigos(bytes.slice(0, n)), ['E02'], `cortado em ${n}`);
  assert.deepEqual(codigos(bytes.slice(0, fim)), []);
});

test('E02: PES e DST sem a marca de fim', () => {
  const bytes = pes();
  const bloco = inicioPEC(bytes) + 512;
  bytes[bloco + (bytes[bloco + 2] | (bytes[bloco + 3] << 8)) - 1] = 0;
  assert.deepEqual(codigos(bytes), ['E02']);

  const dst = escreverDST(criarPadrao());
  assert.deepEqual(codigos(dst.slice(0, -3), 'TESTE.DST'), ['E02']);
  assert.deepEqual(codigos(dst.slice(0, 100), 'TESTE.DST'), ['E02']);
});

test('E03: parte interna estragada', () => {
  const bytes = pes();
  bytes[inicioPEC(bytes)] = 0;
  assert.deepEqual(codigos(bytes), ['E03']);
});

test('E03: arquivo que abre mas não tem nenhum ponto', () => {
  const dst = escreverDST(criarPadrao());
  const vazio = new Uint8Array([...dst.slice(0, 512), 0, 0, 0xf3]);
  assert.deepEqual(codigos(vazio, 'TESTE.DST'), ['E03']);
});

test('E04 e A01: limites exatos dos bastidores', () => {
  assert.deepEqual(codigos(pes({ larguraMm: 100, alturaMm: 100 })), []);
  assert.deepEqual(codigos(pes({ larguraMm: 100.1, alturaMm: 50 })), ['A01']);
  assert.deepEqual(codigos(pes({ larguraMm: 50, alturaMm: 100.1 })), ['A01']);
  assert.deepEqual(codigos(pes({ larguraMm: 130, alturaMm: 180 })), ['A01']);
  assert.deepEqual(codigos(pes({ larguraMm: 130.1, alturaMm: 180 })), ['E04']);
  assert.deepEqual(codigos(pes({ larguraMm: 130, alturaMm: 180.1 })), ['E04']);
});

test('A02: mais de 60.000 pontos', () => {
  assert.deepEqual(codigos(pes({ totalPontos: 60000 })), []);
  assert.deepEqual(codigos(pes({ totalPontos: 60001 })), ['A02']);
});

test('A03: ponto com mais de 12,7 mm', () => {
  const comPonto = (d) => escreverPES({
    ...criarPadrao(),
    pontos: [[0, 0, SALTO], [0, 0, PONTO], [d, 0, PONTO], [d, 0, FIM]],
  });
  assert.deepEqual(codigos(comPonto(127)), []);
  assert.deepEqual(codigos(comPonto(128)), ['A03']);
});

test('A04: nome com espaço, acento, símbolo ou comprido', () => {
  const bytes = pes();
  for (const nome of ['a b.PES', 'nazaré.PES', 'a(1).PES', 'a-b.PES', `${'A'.repeat(33)}.PES`]) {
    assert.deepEqual(codigos(bytes, nome), ['A04'], nome);
  }
  assert.deepEqual(codigos(bytes, `${'A'.repeat(32)}.PES`), []);
  assert.equal(
    conferirArquivo(bytes, 'h2297 natal sino nazare.PES').nomeArquivo,
    'H2297_NATAL_SINO_NAZARE.PES',
  );
});

test('A05: final do nome ausente ou trocado', () => {
  const bytes = pes();
  for (const nome of ['TESTE', 'TESTE.BIN', 'TESTE.DST']) {
    const r = conferirArquivo(bytes, nome);
    assert.deepEqual(r.problemas.map((p) => p.codigo), ['A05'], nome);
    assert.match(r.nomeArquivo, /\.PES$/);
  }
});

test('A06: versão incomum é regravada na versão 1', () => {
  const comVersao = (v) => { const b = pes(); b.set(texto(v), 4); return b; };
  for (const v of ['0001', '0060', '0100']) assert.deepEqual(codigos(comVersao(v)), [], v);
  for (const v of ['0000', '0101', 'ABCD']) assert.deepEqual(codigos(comVersao(v)), ['A06'], v);

  const bytes = comVersao('0999');
  const antes = conferirArquivo(bytes, 'TESTE.PES');
  const depois = conferirArquivo(arquivoPronto(bytes, antes), antes.nomeArquivo);
  assert.equal(depois.status, 'ok');
  assert.equal(depois.versao, '#PES0001');
  assert.equal(soPontos(depois.padrao).length, soPontos(antes.padrao).length);
});

test('I01: mais de 15 trocas de cor é só uma informação', () => {
  assert.deepEqual(codigos(pes({ trocas: 15 })), []);
  const r = conferirArquivo(pes({ trocas: 16 }), 'TESTE.PES');
  assert.deepEqual(r.problemas.map((p) => p.codigo), ['I01']);
  assert.equal(r.status, 'ok');
});

test('arquivo bom é entregue sem mudar nenhum byte, e arquivo com erro é recusado', () => {
  const bytes = pes();
  assert.equal(arquivoPronto(bytes, conferirArquivo(bytes, 'a b.PES')), bytes);
  assert.throws(() => arquivoPronto(bytes, conferirArquivo(texto('abc'), 'x.PES')));
});
