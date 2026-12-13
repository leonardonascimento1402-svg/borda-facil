// Transforma uma imagem em bordado. Não usa nada do navegador: recebe só os pixels.
import { LIMITES } from '../validador.js';
import { reduzirCores } from './cores-da-imagem.js';
import { Costura } from './costura.js';
import { FUNDO, absorverManchas, alisar, separarRegioes } from './regioes.js';
import { contornar, criarRotas, preencher } from './tracados.js';

export const MARGEM_MM = 3;
export const TAMANHO_MINIMO_MM = 20;
export const NIVEIS_DE_FUNDO = [20, 32, 45, 65, 90]; // do que tira menos ao que tira mais

export const OPCOES_PADRAO = {
  bastidor: '10x10',
  tamanhoMm: null, // lado maior; null usa o maior que cabe
  cores: null, // de 2 a 8; null deixa o app escolher
  tirarFundo: true,
  nivelDeFundo: 2,
  contorno: true,
};

const CELULA_MM = 0.2;
const UNIDADES = CELULA_MM * 10; // uma célula em décimos de milímetro
const mm = (v) => v / CELULA_MM;
const MANCHA_MINIMA = 1.2 / CELULA_MM ** 2; // 1,2 mm²

const LINHAS_DE_COBERTURA = { espaco: mm(0.4), ponto: mm(3.5), sobra: mm(0.2) };
const LINHAS_DE_BASE = { espaco: mm(2.5), ponto: mm(3.5), sobra: -mm(0.4) };
const LADO_MINIMO_DA_BASE = mm(5);
const PONTO_DO_CONTORNO = mm(2.4);
const ANGULOS = [45, 135, 20, 110, 70, 160, 0, 90].map((g) => (g * Math.PI) / 180);

/** A imagem não tem nada que dê para bordar. */
export class ImagemSemDesenho extends Error {}

/** Maior largura e altura que cabem no bastidor, já com a margem. */
function maiorTamanho(bastidor, proporcao) {
  const limite = bastidor === '13x18' ? LIMITES.bastidorGrande : LIMITES.bastidorPequeno;
  const [l, a] = [limite.larguraMm - 2 * MARGEM_MM, limite.alturaMm - 2 * MARGEM_MM];
  const largura = Math.min(l, a * proporcao);
  return [largura, largura / proporcao];
}

/**
 * `imagem` é { width, height, data } com pixels RGBA.
 * Devolve { padrao, tamanhoMm, tamanhoMaximoMm, complexa }.
 */
export function converterImagem(imagem, opcoes = {}) {
  const o = { ...OPCOES_PADRAO, ...opcoes };
  const reduzida = reduzirCores(imagem, {
    cores: o.cores && Math.min(8, Math.max(2, o.cores)),
    tirarFundo: o.tirarFundo,
    tolerancia: NIVEIS_DE_FUNDO[o.nivelDeFundo],
  });
  const area = reduzida && areaDoDesenho(reduzida.mapa, imagem.width);
  if (!area) throw new ImagemSemDesenho();

  const maximo = maiorTamanho(o.bastidor, area.largura / area.altura);
  const tamanhoMaximoMm = Math.max(...maximo);
  const tamanhoMm = Math.min(tamanhoMaximoMm, Math.max(TAMANHO_MINIMO_MM, o.tamanhoMm ?? tamanhoMaximoMm));
  const escala = tamanhoMm / tamanhoMaximoMm;
  const [largura, altura] = maximo.map((v) => Math.max(1, Math.floor(mm(v * escala) + 1e-6)));

  const grade = montarGrade(reduzida.mapa, imagem.width, area, largura, altura);
  const { regioes, dono } = separarRegioes(grade, largura, altura);
  const bordadas = regioes.filter((r) => r.rotulo !== FUNDO);
  if (!bordadas.length) throw new ImagemSemDesenho();

  const ordem = ordenarCores(bordadas, reduzida.linhas);
  const pontos = costurar(bordadas, ordem, dono, largura, altura, o.contorno);
  return {
    padrao: { nome: 'BORDADO', pontos, cores: ordem.map((r) => reduzida.linhas[r]) },
    tamanhoMm,
    tamanhoMaximoMm,
    complexa: reduzida.erroDeCor > 24 || bordadas.length > 120,
  };
}

function areaDoDesenho(mapa, w) {
  let [x1, y1, x2, y2] = [Infinity, Infinity, -1, -1];
  mapa.forEach((r, i) => {
    if (r === FUNDO) return;
    const x = i % w;
    const y = (i - x) / w;
    x1 = Math.min(x1, x);
    x2 = Math.max(x2, x);
    y1 = Math.min(y1, y);
    y2 = Math.max(y2, y);
  });
  return x2 < 0 ? null : { x1, y1, largura: x2 - x1 + 1, altura: y2 - y1 + 1 };
}

