// PEC: a parte do arquivo .PES que a máquina Brother realmente lê.
// Portado do pyembroidery (licença MIT).
import { lerTexto, lerU24 } from './binario.js';
import { linhaBrother } from './cores.js';
import { desenharMiniatura } from './miniatura.js';
import {
  CORTE, ErroLeitura, FIM, PONTO, SALTO, TROCA_COR,
  limites, nomeInterno, pontosPorCor,
} from './padrao.js';

const TAMANHO_CABECALHO = 512; // textos e lista de cores
const TAMANHO_INFO_PONTOS = 16; // tamanho do bloco e medidas, logo antes dos pontos
const MAIOR_PASSO = 2047; // 12 bits com sinal
const MARCA_SALTO = 0x10;
const MARCA_CORTE = 0x20;

// ---------- leitura ----------

export function lerPEC(bytes, inicio) {
  const bloco = inicio + TAMANHO_CABECALHO;
  if (bloco + TAMANHO_INFO_PONTOS > bytes.length) throw new ErroLeitura('E02');
  if (lerTexto(bytes, inicio, 3) !== 'LA:') throw new ErroLeitura('E03');

  const fimDoBloco = bloco + lerU24(bytes, bloco + 2);
  if (fimDoBloco > bytes.length) throw new ErroLeitura('E02');

  const pontos = lerPontos(bytes, bloco + TAMANHO_INFO_PONTOS, fimDoBloco);
  const quantidade = bytes[inicio + 48] + 1;
  const codigos = [...bytes.subarray(inicio + 49, inicio + 49 + quantidade)];
  const cores = pontosPorCor(pontos).map((_, i) => linhaBrother(codigos[i]));
  return { nome: lerTexto(bytes, inicio + 3, 16).trim(), pontos, cores };
}

function lerPontos(bytes, inicio, fim) {
  const pontos = [];
  let [x, y, i] = [0, 0, inicio];

  // Cada distância ocupa 1 byte (7 bits) ou 2 bytes (12 bits mais marcas).
  const lerDistancia = () => {
    const primeiro = bytes[i++];
    if (!(primeiro & 0x80)) return { valor: (primeiro << 25) >> 25, marcas: 0 };
    const valor = (((primeiro << 8) | bytes[i++]) << 20) >> 20;
    return { valor, marcas: primeiro & (MARCA_SALTO | MARCA_CORTE) };
  };

  while (i < fim) {
    if (bytes[i] === 0xff) {
      pontos.push([x, y, FIM]);
      return pontos;
    }
    if (bytes[i] === 0xfe && bytes[i + 1] === 0xb0) {
      i += 3;
      pontos.push([x, y, TROCA_COR]);
      continue;
    }
    const dx = lerDistancia();
    const dy = lerDistancia();
    const marcas = dx.marcas | dy.marcas;
    if (marcas & MARCA_CORTE && !(marcas & MARCA_SALTO)) pontos.push([x, y, CORTE]);
    x += dx.valor;
    y += dy.valor;
    pontos.push([x, y, marcas ? SALTO : PONTO]);
  }
  throw new ErroLeitura('E02'); // acabou sem a marca de fim
}

// ---------- escrita ----------

export function escreverPEC(escritor, padrao) {
  const { pontos } = padrao;
  const codigos = padrao.cores.map((c) => c.codigoBrother);
  const area = limites(pontos);

  escritor.texto(`LA:${nomeInterno(padrao.nome, 8).padEnd(16)}\r`);
  escritor.repetir(0x20, 12);
  escritor.u8(0xff, 0x00, 6, 38); // miniatura de 6 bytes por 38 linhas
  escritor.repetir(0x20, 12);
  escritor.u8(codigos.length - 1, ...codigos);
  escritor.repetir(0x20, 463 - codigos.length);

  const inicio = escritor.tamanho;
  escritor.u16(0);
  const preencherTamanho = escritor.reservar(3);
  escritor.u8(0x31, 0xff, 0xf0);
  escritor.u16(Math.round(area[2] - area[0]), Math.round(area[3] - area[1]), 0x1e0, 0x1b0);
  escreverPontos(escritor, pontos);
  preencherTamanho(escritor.tamanho - inicio);

  const costurados = pontos.filter((p) => p[2] === PONTO);
  escritor.u8(...desenharMiniatura(costurados, area, 4));
  for (const grupo of pontosPorCor(pontos)) escritor.u8(...desenharMiniatura(grupo, area, 5));
}

function escreverDistancia(escritor, valor, marca) {
  if (!marca && valor > -64 && valor < 63) {
    escritor.u8(valor & 0x7f);
    return;
  }
  if (Math.abs(valor) > MAIOR_PASSO) throw new RangeError('Distância grande demais para o formato PES');
  escritor.u8(0x80 | marca | ((valor >> 8) & 0x0f), valor);
}

function escreverPontos(escritor, pontos) {
  let [x, y] = [0, 0];
  let depoisDeSalto = true;
  let corDois = true;
  let primeiro = true;

  for (const [px, py, comando] of pontos) {
    // O corte não ocupa bytes: ele vai marcado no salto seguinte.
    if (comando === CORTE) { primeiro = false; continue; }
    if (comando === FIM) break;
    const dx = Math.round(px - x);
    const dy = Math.round(py - y);

    if (comando === TROCA_COR) {
      if (depoisDeSalto) escritor.u8(0, 0);
      depoisDeSalto = false;
      escritor.u8(0xfe, 0xb0, corDois ? 2 : 1);
      corDois = !corDois;
    } else {
      const salto = comando === SALTO;
      if (!salto && depoisDeSalto && dx !== 0 && dy !== 0) escritor.u8(0, 0);
      const marca = salto ? (primeiro ? MARCA_SALTO : MARCA_CORTE) : 0;
      escreverDistancia(escritor, dx, marca);
      escreverDistancia(escritor, dy, marca);
      depoisDeSalto = salto;
      x += dx;
      y += dy;
    }
    primeiro = false;
  }
  escritor.u8(0xff);
}
