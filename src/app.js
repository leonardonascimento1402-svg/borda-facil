// Telas do Borda Fácil. Tudo acontece no próprio aparelho.
import { AJUSTES } from './ajustes.js';
import { OPCOES_PADRAO } from './conversor/converter.js';
import { escreverDST } from './formatos/dst.js';
import { medir, prepararParaGravar } from './formatos/padrao.js';
import { escreverPES } from './formatos/pes.js';
import { apagarBordado, guardarBordado, listarBordados } from './historico.js';
import { abrirImagem } from './imagem.js';
import { sanitizarNome } from './nome-arquivo.js';
import { criarMiniatura, desenharBordado } from './previa.js';
import { arquivoPronto, conferirArquivo, escolherBastidor } from './validador.js';

const $ = (seletor) => document.querySelector(seletor);
const $$ = (seletor) => document.querySelectorAll(seletor);
const TAMANHO_MAXIMO_BYTES = 20 * 1024 * 1024; // bordados reais têm bem menos de 1 MB

const RESULTADOS = {
  ok: { titulo: 'Pronto para a máquina', icone: '#i-ok' },
  aviso: { titulo: 'Pode usar, mas veja isto', icone: '#i-aviso' },
  erro: { titulo: 'Não leve para a máquina', icone: '#i-erro' },
};
const BASTIDORES = {
  '10x10': 'Pequeno (10 x 10 cm)',
  '13x18': 'Grande (13 x 18 cm)',
  nao_cabe: 'Não cabe em nenhum',
};

let trabalho = null; // imagem em preparo: { imagem, opcoes, atual }
let aberto = null; // arquivo na tela de resultado: { bytes, conferencia, id }
let ajusteAberto = null;

// ---------- peças de tela ----------

function criar(tag, propriedades = {}, ...filhos) {
  const elemento = Object.assign(document.createElement(tag), propriedades);
  elemento.append(...filhos);
  return elemento;
}

function criarBotao({ texto, detalhe, icone, aoTocar }) {
  const botao = criar('button', { type: 'button', className: 'botao', onclick: aoTocar });
  if (typeof icone === 'string') botao.innerHTML = `<svg aria-hidden="true"><use href="#i-${icone}"/></svg>`;
  else if (icone) botao.append(icone);
  botao.append(criar('span', {}, texto, ...(detalhe ? [criar('small', {}, detalhe)] : [])));
  return botao;
}

function preencherDados(lista, dados) {
  lista.replaceChildren(...dados.map(([rotulo, valor]) =>
    criar('div', {}, criar('dt', {}, rotulo), criar('dd', {}, valor))));
}

const numero = (v, casas = 0) =>
  v.toLocaleString('pt-BR', { minimumFractionDigits: casas, maximumFractionDigits: casas });
const textoTamanho = (m) => `${numero(m.larguraMm / 10, 1)} x ${numero(m.alturaMm / 10, 1)} cm`;

function avisar(texto) {
  $('#mensagem-texto').textContent = texto;
  $('#mensagem').showModal();
}

// ---------- navegação (o botão voltar do celular também funciona) ----------

const AO_ABRIR = {
  previa: mostrarPrevia,
  ajustes: mostrarAjustes,
  ajuste: mostrarAjuste,
  bordados: mostrarBordados,
};
// Telas que só fazem sentido com algo aberto (depois de recarregar a página, não há).
const PODE_ABRIR = {
  previa: () => trabalho?.atual,
  ajustes: () => trabalho?.atual,
  ajuste: () => trabalho?.atual && ajusteAberto,
  resultado: () => aberto,
  pendrive: () => aberto,
};

function mostrar(pedida) {
  const tela = PODE_ABRIR[pedida] && !PODE_ABRIR[pedida]() ? 'inicio' : pedida;
  for (const secao of $$('main > section')) secao.hidden = secao.id !== `tela-${tela}`;
  AO_ABRIR[tela]?.();
  window.scrollTo(0, 0);
  $(`#tela-${tela} h1`).focus();
}

function irPara(tela) {
  if (history.state?.tela !== tela) history.pushState({ tela }, '');
  mostrar(tela);
}

// ---------- imagem vira bordado ----------

let trabalhador = null;
let emAndamento = null; // pedido que está sendo convertido
let naFila = null; // só o último pedido importa