/** Passa o mapa da imagem para a grade de 0,2 mm do bordado. */
function montarGrade(mapa, w, area, largura, altura) {
  let grade = new Int16Array(largura * altura);
  for (let y = 0; y < altura; y++) {
    const linha = (area.y1 + Math.floor(((y + 0.5) * area.altura) / altura)) * w;
    for (let x = 0; x < largura; x++) {
      grade[y * largura + x] = mapa[linha + area.x1 + Math.floor(((x + 0.5) * area.largura) / largura)];
    }
  }
  for (let k = 0; k < 2; k++) grade = alisar(grade, largura, altura);
  absorverManchas(grade, largura, altura, MANCHA_MINIMA);
  return grade;
}

/** Áreas grandes primeiro e linhas escuras por último, como num contorno. */
function ordenarCores(regioes, linhas) {
  const areas = new Map();
  for (const r of regioes) areas.set(r.rotulo, (areas.get(r.rotulo) ?? 0) + r.celulas.length);
  const escura = (rotulo) => {
    const n = parseInt(linhas[rotulo].hex.slice(1), 16);
    return 0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255) < 60;
  };
  return [...areas.keys()].sort((a, b) => escura(a) - escura(b) || areas.get(b) - areas.get(a));
}

const distancia = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);

function tirarMaisPerto(lista, medida) {
  let indice = 0;
  for (let k = 1, menor = medida(lista[0]); k < lista.length; k++) {
    const d = medida(lista[k]);
    if (d < menor) [menor, indice] = [d, k];
  }
  return lista.splice(indice, 1)[0];
}

function costurar(regioes, ordem, dono, largura, altura, comContorno) {
  const costura = new Costura();
  const acharRota = criarRotas(dono, largura, altura);
  const limitar = (v, maximo) => Math.round(Math.min(maximo, Math.max(0, v)) * UNIDADES - (maximo * UNIDADES) / 2);
  const paraTecido = ([x, y]) => [limitar(x, largura), limitar(y, altura)];
  const paraCelula = ([x, y]) => [x / UNIDADES + largura / 2, y / UNIDADES + altura / 2];

  ordem.forEach((rotulo, indice) => {
    if (indice) costura.trocarCor();
    const faltam = regioes.filter((r) => r.rotulo === rotulo);
    while (faltam.length) {
      const agulha = paraCelula(costura.posicao);
      const regiao = tirarMaisPerto(faltam, (r) => distancia(agulha, [(r.x1 + r.x2) / 2, (r.y1 + r.y2) / 2]));
      const dentro = (x, y) => x >= 0 && y >= 0 && x < largura && y < altura
        && dono[Math.floor(y) * largura + Math.floor(x)] === regiao.id;
      const rota = (p, q) => acharRota(paraCelula(p), paraCelula(q), regiao.id)?.map(paraTecido) ?? null;

      for (const caminhos of etapas(regiao, dentro, ANGULOS[indice % ANGULOS.length], dono, largura, altura, comContorno)) {
        const restantes = caminhos.map((c) => c.map(paraTecido)).filter((c) => c.length > 1);
        while (restantes.length) {
          const aqui = costura.posicao;
          const caminho = tirarMaisPerto(restantes, (c) => Math.min(distancia(aqui, c[0]), distancia(aqui, c.at(-1))));
          if (distancia(aqui, caminho.at(-1)) < distancia(aqui, caminho[0])) caminho.reverse();
          costura.adicionar(comecarPerto(caminho, aqui), rota);
        }
      }
    }
  });
  return costura.terminar();
}

/** O que costurar em cada região: base para firmar o tecido, cobertura e contorno. */
function etapas(regiao, dentro, angulo, dono, largura, altura, comContorno) {
  const lado = Math.min(regiao.x2 - regiao.x1, regiao.y2 - regiao.y1);
  const base = lado >= LADO_MINIMO_DA_BASE
    ? preencher(regiao, dentro, { ...LINHAS_DE_BASE, angulo: angulo + Math.PI / 2 }) : [];
  const cobertura = preencher(regiao, dentro, { ...LINHAS_DE_COBERTURA, angulo });
  const contorno = comContorno || !cobertura.length
    ? contornar(regiao, dono, largura, altura, { ponto: PONTO_DO_CONTORNO }) : [];
  return [base, cobertura, contorno];
}

/** Numa volta fechada dá para começar de qualquer ponto: usa o mais perto da agulha. */
function comecarPerto(caminho, agulha) {
  if (distancia(caminho[0], caminho.at(-1)) > 0) return caminho;
  let melhor = 0;
  caminho.forEach((p, i) => { if (distancia(p, agulha) < distancia(caminho[melhor], agulha)) melhor = i; });
  return melhor ? [...caminho.slice(melhor), ...caminho.slice(1, melhor + 1)] : caminho;
}
