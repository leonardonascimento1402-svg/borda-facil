// Da imagem (pixels RGBA) para um mapa com poucas cores de linha.
import { linhaMaisParecida } from '../formatos/cores.js';
import { FUNDO, absorverManchas } from './regioes.js';

const VARIACAO_LISA = 24; // diferença entre vizinhos que ainda conta como cor lisa
const CORES_IGUAIS = 30; // distância RGB em que duas cores viram uma só
const MAXIMO_SUGERIDO = 6;

const distancia2 = (a, b) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
const corDoPixel = (data, i) => [data[i * 4], data[i * 4 + 1], data[i * 4 + 2]];
const opaco = (data, i) => data[i * 4 + 3] >= 128;

/** Junta os pixels em caixas de cor parecida: [{ cor, peso }]. */
function histograma(data, indices) {
  const soma = new Float64Array(4096 * 4);
  for (const i of indices) {
    const [r, g, b] = corDoPixel(data, i);
    const caixa = (((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)) * 4;
    soma[caixa] += r;
    soma[caixa + 1] += g;
    soma[caixa + 2] += b;
    soma[caixa + 3]++;
  }
  const caixas = [];
  for (let c = 0; c < soma.length; c += 4) {
    const peso = soma[c + 3];
    if (peso) caixas.push({ cor: [soma[c] / peso, soma[c + 1] / peso, soma[c + 2] / peso], peso });
  }
  return caixas;
}

function media(caixas) {
  const total = [0, 0, 0];
  let peso = 0;
  for (const c of caixas) {
    for (let k = 0; k < 3; k++) total[k] += c.cor[k] * c.peso;
    peso += c.peso;
  }
  return total.map((v) => v / peso);
}

/** Cor que mais aparece na beirada, ou null se a beirada já for transparente. */
export function corDoFundo({ width: w, height: h, data }) {
  const beirada = [];
  for (let x = 0; x < w; x++) beirada.push(x, (h - 1) * w + x);
  for (let y = 1; y < h - 1; y++) beirada.push(y * w, y * w + w - 1);
  const visiveis = beirada.filter((i) => opaco(data, i));
  if (visiveis.length < beirada.length / 2) return null;
  const caixas = histograma(data, visiveis);
  const principal = caixas.reduce((a, b) => (b.peso > a.peso ? b : a));
  return media(caixas.filter((c) => distancia2(c.cor, principal.cor) < 40 ** 2));
}

function maisProxima(cor, lista) {
  let indice = 0;
  let menor = Infinity;
  for (let k = 0; k < lista.length; k++) {
    const d = distancia2(cor, lista[k]);
    if (d < menor) [menor, indice] = [d, k];
  }
  return { indice, d2: menor };
}

/** Agrupa as cores em até `quantidade` grupos. Dá sempre o mesmo resultado. */
function agrupar(caixas, quantidade) {
  // Começa pela cor mais comum e depois pelas mais diferentes e numerosas.
  let centros = [caixas.reduce((a, b) => (b.peso > a.peso ? b : a)).cor];
  while (centros.length < quantidade) {
    let melhor = null;
    let nota = CORES_IGUAIS ** 2;
    for (const c of caixas) {
      const { d2 } = maisProxima(c.cor, centros);
      if (d2 > CORES_IGUAIS ** 2 && d2 * c.peso > nota) [nota, melhor] = [d2 * c.peso, c.cor];
    }
    if (!melhor) break;
    centros.push(melhor);
  }

  const separar = () => {
    const grupos = centros.map(() => []);
    for (const c of caixas) grupos[maisProxima(c.cor, centros).indice].push(c);
    return grupos.filter((g) => g.length);
  };
  for (let volta = 0; volta < 12; volta++) centros = separar().map(media);

  for (let a = 0; a < centros.length; a++) {
    for (let b = centros.length - 1; b > a; b--) {
      if (distancia2(centros[a], centros[b]) < CORES_IGUAIS ** 2) centros.splice(b, 1);
    }
  }
  const total = caixas.reduce((t, c) => t + c.peso, 0);
  return separar().map((g) => ({ cor: media(g), parte: g.reduce((t, c) => t + c.peso, 0) / total }));
}

function escolherCores(caixas, quantidade) {
  if (quantidade) return agrupar(caixas, quantidade).map((g) => g.cor);
  const relevantes = agrupar(caixas, 8).filter((g) => g.parte >= 0.01);
  if (relevantes.length <= MAXIMO_SUGERIDO) return relevantes.map((g) => g.cor);
  return agrupar(caixas, MAXIMO_SUGERIDO).map((g) => g.cor);
}

/**
 * Devolve { mapa, linhas, erroDeCor } ou null se não sobrar desenho.
 * `mapa` tem um rótulo por pixel, que aponta para a lista `linhas`.
 */
export function reduzirCores(imagem, { cores, tirarFundo, tolerancia }) {
  const { width: w, height: h, data } = imagem;
  const total = w * h;
  const fundo = tirarFundo ? corDoFundo(imagem) : null;

  const ehFundo = new Uint8Array(total);
  const desenho = [];
  for (let i = 0; i < total; i++) {
    if (!opaco(data, i) || (fundo && distancia2(corDoPixel(data, i), fundo) <= tolerancia ** 2)) ehFundo[i] = 1;
    else desenho.push(i);
  }
  if (!desenho.length) return null;

  // Pixel "liso" é igual aos vizinhos: fica de fora a mistura de cores das bordas.
  const liso = (i) => {
    const x = i % w;
    for (const j of [x > 0 ? i - 1 : i, x < w - 1 ? i + 1 : i, i >= w ? i - w : i, i + w < total ? i + w : i]) {
      if (!opaco(data, j)) continue;
      for (let k = 0; k < 3; k++) if (Math.abs(data[i * 4 + k] - data[j * 4 + k]) > VARIACAO_LISA) return false;
    }
    return true;
  };
  const lisos = desenho.filter(liso);
  const caixas = histograma(data, lisos.length > desenho.length * 0.2 ? lisos : desenho);
  const centros = escolherCores(caixas, cores);

  const INDEFINIDO = -2;
  const certo = new Int16Array(total).fill(INDEFINIDO);
  for (let i = 0; i < total; i++) if (ehFundo[i]) certo[i] = FUNDO;
  for (const i of lisos) certo[i] = maisProxima(corDoPixel(data, i), centros).indice;

  const mapa = certo.slice();
  for (const i of desenho) {
    if (certo[i] === INDEFINIDO) mapa[i] = rotuloDaBorda(i, corDoPixel(data, i));
  }

  // Pixel de borda mistura as cores ao redor: escolhe uma delas, e não uma terceira.
  function rotuloDaBorda(i, cor) {
    const perto = new Set();
    const x = i % w;
    const y = (i - x) / w;
    for (let vy = Math.max(0, y - 2); vy <= Math.min(h - 1, y + 2); vy++) {
      for (let vx = Math.max(0, x - 2); vx <= Math.min(w - 1, x + 2); vx++) {
        const r = certo[vy * w + vx];
        if (r >= 0 || (r === FUNDO && fundo)) perto.add(r);
      }
    }
    const opcoes = [...perto];
    const cores = opcoes.map((r) => (r === FUNDO ? fundo : centros[r]));
    const geral = maisProxima(cor, centros);
    if (!opcoes.length) return geral.indice;
    const { indice, d2 } = maisProxima(cor, cores);
    return opcoes.length > 1 || d2 < 60 ** 2 ? opcoes[indice] : geral.indice;
  }

  let erro = 0;
  let peso = 0;
  for (const c of caixas) {
    erro += maisProxima(c.cor, centros).d2 * c.peso;
    peso += c.peso;
  }

  // Cores que caem na mesma linha viram uma só.
  const linhas = [];
  const troca = centros.map((c) => {
    const linha = linhaMaisParecida(c);
    const jaTem = linhas.findIndex((l) => l.codigoBrother === linha.codigoBrother);
    return jaTem >= 0 ? jaTem : linhas.push(linha) - 1;
  });
  for (let i = 0; i < total; i++) if (mapa[i] >= 0) mapa[i] = troca[mapa[i]];

  absorverManchas(mapa, w, h, Math.max(4, total * 0.00005));
  return { mapa, linhas, erroDeCor: Math.sqrt(erro / peso) };
}