/** Converte em segundo plano. Se vier pedido novo, o anterior é descartado (null). */
function converter(imagem, opcoes) {
  return new Promise((pronto) => {
    naFila?.pronto(null);
    naFila = { imagem, opcoes, pronto };
    if (!emAndamento) converterProximo();
  });
}

function converterProximo() {
  emAndamento = naFila;
  naFila = null;
  $('#trabalhando').hidden = !emAndamento;
  if (!emAndamento) return;

  const terminar = (resposta) => {
    const { pronto } = emAndamento;
    pronto(naFila ? null : resposta);
    converterProximo();
  };
  trabalhador ??= new Worker(new URL('conversor/trabalhador.js', import.meta.url), { type: 'module' });
  trabalhador.onmessage = ({ data }) => terminar(data);
  trabalhador.onerror = () => {
    trabalhador.terminate();
    trabalhador = null;
    terminar({ erro: 'falha' });
  };
  trabalhador.postMessage({ imagem: emAndamento.imagem, opcoes: emAndamento.opcoes });
}

const FALHAS = {
  'sem-desenho': 'Não achei nenhum desenho para bordar. Tente outra imagem, com o desenho bem diferente do fundo.',
  falha: 'Não consegui fazer o bordado dessa imagem. Tente outra.',
};

async function receberImagem(arquivo) {
  $('#trabalhando').hidden = false;
  let imagem;
  try {
    imagem = await abrirImagem(arquivo);
  } catch (erro) {
    console.warn(erro);
    $('#trabalhando').hidden = true;
    avisar('Não consegui abrir essa imagem. Se for um PDF, abra ele, tire um print da tela e escolha o print.');
    return;
  }
  const opcoes = { ...OPCOES_PADRAO };
  const resposta = await converter(imagem, opcoes);
  if (!resposta) return;
  if (resposta.erro) {
    avisar(FALHAS[resposta.erro]);
    return;
  }
  trabalho = { imagem, opcoes, atual: resposta.resultado };
  $('#nome').value = arquivo.name.replace(/\.[^.]*$/, '').replace(/[_\s]+/g, ' ').trim();
  irPara('previa');
}

async function mudar(mudancas) {
  const destino = trabalho;
  const opcoes = { ...destino.opcoes, ...mudancas };
  const resposta = await converter(destino.imagem, opcoes);
  if (!resposta || destino !== trabalho) return;
  if (resposta.erro) {
    avisar(resposta.erro === 'sem-desenho' ? 'Assim o desenho some todo. Deixei como estava.' : FALHAS.falha);
    return;
  }
  Object.assign(trabalho, { opcoes, atual: resposta.resultado });
  const tela = history.state?.tela;
  if (['previa', 'ajustes', 'ajuste'].includes(tela)) AO_ABRIR[tela]();
}

/** Conta a costura, os cortes e o tempo de trocar a linha. É só uma ideia. */
function tempoAproximado({ totalPontos, trocasDeCor }) {
  const minutos = Math.max(5, Math.round((totalPontos / 350 + trocasDeCor * 2) / 5) * 5);
  if (minutos < 60) return `Cerca de ${minutos} minutos`;
  const [horas, resto] = [Math.floor(minutos / 60), minutos % 60];
  return `Cerca de ${horas} h${resto ? ` e ${resto} min` : ''}`;
}

function mostrarPrevia() {
  const { padrao, complexa } = trabalho.atual;
  const medidas = medir(padrao);
  desenharBordado($('#previa'), padrao, { bastidor: trabalho.opcoes.bastidor, larguraPx: 900 });
  $('#complexa').hidden = !complexa;
  preencherDados($('#dados-previa'), [
    ['Tamanho', textoTamanho(medidas)],
    ['Bastidor', BASTIDORES[escolherBastidor(medidas)]],
    ['Cores', numero(padrao.cores.length)],
    ['Tempo na máquina', tempoAproximado(medidas)],
  ]);
}

function mostrarAjustes() {
  $('#lista-ajustes').replaceChildren(...AJUSTES.map((ajuste) => criarBotao({
    texto: ajuste.titulo,
    detalhe: ajuste.valor(trabalho.opcoes, trabalho.atual),
    icone: ajuste.icone,
    aoTocar() {
      ajusteAberto = ajuste;
      irPara('ajuste');
    },
  })));
}

