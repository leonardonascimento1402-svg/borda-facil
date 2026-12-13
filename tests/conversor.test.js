import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ImagemSemDesenho, NIVEIS_DE_FUNDO, converterImagem } from '../src/conversor/converter.js';
import { escreverDST } from '../src/formatos/dst.js';
import { CORTE, PONTO, SALTO, limites, medir } from '../src/formatos/padrao.js';
import { escreverPES } from '../src/formatos/pes.js';
import { sanitizarNome } from '../src/nome-arquivo.js';
import { conferirArquivo } from '../src/validador.js';
import { soPontos } from './apoio.js';

const BRANCO = [255, 255, 255];
const VERMELHO = [237, 23, 31];
const AZUL = [10, 85, 163];
const PRETO = [0, 0, 0];

/** Monta uma imagem RGBA; `pintar(x, y)` devolve [r, g, b] ou [r, g, b, a]. */
function criarImagem(width, height, pintar) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) data.set([...pintar(x, y), 255].slice(0, 4), (y * width + x) * 4);
  }
  return { width, height, data };
}

/** Logo com círculo vermelho de borda suave, miolo azul e barra preta separada. */
const logo = (fundo = BRANCO) => criarImagem(300, 300, (x, y) => {
  const d = Math.hypot(x - 150, y - 120);
  const mistura = Math.min(1, Math.max(0, d - 90));
  if (d < 40) return AZUL;
  if (d < 91) return VERMELHO.map((v, i) => v * (1 - mistura) + (fundo[i] ?? 0) * mistura);
  if (y >= 250 && y < 280 && x >= 60 && x < 240) return PRETO;
  return fundo;
});

const nomes = (r) => r.padrao.cores.map((c) => c.nomeLinha).sort();
const tamanho = (r) => {
  const { larguraMm, alturaMm } = medir(r.padrao);
  return [larguraMm, alturaMm];
};

test('imagem vira um .PES que o próprio app lê e aprova', () => {
  const { padrao, complexa } = converterImagem(logo());
  const nome = sanitizarNome('h2297 natal sino nazaré.png', 'PES');
  const r = conferirArquivo(escreverPES(padrao), nome);
  assert.equal(nome, 'H2297_NATAL_SINO_NAZARE.PES');
  assert.equal(r.status, 'ok');
  assert.deepEqual(r.problemas, []);
  assert.equal(r.bastidor, '10x10');
  assert.equal(complexa, false);
  assert.deepEqual(r.padrao.cores, padrao.cores);
  assert.ok(soPontos(r.padrao).length > 2000);
});

test('o .DST alternativo tem os mesmos furos', () => {
  const { padrao } = converterImagem(logo());
  const r = conferirArquivo(escreverDST(padrao), 'LOGO.DST');
  assert.equal(r.status, 'ok');
  assert.deepEqual(soPontos(r.padrao), soPontos(padrao));
});

test('acha as cores certas, sem inventar cor na borda suave', () => {
  assert.deepEqual(nomes(converterImagem(logo())), ['Black', 'Blue', 'Red']);
  assert.deepEqual(nomes(converterImagem(logo(), { cores: 8 })), ['Black', 'Blue', 'Red']);
  assert.equal(converterImagem(logo(), { cores: 2 }).padrao.cores.length, 2);
});

test('cabe no bastidor com margem de 3 mm, em qualquer formato', () => {
  for (const [w, h] of [[300, 300], [400, 60], [60, 400]]) {
    const imagem = criarImagem(w, h, (x, y) => (x > 5 && y > 5 && x < w - 6 && y < h - 6 ? AZUL : BRANCO));
    for (const [bastidor, maxL, maxA] of [['10x10', 94, 94], ['13x18', 124, 174]]) {
      const r = converterImagem(imagem, { bastidor });
      const [l, a] = tamanho(r);
      assert.ok(l <= maxL && a <= maxA, `${w}x${h} em ${bastidor}: ${l} x ${a}`);
      assert.ok(l > maxL - 1.5 || a > maxA - 1.5, `pequeno demais: ${l} x ${a}`);
      const [x1, y1, x2, y2] = limites(r.padrao.pontos); // inclui saltos
      assert.ok(x2 - x1 <= maxL * 10 && y2 - y1 <= maxA * 10);
    }
  }
});

