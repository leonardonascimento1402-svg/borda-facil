// Funções de apoio dos testes.
import { readFileSync } from 'node:fs';
import { linhaBrother } from '../src/formatos/cores.js';
import { FIM, PONTO, SALTO, TROCA_COR } from '../src/formatos/padrao.js';

export const CASOS = ['uma-cor', 'tres-cores'];

export const lerReferencia = (arquivo) =>
  new Uint8Array(readFileSync(new URL(`referencia/${arquivo}`, import.meta.url)));

export function padraoDeReferencia(nome) {
  const { cores, pontos } = JSON.parse(readFileSync(new URL(`referencia/${nome}.json`, import.meta.url), 'utf8'));
  return { nome, pontos, cores: cores.map(linhaBrother) };
}

/** Bordado em zigue-zague com o tamanho pedido em milímetros. */
export function criarPadrao({ larguraMm = 50, alturaMm = 50, trocas = 0, totalPontos = 400 } = {}) {
  const [l, a] = [larguraMm * 10, alturaMm * 10];
  // Vai e volta em linhas verticais, com pontos de até 3 mm.
  const caminho = [];
  const passos = Math.ceil(a / 30);
  const colunas = Math.ceil(l / 30);
  for (let c = 0; c <= colunas; c++) {
    for (let p = 0; p <= passos; p++) {
      const linha = c % 2 ? passos - p : p;
      caminho.push([Math.round((l * c) / colunas), Math.round((a * linha) / passos), PONTO]);
    }
  }
  const [ux, uy] = caminho.at(-1);
  while (caminho.length < totalPontos) caminho.push([ux - (caminho.length % 2) * 10, uy, PONTO]);
  const pontos = [[0, 0, SALTO], ...caminho];
  for (let t = 0; t < trocas; t++) pontos.push([ux, uy, TROCA_COR], [ux - 10, uy, PONTO], [ux, uy, PONTO]);
  pontos.push([ux, uy, FIM]);
  return { nome: 'TESTE', pontos, cores: Array.from({ length: trocas + 1 }, (_, i) => linhaBrother((i % 60) + 1)) };
}

export const soPontos = (padrao) => padrao.pontos.filter((p) => p[2] === PONTO);
