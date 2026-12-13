// Converte em segundo plano, para a tela não travar em celular simples.
import { ImagemSemDesenho, converterImagem } from './converter.js';

self.addEventListener('message', ({ data: { imagem, opcoes } }) => {
  try {
    self.postMessage({ resultado: converterImagem(imagem, opcoes) });
  } catch (erro) {
    if (!(erro instanceof ImagemSemDesenho)) console.error(erro);
    self.postMessage({ erro: erro instanceof ImagemSemDesenho ? 'sem-desenho' : 'falha' });
  }
});