test('respeita o tamanho pedido, dentro do mínimo e do máximo', () => {
  const lado = (tamanhoMm) => Math.max(...tamanho(converterImagem(logo(), { tamanhoMm })));
  assert.ok(Math.abs(lado(50) - 50) < 1);
  assert.ok(Math.abs(lado(1) - 20) < 1);
  assert.ok(lado(500) <= 94);
});

test('nenhum ponto passa de 3,5 mm e nenhum salto sai sem corte', () => {
  const { pontos } = converterImagem(logo()).padrao;
  for (let i = 1; i < pontos.length; i++) {
    const [a, b] = [pontos[i - 1], pontos[i]];
    const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
    if (b[2] === PONTO) assert.ok(d <= 36, `ponto ${i} com ${d / 10} mm`);
  }
  const doisLados = criarImagem(300, 100, (x, y) => (y > 10 && y < 90 && ((x > 10 && x < 90) || (x > 210 && x < 290)) ? AZUL : BRANCO));
  const separado = converterImagem(doisLados).padrao.pontos;
  const corte = separado.findIndex((p) => p[2] === CORTE);
  assert.ok(corte > 0 && separado[corte + 1][2] === SALTO);
  // O meio vazio não leva nenhum furo.
  assert.ok(separado.every((p) => p[2] !== PONTO || Math.abs(p[0]) > 150));
});

// A volta por dentro tem uns 35 mm, menos que o limite de caminhada (40 mm).
test('desenho pequeno de uma peça só, mesmo com curvas, não precisa de corte', () => {
  const ferradura = criarImagem(200, 200, (x, y) => (x > 10 && x < 190 && y > 10 && y < 190 && !(x > 60 && x < 140 && y > 100) ? AZUL : BRANCO));
  const { pontos } = converterImagem(ferradura, { tamanhoMm: 20 }).padrao;
  assert.equal(pontos.filter((p) => p[2] === CORTE).length, 0);
  // E a linha não atravessa o vão do meio.
  for (let i = 1; i < pontos.length; i++) {
    const [x, y] = [(pontos[i - 1][0] + pontos[i][0]) / 2, (pontos[i - 1][1] + pontos[i][1]) / 2];
    if (pontos[i][2] === PONTO) assert.ok(!(Math.abs(x) < 36 && y > 10), `ponto ${i} no vão: ${x}, ${y}`);
  }
});

test('a cobertura não deixa falhas', () => {
  const quadrado = criarImagem(100, 100, (x, y) => (x >= 10 && x < 90 && y >= 10 && y < 90 ? AZUL : BRANCO));
  const { pontos } = converterImagem(quadrado, { tamanhoMm: 40, contorno: false }).padrao;
  const coberto = new Uint8Array(41 * 41);
  for (let i = 1; i < pontos.length; i++) {
    if (pontos[i][2] !== PONTO) continue;
    for (let t = 0; t <= 1; t += 0.05) {
      const x = pontos[i - 1][0] * (1 - t) + pontos[i][0] * t;
      const y = pontos[i - 1][1] * (1 - t) + pontos[i][1] * t;
      coberto[Math.floor((y + 200) / 10) * 41 + Math.floor((x + 200) / 10)] = 1;
    }
  }
  let falhas = 0;
  for (let y = 1; y < 39; y++) for (let x = 1; x < 39; x++) if (!coberto[y * 41 + x]) falhas++;
  assert.equal(falhas, 0);
});

