// Leitor e gravador de .DST (Tajima). Este formato não guarda as cores.
// Portado do pyembroidery (licença MIT).
import { Escritor, lerTexto } from './binario.js';
import { linhaBrother } from './cores.js';
import {
  CORTE, ErroLeitura, FIM, PONTO, SALTO, TROCA_COR,
  limites, nomeInterno, pontosPorCor,
} from './padrao.js';

const TAMANHO_CABECALHO = 512;
const MAIOR_PASSO = 121; // 12,1 mm em cada eixo
const SALTOS_DE_CORTE = 3; // três saltos seguidos mandam cortar a linha

// Cores de exemplo, só para a prévia e para converter em .PES.
const CORES_DE_EXEMPLO = [20, 5, 2, 13, 37, 12, 29, 7];

// Cada passo soma os pesos dos bits ligados: [byte, bit, peso].
const BITS_X = [[2, 2, 81], [2, 3, -81], [1, 2, 27], [1, 3, -27], [0, 2, 9], [0, 3, -9], [1, 0, 3], [1, 1, -3], [0, 0, 1], [0, 1, -1]];
const BITS_Y = [[2, 5, 81], [2, 4, -81], [1, 5, 27], [1, 4, -27], [0, 5, 9], [0, 4, -9], [1, 7, 3], [1, 6, -3], [0, 7, 1], [0, 6, -1]];

export const ehDST = (bytes) => lerTexto(bytes, 0, 3) === 'LA:';

// ---------- leitura ----------

export function lerDST(bytes) {
  if (!ehDST(bytes)) throw new ErroLeitura('E01');
  const pontos = juntarCortes(lerPassos(bytes));
  const cores = pontosPorCor(pontos)
    .map((_, i) => linhaBrother(CORES_DE_EXEMPLO[i % CORES_DE_EXEMPLO.length]));
  return { versao: 'DST', nome: lerTexto(bytes, 3, 16).trim(), pontos, cores };
}

function lerPassos(bytes) {
  const pontos = [];
  let [x, y] = [0, 0];
  for (let i = TAMANHO_CABECALHO; i + 2 < bytes.length; i += 3) {
    const passo = bytes.subarray(i, i + 3);
    const somar = (bits) => bits.reduce((t, [byte, bit, peso]) => t + ((passo[byte] >> bit) & 1) * peso, 0);
    if ((passo[2] & 0xf3) === 0xf3) {
      pontos.push([x, y, FIM]);
      return pontos;
    }
    x += somar(BITS_X);
    y -= somar(BITS_Y);
    const comando = (passo[2] & 0xc3) === 0xc3 ? TROCA_COR : (passo[2] & 0x83) === 0x83 ? SALTO : PONTO;
    pontos.push([x, y, comando]);
  }
  throw new ErroLeitura('E02'); // acabou sem a marca de fim
}

function juntarCortes(pontos) {
  const saida = [];
  let saltos = [];
  let antes = [0, 0];
  for (const p of pontos) {
    if (p[2] === SALTO) { saltos.push(p); continue; }
    if (saltos.length >= SALTOS_DE_CORTE) {
      // O corte acontece onde a agulha parou, antes de ela andar.
      if (saida.length) saida.push([antes[0], antes[1], CORTE]);
      saida.push(saltos.at(-1));
    } else {
      saida.push(...saltos);
    }
    saltos = [];
    saida.push(p);
    antes = p;
  }
  return saida;
}

// ---------- escrita ----------

export function escreverDST(padrao) {
  const pontos = dividirPassos(padrao.pontos);
  if (!pontos.some((p) => p[2] === PONTO)) throw new Error('O bordado não tem pontos');
  const escritor = new Escritor();
  escreverCabecalho(escritor, padrao.nome, pontos);

  let [x, y] = [0, 0];
  for (const [px, py, comando] of pontos) {
    if (comando === FIM) break;
    if (comando === CORTE) {
      // Três saltos que se anulam: cortam a linha sem sair do lugar.
      for (const d of [2, -4, 2]) escritor.u8(...codificarPasso(d, d, SALTO));
    } else if (comando === TROCA_COR) {
      escritor.u8(0, 0, 0xc3);
    } else {
      escritor.u8(...codificarPasso(px - x, py - y, comando));
      [x, y] = [px, py];
    }
  }
  escritor.u8(0, 0, 0xf3);
  return escritor.finalizar();
}

/** Divide movimentos longos em saltos que cabem no formato; só o último passo fura o tecido. */
function dividirPassos(pontos) {
  const saida = [];
  let [x, y] = [0, 0];
  for (const [px, py, comando] of pontos) {
    if (comando !== PONTO && comando !== SALTO) { saida.push([x, y, comando]); continue; }
    const [alvoX, alvoY] = [Math.round(px), Math.round(py)];
    const [dx, dy] = [alvoX - x, alvoY - y];
    const partes = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / MAIOR_PASSO));
    for (let k = 1; k <= partes; k++) {
      saida.push([Math.round(x + (dx * k) / partes), Math.round(y + (dy * k) / partes), k < partes ? SALTO : comando]);
    }
    [x, y] = [alvoX, alvoY];
  }
  if (saida.at(-1)?.[2] !== FIM) saida.push([x, y, FIM]);
  return saida;
}

function codificarPasso(dx, dy, comando) {
  const passo = [0, 0, comando === SALTO ? 0x83 : 0x03];
  for (const [distancia, bits] of [[dx, BITS_X], [-dy, BITS_Y]]) {
    let resto = distancia;
    for (const [byte, bit, peso] of bits) {
      // Usa o peso só quando os pesos menores não dão conta do que falta.
      const alcanceMenores = (Math.abs(peso) - 1) / 2;
      if (resto * Math.sign(peso) > alcanceMenores) {
        passo[byte] |= 1 << bit;
        resto -= peso;
      }
    }
    if (resto !== 0) throw new RangeError('Distância grande demais para o formato DST');
  }
  return passo;
}

function escreverCabecalho(escritor, nome, pontos) {
  const [x1, y1, x2, y2] = limites(pontos);
  const [fx, fy] = pontos.at(-1);
  const numero = (v, n) => String(Math.abs(v)).padStart(n);
  const comSinal = (v) => (v >= 0 ? '+' : '-') + numero(v, 5);
  const campos = [
    `LA:${nomeInterno(nome, 16).padEnd(16)}`,
    `ST:${numero(pontos.length, 7)}`,
    `CO:${numero(pontos.filter((p) => p[2] === TROCA_COR).length, 3)}`,
    `+X:${numero(x2, 5)}`, `-X:${numero(x1, 5)}`,
    `+Y:${numero(y2, 5)}`, `-Y:${numero(y1, 5)}`,
    `AX:${comSinal(fx)}`, `AY:${comSinal(-fy)}`,
    'MX:+    0', 'MY:+    0', 'PD:******',
  ];
  escritor.texto(campos.map((c) => `${c}\r`).join(''));
  escritor.u8(0x1a);
  escritor.repetir(0x20, TAMANHO_CABECALHO - escritor.tamanho);
}
