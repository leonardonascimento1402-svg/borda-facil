// Desenha o bordado como ele vai ficar no tecido.
import { PONTO, TROCA_COR, limites } from './formatos/padrao.js';

const TECIDO = '#e6dfd0'; // bege, para a linha branca também aparecer
const BASTIDORES = { '10x10': [1000, 1000], '13x18': [1300, 1800] };

/** Com `bastidor`, mostra o tamanho do desenho dentro dele. Sem, o desenho enche a tela. */
export function desenharBordado(tela, padrao, { bastidor, larguraPx = 640 } = {}) {
  const [x1, y1, x2, y2] = limites(padrao.pontos.filter((p) => p[2] === PONTO));
  const [l, a] = BASTIDORES[bastidor] ?? [(x2 - x1) * 1.08 + 10, (y2 - y1) * 1.08 + 10];
  const escala = larguraPx / Math.max(l, a);
  tela.width = Math.max(1, Math.round(l * escala));
  tela.height = Math.max(1, Math.round(a * escala));

  const c = tela.getContext('2d');
  c.fillStyle = TECIDO;
  c.fillRect(0, 0, tela.width, tela.height);
  c.translate(tela.width / 2, tela.height / 2);
  c.scale(escala, escala);
  c.translate(-(x1 + x2) / 2, -(y1 + y2) / 2);
  c.lineCap = 'round';

  // Cada cor é desenhada duas vezes: uma sombra e a linha, um pouco mais fina.
  let cor = 0;
  let linha = new Path2D();
  const pintar = () => {
    c.strokeStyle = padrao.cores[cor]?.hex ?? '#000000';
    c.lineWidth = 4.6;
    c.stroke(linha);
    c.strokeStyle = 'rgba(0, 0, 0, 0.22)';
    c.lineWidth = 4.6;
    c.stroke(linha);
    c.strokeStyle = padrao.cores[cor]?.hex ?? '#000000';
    c.lineWidth = 3;
    c.stroke(linha);
  };
  let anterior = null;
  for (const p of padrao.pontos) {
    if (p[2] === PONTO && anterior) {
      linha.moveTo(anterior[0], anterior[1]);
      linha.lineTo(p[0], p[1]);
    } else if (p[2] === TROCA_COR) {
      pintar();
      cor++;
      linha = new Path2D();
    }
    anterior = p;
  }
  pintar();
}

export function criarMiniatura(padrao) {
  const tela = document.createElement('canvas');
  desenharBordado(tela, padrao, { larguraPx: 240 });
  return new Promise((pronto) => { tela.toBlob(pronto, 'image/png'); });
}