test('tirar fundo: cor lisa, fundo escuro, transparente e buraco no meio', () => {
  for (const fundo of [BRANCO, [20, 20, 120], [30, 160, 60], [0, 0, 0, 0]]) {
    assert.equal(converterImagem(logo(fundo)).padrao.cores.length, 3, `fundo ${fundo}`);
  }
  const anel = criarImagem(200, 200, (x, y) => {
    const d = Math.hypot(x - 100, y - 100);
    return d < 90 && d > 50 ? AZUL : BRANCO;
  });
  const { padrao } = converterImagem(anel);
  assert.ok(soPontos(padrao).every(([x, y]) => Math.hypot(x, y) > 235));
  const comFundo = converterImagem(anel, { tirarFundo: false });
  assert.deepEqual(nomes(comFundo), ['Blue', 'White']);
});

test('tirar mais fundo remove tons mais distantes', () => {
  const claro = criarImagem(200, 200, (x, y) => {
    if (x > 80 && x < 120 && y > 80 && y < 120) return AZUL;
    return x > 30 && x < 170 && y > 30 && y < 170 ? [220, 220, 220] : BRANCO;
  });
  assert.equal(converterImagem(claro, { nivelDeFundo: 1 }).padrao.cores.length, 2);
  assert.deepEqual(nomes(converterImagem(claro, { nivelDeFundo: NIVEIS_DE_FUNDO.length - 1 })), ['Blue']);
});

test('manchinhas soltas são ignoradas', () => {
  const suja = criarImagem(300, 300, (x, y) => {
    if (Math.hypot(x - 150, y - 150) < 80) return VERMELHO;
    return (x * 7919 + y * 104729) % 997 === 0 ? PRETO : BRANCO;
  });
  const r = converterImagem(suja);
  assert.deepEqual(nomes(r), ['Red']);
  assert.ok(Math.abs(tamanho(r)[0] - 94) < 1);
});

test('o contorno é opcional', () => {
  const com = soPontos(converterImagem(logo(), { contorno: true }).padrao).length;
  const sem = soPontos(converterImagem(logo(), { contorno: false }).padrao).length;
  assert.ok(com > sem + 100);
});

test('foto é marcada como complexa, mas ainda gera um arquivo válido', () => {
  const foto = criarImagem(400, 400, (x, y) => [
    128 + 120 * Math.sin(x / 23) * Math.cos(y / 31),
    128 + 120 * Math.sin((x + y) / 17),
    128 + 120 * Math.cos(x / 41 - y / 13),
  ]);
  const r = converterImagem(foto, { bastidor: '13x18' });
  assert.equal(r.complexa, true);
  assert.ok(r.padrao.cores.length <= 8);
  assert.notEqual(conferirArquivo(escreverPES(r.padrao), 'FOTO.PES').status, 'erro');
});

test('imagem vazia ou mínima não quebra o conversor', () => {
  assert.throws(() => converterImagem(criarImagem(50, 50, () => BRANCO)), ImagemSemDesenho);
  assert.throws(() => converterImagem(criarImagem(50, 50, () => [0, 0, 0, 0])), ImagemSemDesenho);
  assert.throws(() => converterImagem(criarImagem(1, 1, () => PRETO)), ImagemSemDesenho);
});

test('imagem no tamanho máximo converte rápido', () => {
  const grande = criarImagem(900, 900, (x, y) => (Math.hypot(x - 450, y - 450) < 430 ? [VERMELHO, AZUL, PRETO][((x >> 6) + (y >> 6)) % 3] : BRANCO));
  const inicio = performance.now();
  const r = converterImagem(grande, { bastidor: '13x18' });
  const tempo = performance.now() - inicio;
  assert.equal(conferirArquivo(escreverPES(r.padrao), 'X.PES').status, 'aviso'); // A01: bastidor grande
  assert.ok(tempo < 3000, `${Math.round(tempo)} ms`);
});