function mostrarAjuste() {
  const { opcoes, atual } = trabalho;
  $('#ajuste-titulo').textContent = ajusteAberto.titulo;
  $('#ajuste-valor').textContent = ajusteAberto.valor(opcoes, atual);
  desenharBordado($('#previa-ajuste'), atual.padrao, { bastidor: opcoes.bastidor, larguraPx: 700 });

  const lista = $('#ajuste-opcoes');
  const tocado = [...lista.children].indexOf(document.activeElement);
  lista.replaceChildren(...ajusteAberto.opcoes(opcoes, atual).map((opcao) => {
    const botao = criarBotao({
      texto: opcao.texto,
      icone: opcao.icone ?? (opcao.marcada ? 'marcado' : 'vazio'),
      aoTocar: () => mudar(opcao.mudancas),
    });
    if ('marcada' in opcao) botao.ariaPressed = String(opcao.marcada);
    botao.disabled = Boolean(opcao.parada);
    return botao;
  }));
  if (tocado >= 0) lista.children[tocado]?.focus();
}

async function fazerBordado() {
  const { atual, opcoes } = trabalho;
  const nome = $('#nome').value.trim() || 'Bordado';
  const nomeArquivo = sanitizarNome(`${nome}.PES`, 'PES');
  const padrao = { ...atual.padrao, nome };
  const bytes = escreverPES(padrao);
  const conferencia = conferirArquivo(bytes, nomeArquivo);
  aberto = { bytes, conferencia, id: null };

  let guardou = false;
  if (conferencia.status !== 'erro') {
    const { larguraMm, alturaMm, totalPontos, trocasDeCor } = conferencia.medidas;
    // Fazer de novo sem mudar nada não cria outra cópia na lista.
    trabalho.id = trabalho.feito === atual ? trabalho.id : crypto.randomUUID();
    trabalho.feito = atual;
    const { id } = trabalho;
    try {
      await guardarBordado({
        id, nome, nomeArquivo, origem: 'imagem', criadoEm: new Date(),
        larguraMm, alturaMm, bastidor: conferencia.bastidor, totalPontos, trocasDeCor,
        cores: padrao.cores, arquivoPes: bytes, miniatura: await criarMiniatura(padrao), ajustes: opcoes,
      });
      aberto.id = id;
      guardou = true;
    } catch (erro) {
      console.warn('Sem histórico:', erro);
    }
  }
  abrirResultado();
  $('#nao-guardou').hidden = guardou || conferencia.status === 'erro';
}

// ---------- conferir um arquivo ----------

async function receberArquivo(arquivo) {
  try {
    const bytes = arquivo.size > TAMANHO_MAXIMO_BYTES
      ? new Uint8Array() // grande demais para ser bordado
      : new Uint8Array(await arquivo.arrayBuffer());
    aberto = { bytes, conferencia: conferirArquivo(bytes, arquivo.name), id: null };
  } catch (erro) {
    console.error(erro);
    avisar('Não consegui abrir esse arquivo. Tente escolher de novo.');
    return;
  }
  abrirResultado();
}

// ---------- resultado ----------

function abrirResultado() {
  const { conferencia, id } = aberto;
  const { status, problemas, medidas, bastidor, padrao, formato, nomeArquivo } = conferencia;
  const { titulo, icone } = RESULTADOS[status];
  const bom = status !== 'erro';

  $('#resultado').className = `resultado ${status}`;
  $('#resultado-icone').setAttribute('href', icone);
  $('#resultado-titulo').textContent = titulo;
  $('#problemas').replaceChildren(...problemas.map((p) => criar('li', {}, p.mensagemSimples)));

  const dados = bom ? [['Nome do arquivo', nomeArquivo]] : [];
  if (medidas) {
    dados.push(
      ['Tamanho', textoTamanho(medidas)],
      ['Bastidor', BASTIDORES[bastidor]],
      ['Cores', numero(padrao.cores.length) + (formato === 'DST' ? ' (você escolhe as linhas na máquina)' : '')],
      ['Pontos', numero(medidas.totalPontos)],
    );
  }
  preencherDados($('#dados'), dados);
  $('#previa-resultado').parentElement.hidden = !padrao;
  if (padrao) desenharBordado($('#previa-resultado'), padrao, { larguraPx: 900 });
  for (const e of $$('.nome-do-arquivo')) e.textContent = nomeArquivo;

  for (const s of ['#salvar', '#mandar', '#tela-resultado [data-ir="pendrive"]']) $(s).hidden = !bom;
  $('#outro').hidden = bom;
  $('#salvar-dst').hidden = !bom || formato !== 'PES';
  $('#apagar').hidden = !id;
  for (const s of ['#salvo', '#passos-whatsapp', '#nao-guardou']) $(s).hidden = true;
  irPara('resultado');
}

