import { limites } from './padrao.js';

// Miniaturas preto e branco (48 x 38) que a máquina mostra no visor.
const BYTES_POR_LINHA = 6;

// Moldura vazia de cantos arredondados, 6 bytes por linha.
const MOLDURA = [
  0, 0, 0, 0, 0, 0,
  240, 255, 255, 255, 255, 15,
  8, 0, 0, 0, 0, 16,
  4, 0, 0, 0, 0, 32,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  2, 0, 0, 0, 0, 64,
  4, 0, 0, 0, 0, 32,
  8, 0, 0, 0, 0, 16,
  240, 255, 255, 255, 255, 15,
  0, 0, 0, 0, 0, 0,
];

/** Desenha os pontos dentro da moldura e devolve os 228 bytes da miniatura. */
export function desenharMiniatura(pontos, area, folga) {
  const imagem = MOLDURA.slice();
  const [x1, y1, x2, y2] = area ?? limites(pontos);
  const larguraPx = BYTES_POR_LINHA * 8;
  const alturaPx = imagem.length / BYTES_POR_LINHA;
  const escala = Math.min(
    (larguraPx - folga) / (x2 - x1 || 1),
    (alturaPx - folga) / (y2 - y1 || 1),
  );
  const dx = (-(x2 + x1) / 2) * escala + larguraPx / 2;
  const dy = (-(y2 + y1) / 2) * escala + alturaPx / 2;
  for (const [px, py] of pontos) {
    const x = Math.floor(px * escala + dx);
    const y = Math.floor(py * escala + dy);
    if (x < 0 || y < 0 || x >= larguraPx || y >= alturaPx) continue;
    imagem[y * BYTES_POR_LINHA + (x >> 3)] |= 1 << (x & 7);
  }
  return imagem;
}
