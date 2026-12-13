// Um "padrão" é o bordado na memória, igual para todos os formatos:
//   { nome, pontos: [[x, y, comando], ...], cores: [{ hex, nomeLinha, codigoBrother }] }
// Unidade: 0,1 mm. O eixo y cresce para baixo.

export const PONTO = 0;
export const SALTO = 1;
export const CORTE = 2;
export const FIM = 4;
export const TROCA_COR = 5;

/** Erro de leitura com o código da regra (E01, E02 ou E03). */
export class ErroLeitura extends Error {
  constructor(codigo) {
    super(`Falha ao ler o bordado (${codigo})`);
    this.name = 'ErroLeitura';
    this.codigo = codigo;
  }
}

/** Retângulo que contém os pontos: [x1, y1, x2, y2]. */
export function limites(pontos) {
  if (!pontos.length) return [0, 0, 0, 0];
  let [x1, y1, x2, y2] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const [x, y] of pontos) {
    if (x < x1) x1 = x;
    if (x > x2) x2 = x;
    if (y < y1) y1 = y;
    if (y > y2) y2 = y;
  }
  return [x1, y1, x2, y2];
}

/** Separa a lista toda vez que o comando muda. */
export function blocosPorComando(pontos) {
  const blocos = [];
  for (const p of pontos) {
    const atual = blocos.at(-1);
    if (atual && atual[0][2] === p[2]) atual.push(p);
    else blocos.push([p]);
  }
  return blocos;
}

/** Separa só os pontos costurados, um grupo para cada cor (o grupo pode ser vazio). */
export function pontosPorCor(pontos) {
  const grupos = [[]];
  for (const p of pontos) {
    if (p[2] === PONTO) grupos.at(-1).push(p);
    else if (p[2] === TROCA_COR) grupos.push([]);
  }
  return grupos;
}

/** Medidas usadas na conferência e na tela. */
export function medir(padrao) {
  const costurados = padrao.pontos.filter((p) => p[2] === PONTO);
  const [x1, y1, x2, y2] = limites(costurados);
  let maiorPonto = 0;
  let trocasDeCor = 0;
  let anterior = null;
  for (const p of padrao.pontos) {
    if (p[2] === TROCA_COR) trocasDeCor++;
    // O primeiro comando só leva a agulha até o começo do desenho.
    if (p[2] === PONTO && anterior) {
      maiorPonto = Math.max(maiorPonto, Math.hypot(p[0] - anterior[0], p[1] - anterior[1]));
    }
    anterior = p;
  }
  return {
    larguraMm: (x2 - x1) / 10,
    alturaMm: (y2 - y1) / 10,
    totalPontos: costurados.length,
    trocasDeCor,
    maiorPontoMm: maiorPonto / 10,
  };
}

/** Centraliza o desenho e garante começo e fim corretos, para regravar o arquivo. */
export function prepararParaGravar(padrao) {
  const [x1, y1, x2, y2] = limites(padrao.pontos.filter((p) => p[2] === PONTO));
  const cx = Math.round((x1 + x2) / 2);
  const cy = Math.round((y1 + y2) / 2);
  const pontos = padrao.pontos
    .filter((p) => p[2] !== FIM)
    .map(([x, y, comando]) => [x - cx, y - cy, comando]);
  if (pontos.length && pontos[0][2] !== SALTO) pontos.unshift([pontos[0][0], pontos[0][1], SALTO]);
  const [ux, uy] = pontos.at(-1) ?? [0, 0];
  pontos.push([ux, uy, FIM]);
  return { ...padrao, pontos };
}

/** Nome interno do arquivo: só letras simples, sem acento. */
export function nomeInterno(nome, tamanho) {
  const simples = (nome || 'BORDADO').normalize('NFD').replace(/[^\x20-\x7E]/g, '');
  return simples.slice(0, tamanho);
}
