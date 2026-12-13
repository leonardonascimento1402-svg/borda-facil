// Leitor e gravador de .PES. Lê todas as versões e grava na versão 1,
// a mais simples e aceita pelas máquinas Brother.
// Portado do pyembroidery (licença MIT).
import { Escritor, lerTexto, lerU32 } from './binario.js';
import { escreverPEC, lerPEC } from './pec.js';
import {
  ErroLeitura, PONTO, SALTO, TROCA_COR,
  blocosPorComando, limites, pontosPorCor,
} from './padrao.js';

export const ehPES = (bytes) => lerTexto(bytes, 0, 4) === '#PES';

export function lerPES(bytes) {
  if (!ehPES(bytes)) throw new ErroLeitura('E01');
  if (bytes.length < 12) throw new ErroLeitura('E02');
  return { versao: lerTexto(bytes, 0, 8), ...lerPEC(bytes, lerU32(bytes, 8)) };
}

export function escreverPES(padrao) {
  const { pontos, cores } = padrao;
  const grupos = pontosPorCor(pontos).length;
  if (!pontos.some((p) => p[2] === PONTO)) throw new Error('O bordado não tem pontos');
  if (cores.length !== grupos) throw new Error(`O bordado usa ${grupos} cores, mas a lista tem ${cores.length}`);

  const escritor = new Escritor();
  escritor.texto('#PES0001');
  const preencherInicioPEC = escritor.reservar(4);
  escritor.u16(1, 1, 1, 0xffff, 0);
  const preencherSecoes = escreverMoldura(escritor, limites(pontos));
  preencherSecoes(escreverSegmentos(escritor, padrao));
  escritor.u16(0, 0);
  preencherInicioPEC(escritor.tamanho);
  escreverPEC(escritor, padrao);
  return escritor.finalizar();
}

function escreverMoldura(escritor, [x1, y1, x2, y2]) {
  const largura = x2 - x1;
  const altura = y2 - y1;
  escritor.u16(7);
  escritor.texto('CEmbOne');
  escritor.u16(0, 0, 0, 0, 0, 0, 0, 0);
  escritor.f32(1, 0, 0, 1, 350 + 1300 / 2 - largura / 2, 100 + altura + 1800 / 2 - altura / 2);
  escritor.u16(1, 0, 0, Math.trunc(largura), Math.trunc(altura));
  escritor.repetir(0, 8);
  const preencherSecoes = escritor.reservar(2);
  escritor.u16(0xffff, 0);
  return preencherSecoes;
}

function escreverSegmentos(escritor, { pontos, cores }) {
  const [x1, , , y2] = limites(pontos);
  const mudancas = []; // [número do segmento, código da cor]
  let indiceCor = 0;
  let segmentos = 0;
  let ultimo = [0, 0];

  escritor.u16(7);
  escritor.texto('CSewSeg');
  for (const bloco of blocosPorComando(pontos)) {
    const comando = bloco[0][2];
    if (comando === TROCA_COR) indiceCor += bloco.length;
    if (comando !== PONTO && comando !== SALTO) continue;

    const trecho = comando === SALTO ? [ultimo, bloco.at(-1)] : bloco;
    if (comando === PONTO) ultimo = bloco.at(-1);
    const codigo = cores[indiceCor].codigoBrother;

    if (segmentos) escritor.u16(0x8003);
    if (mudancas.at(-1)?.[1] !== codigo) mudancas.push([segmentos, codigo]);
    escritor.u16(comando === SALTO ? 1 : 0, codigo, trecho.length);
    for (const [x, y] of trecho) escritor.u16(Math.trunc(x - x1), Math.trunc(y - y2));
    segmentos++;
  }
  escritor.u16(mudancas.length, ...mudancas.flat());
  return segmentos;
}