function baixar(bytes, nome) {
  const link = criar('a', {
    href: URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' })),
    download: nome,
  });
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

function mostrarAviso(seletor) {
  for (const s of ['#salvo', '#passos-whatsapp']) $(s).hidden = s !== seletor;
  $(seletor).scrollIntoView({ block: 'start' });
}

function salvar() {
  baixar(arquivoPronto(aberto.bytes, aberto.conferencia), aberto.conferencia.nomeArquivo);
  mostrarAviso('#salvo');
}

function salvarDST() {
  const { padrao, nomeArquivo } = aberto.conferencia;
  baixar(escreverDST(prepararParaGravar(padrao)), sanitizarNome(nomeArquivo, 'DST'));
  mostrarAviso('#salvo');
}

/** Muitos celulares não deixam compartilhar .PES direto: aí salva e ensina o caminho. */
async function mandar() {
  const { nomeArquivo } = aberto.conferencia;
  const bytes = arquivoPronto(aberto.bytes, aberto.conferencia);
  const files = [new File([bytes], nomeArquivo, { type: 'application/octet-stream' })];
  if (navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files });
      return;
    } catch (erro) {
      if (erro.name === 'AbortError') return; // a pessoa desistiu
      console.warn(erro);
    }
  }
  baixar(bytes, nomeArquivo);
  mostrarAviso('#passos-whatsapp');
}

// ---------- meus bordados ----------

let enderecos = []; // miniaturas na tela

async function mostrarBordados() {
  let bordados = [];
  try {
    bordados = await listarBordados();
  } catch (erro) {
    console.warn(erro);
    avisar('Não consegui abrir os bordados guardados neste celular.');
  }
  enderecos.forEach((e) => URL.revokeObjectURL(e));
  enderecos = bordados.map((b) => URL.createObjectURL(b.miniatura));
  $('#sem-bordados').hidden = bordados.length > 0;
  $('#lista-bordados').replaceChildren(...bordados.map((b, i) => criarBotao({
    texto: b.nome,
    detalhe: `${textoTamanho(b)}, ${b.criadoEm.toLocaleDateString('pt-BR')}`,
    icone: criar('img', { src: enderecos[i], alt: '' }),
    aoTocar() {
      aberto = { bytes: b.arquivoPes, conferencia: conferirArquivo(b.arquivoPes, b.nomeArquivo), id: b.id };
      abrirResultado();
    },
  })));
}

async function apagar() {
  $('#confirmar').close();
  try {
    await apagarBordado(aberto.id);
  } catch (erro) {
    console.warn(erro);
    avisar('Não consegui apagar. Tente de novo.');
    return;
  }
  aberto = null;
  history.back();
}

// ---------- ligações ----------

for (const b of $$('[data-voltar]')) b.addEventListener('click', () => history.back());
for (const b of $$('[data-ir]')) b.addEventListener('click', () => irPara(b.dataset.ir));
for (const b of $$('[data-escolher]')) b.addEventListener('click', () => $(`#${b.dataset.escolher}`).click());
for (const [id, receber] of [['#imagem', receberImagem], ['#arquivo', receberArquivo]]) {
  $(id).addEventListener('change', ({ target }) => {
    const [arquivo] = target.files;
    if (arquivo) receber(arquivo).finally(() => { target.value = ''; });
  });
}
const aoTocar = {
  '#fazer': fazerBordado,
  '#ajuste-pronto': () => history.go(-2), // pula a lista e volta para a prévia
  '#salvar': salvar,
  '#salvar-dst': salvarDST,
  '#mandar': mandar,
  '#apagar': () => $('#confirmar').showModal(),
  '#nao-apagar': () => $('#confirmar').close(),
  '#sim-apagar': apagar,
  '#entendi': () => $('#mensagem').close(),
};
for (const [id, acao] of Object.entries(aoTocar)) $(id).addEventListener('click', acao);

window.addEventListener('popstate', (evento) => mostrar(evento.state?.tela ?? 'inicio'));
history.replaceState({ tela: 'inicio' }, '');

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch((erro) => console.warn('Sem uso offline:', erro));
}
