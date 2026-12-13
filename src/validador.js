// Confere um arquivo de bordado antes de ele ir para o pendrive.
import { ehDST, lerDST } from './formatos/dst.js';
import { ErroLeitura, medir, prepararParaGravar } from './formatos/padrao.js';
import { ehPES, escreverPES, lerPES } from './formatos/pes.js';
import { extensao, nomePrecisaTrocar, sanitizarNome } from './nome-arquivo.js';

export const LIMITES = {
  bastidorPequeno: { larguraMm: 100, alturaMm: 100 },
  bastidorGrande: { larguraMm: 130, alturaMm: 180 },
  totalPontos: 60000,
  pontoMm: 12.7,
  trocasDeCor: 15,
};

export const MENSAGENS = {
  E01: 'Esse arquivo não é de bordado ou está estragado.',
  E02: 'O arquivo veio pela metade. Baixe de novo.',
  E03: 'O arquivo está estragado por dentro.',
  E04: 'O desenho é maior que o bastidor grande.',
  A01: 'Use o bastidor grande (13 x 18).',
  A02: 'Bordado muito grande, vai demorar bastante.',
  A03: 'Tem pontos muito compridos.',
  A04: 'Vou trocar o nome do arquivo para a máquina ler sem erro.',
  A05: 'O nome do arquivo está sem o final certo.',
  A06: 'Versão do arquivo incomum, vou regravar.',
  I01: 'Muitas trocas de linha.',
};

const cabe = (medidas, bastidor) =>
  medidas.larguraMm <= bastidor.larguraMm && medidas.alturaMm <= bastidor.alturaMm;

export function escolherBastidor(medidas) {
  if (cabe(medidas, LIMITES.bastidorPequeno)) return '10x10';
  if (cabe(medidas, LIMITES.bastidorGrande)) return '13x18';
  return 'nao_cabe';
}

function versaoConhecida(versao) {
  const numero = /^#PES(\d{4})$/.exec(versao)?.[1];
  return numero !== undefined && Number(numero) >= 1 && Number(numero) <= 100;
}

/**
 * Confere os bytes e o nome. Nunca lança erro por causa do conteúdo do arquivo.
 * Devolve { formato, versao, status, problemas, nomeArquivo, medidas, bastidor, padrao }.
 * Se o arquivo não abre, `medidas`, `bastidor` e `padrao` são null.
 */
export function conferirArquivo(bytes, nome) {
  const formato = ehPES(bytes) ? 'PES' : ehDST(bytes) ? 'DST' : 'desconhecido';
  const codigos = [];
  let padrao = null;
  let medidas = null;
  let bastidor = null;

  try {
    if (formato === 'desconhecido') throw new ErroLeitura('E01');
    const lido = formato === 'PES' ? lerPES(bytes) : lerDST(bytes);
    const medidasLidas = medir(lido);
    if (medidasLidas.totalPontos === 0) throw new ErroLeitura('E03'); // abre, mas não borda nada
    padrao = lido;
    medidas = medidasLidas;
  } catch (erro) {
    if (!(erro instanceof ErroLeitura)) throw erro;
    codigos.push(erro.codigo);
  }

  if (padrao) {
    bastidor = escolherBastidor(medidas);
    if (bastidor === 'nao_cabe') codigos.push('E04');
    if (bastidor === '13x18') codigos.push('A01');
    if (medidas.totalPontos > LIMITES.totalPontos) codigos.push('A02');
    if (medidas.maiorPontoMm > LIMITES.pontoMm) codigos.push('A03');
    if (nomePrecisaTrocar(nome)) codigos.push('A04');
    if (extensao(nome) !== formato) codigos.push('A05');
    if (formato === 'PES' && !versaoConhecida(padrao.versao)) codigos.push('A06');
    if (medidas.trocasDeCor > LIMITES.trocasDeCor) codigos.push('I01');
  }

  return {
    formato,
    versao: padrao?.versao ?? null,
    status: codigos.some((c) => c[0] === 'E') ? 'erro' : codigos.some((c) => c[0] === 'A') ? 'aviso' : 'ok',
    problemas: codigos.map((codigo) => ({ codigo, mensagemSimples: MENSAGENS[codigo] })),
    nomeArquivo: formato === 'desconhecido' ? null : sanitizarNome(nome, formato),
    medidas,
    bastidor,
    padrao,
  };
}

/**
 * Bytes prontos para o pendrive. O arquivo original é mantido como está;
 * só é regravado quando a versão é incomum (A06).
 */
export function arquivoPronto(bytes, conferencia) {
  if (conferencia.status === 'erro') throw new Error('Este arquivo não pode ir para a máquina');
  const regravar = conferencia.problemas.some((p) => p.codigo === 'A06');
  return regravar ? escreverPES(prepararParaGravar(conferencia.padrao)) : bytes;
}
