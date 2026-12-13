// Abre a imagem escolhida e diminui para o celular dar conta.

const LADO_MAXIMO = 900;
const TAMANHO_MAXIMO_BYTES = 40 * 1024 * 1024;

/** Devolve ImageData, ou lança erro se o arquivo não for uma imagem. */
export async function abrirImagem(arquivo) {
  if (arquivo.size > TAMANHO_MAXIMO_BYTES) throw new Error('Imagem grande demais');
  const bitmap = await createImageBitmap(arquivo); // já respeita foto virada de lado
  try {
    const escala = Math.min(1, LADO_MAXIMO / Math.max(bitmap.width, bitmap.height));
    const tela = document.createElement('canvas');
    tela.width = Math.max(1, Math.round(bitmap.width * escala));
    tela.height = Math.max(1, Math.round(bitmap.height * escala));
    const desenho = tela.getContext('2d', { willReadFrequently: true });
    desenho.imageSmoothingQuality = 'high';
    desenho.drawImage(bitmap, 0, 0, tela.width, tela.height);
    return desenho.getImageData(0, 0, tela.width, tela.height);
  } finally {
    bitmap.close();
  }
}
