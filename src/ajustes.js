// O que dá para mudar no bordado, uma coisa por vez.
// Cada opção diz o texto, o ícone e as `mudancas` nas opções do conversor.
import { NIVEIS_DE_FUNDO, TAMANHO_MINIMO_MM } from './conversor/converter.js';

const PASSO_MM = 10;
export const emCm = (mm) => `${(mm / 10).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} cm`;

const simOuNao = (opcoes, campo) => [
  { texto: 'Sim', marcada: opcoes[campo], mudancas: { [campo]: true } },
  { texto: 'Não', marcada: !opcoes[campo], mudancas: { [campo]: false } },
];

/** `atual` é o último bordado convertido e `opcoes` é o que está escolhido. */
export const AJUSTES = [
  {
    id: 'tamanho',
    titulo: 'Tamanho',
    icone: 'tamanho',
    valor: (_, atual) => `${emCm(atual.tamanhoMm)} no lado maior`,
    opcoes(_, { tamanhoMm, tamanhoMaximoMm }) {
      const menor = Math.max(TAMANHO_MINIMO_MM, tamanhoMm - PASSO_MM);
      const maior = tamanhoMm + PASSO_MM >= tamanhoMaximoMm ? null : tamanhoMm + PASSO_MM;
      return [
        { texto: 'Menor', icone: 'menos', parada: tamanhoMm <= TAMANHO_MINIMO_MM, mudancas: { tamanhoMm: menor } },
        { texto: 'Maior', icone: 'mais', parada: tamanhoMm >= tamanhoMaximoMm, mudancas: { tamanhoMm: maior } },
      ];
    },
  },
  {
    id: 'cores',
    titulo: 'Cores',
    icone: 'cores',
    valor(opcoes, atual) {
      const usadas = atual.padrao.cores.length;
      const texto = usadas === 1 ? '1 cor' : `${usadas} cores`;
      return opcoes.cores && opcoes.cores !== usadas ? `Até ${opcoes.cores}. O desenho usa ${usadas}` : texto;
    },
    opcoes(opcoes, atual) {
      const agora = opcoes.cores ?? Math.max(2, atual.padrao.cores.length);
      return [
        { texto: 'Menos cores', icone: 'menos', parada: agora <= 2, mudancas: { cores: agora - 1 } },
        { texto: 'Mais cores', icone: 'mais', parada: agora >= 8, mudancas: { cores: agora + 1 } },
      ];
    },
  },
  {
    id: 'bastidor',
    titulo: 'Bastidor',
    icone: 'bastidor',
    valor: (opcoes) => (opcoes.bastidor === '13x18' ? 'Grande (13 x 18 cm)' : 'Pequeno (10 x 10 cm)'),
    opcoes: ({ bastidor }) => [
      { texto: 'Pequeno (10 x 10 cm)', marcada: bastidor === '10x10', mudancas: { bastidor: '10x10', tamanhoMm: null } },
      { texto: 'Grande (13 x 18 cm)', marcada: bastidor === '13x18', mudancas: { bastidor: '13x18', tamanhoMm: null } },
    ],
  },
  {
    id: 'fundo',
    titulo: 'Tirar o fundo',
    icone: 'fundo',
    valor: ({ tirarFundo }) => (tirarFundo ? 'Sim' : 'Não'),
    opcoes(opcoes) {
      const { nivelDeFundo: nivel, tirarFundo } = opcoes;
      if (!tirarFundo) return simOuNao(opcoes, 'tirarFundo');
      return [
        ...simOuNao(opcoes, 'tirarFundo'),
        { texto: 'Tirar mais', icone: 'mais', parada: nivel >= NIVEIS_DE_FUNDO.length - 1, mudancas: { nivelDeFundo: nivel + 1 } },
        { texto: 'Tirar menos', icone: 'menos', parada: nivel <= 0, mudancas: { nivelDeFundo: nivel - 1 } },
      ];
    },
  },
  {
    id: 'contorno',
    titulo: 'Contorno',
    icone: 'contorno',
    valor: ({ contorno }) => (contorno ? 'Sim' : 'Não'),
    opcoes: (opcoes) => simOuNao(opcoes, 'contorno'),
  },
];
