// Cartela de 64 linhas Brother usada dentro dos arquivos .PES.
// O código Brother de cada linha é a posição na lista + 1.
const CARTELA = [
  [14, 31, 124, 'Prussian Blue'],
  [10, 85, 163, 'Blue'],
  [0, 135, 119, 'Teal Green'],
  [75, 107, 175, 'Cornflower Blue'],
  [237, 23, 31, 'Red'],
  [209, 92, 0, 'Reddish Brown'],
  [145, 54, 151, 'Magenta'],
  [228, 154, 203, 'Light Lilac'],
  [145, 95, 172, 'Lilac'],
  [158, 214, 125, 'Mint Green'],
  [232, 169, 0, 'Deep Gold'],
  [254, 186, 53, 'Orange'],
  [255, 255, 0, 'Yellow'],
  [112, 188, 31, 'Lime Green'],
  [186, 152, 0, 'Brass'],
  [168, 168, 168, 'Silver'],
  [125, 111, 0, 'Russet Brown'],
  [255, 255, 179, 'Cream Brown'],
  [79, 85, 86, 'Pewter'],
  [0, 0, 0, 'Black'],
  [11, 61, 145, 'Ultramarine'],
  [119, 1, 118, 'Royal Purple'],
  [41, 49, 51, 'Dark Gray'],
  [42, 19, 1, 'Dark Brown'],
  [246, 74, 138, 'Deep Rose'],
  [178, 118, 36, 'Light Brown'],
  [252, 187, 197, 'Salmon Pink'],
  [254, 55, 15, 'Vermilion'],
  [240, 240, 240, 'White'],
  [106, 28, 138, 'Violet'],
  [168, 221, 196, 'Seacrest'],
  [37, 132, 187, 'Sky Blue'],
  [254, 179, 67, 'Pumpkin'],
  [255, 243, 107, 'Cream Yellow'],
  [208, 166, 96, 'Khaki'],
  [209, 84, 0, 'Clay Brown'],
  [102, 186, 73, 'Leaf Green'],
  [19, 74, 70, 'Peacock Blue'],
  [135, 135, 135, 'Gray'],
  [216, 204, 198, 'Warm Gray'],
  [67, 86, 7, 'Dark Olive'],
  [253, 217, 222, 'Flesh Pink'],
  [249, 147, 188, 'Pink'],
  [0, 56, 34, 'Deep Green'],
  [178, 175, 212, 'Lavender'],
  [104, 106, 176, 'Wisteria Violet'],
  [239, 227, 185, 'Beige'],
  [247, 56, 102, 'Carmine'],
  [181, 75, 100, 'Amber Red'],
  [19, 43, 26, 'Olive Green'],
  [199, 1, 86, 'Dark Fuchsia'],
  [254, 158, 50, 'Tangerine'],
  [168, 222, 235, 'Light Blue'],
  [0, 103, 62, 'Emerald Green'],
  [78, 41, 144, 'Purple'],
  [47, 126, 32, 'Moss Green'],
  [255, 204, 204, 'Flesh Pink'],
  [255, 217, 17, 'Harvest Gold'],
  [9, 91, 166, 'Electric Blue'],
  [240, 249, 112, 'Lemon Yellow'],
  [227, 243, 91, 'Fresh Green'],
  [255, 153, 0, 'Orange'],
  [255, 240, 141, 'Cream Yellow'],
  [255, 200, 200, 'Applique'],
];

export const CODIGO_PRETO = 20;

/** Devolve a linha de um código Brother (1 a 64). Código desconhecido vira preto. */
export function linhaBrother(codigo) {
  const valido = codigo >= 1 && codigo <= CARTELA.length ? codigo : CODIGO_PRETO;
  const [r, g, b, nomeLinha] = CARTELA[valido - 1];
  const hex = '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('');
  return { hex, nomeLinha, codigoBrother: valido };
}

const CODIGO_APLIQUE = 64; // não é uma linha de verdade

/** Converte RGB para Lab, onde a distância parece com a diferença que o olho vê. */
function paraLab([r, g, b]) {
  const linear = (v) => (v > 10.31475 ? ((v / 255 + 0.055) / 1.055) ** 2.4 : v / 255 / 12.92);
  const [R, G, B] = [linear(r), linear(g), linear(b)];
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047);
  const y = f(R * 0.2126 + G * 0.7152 + B * 0.0722);
  const z = f((R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

/** Linha Brother mais parecida com uma cor [r, g, b]. */
export function linhaMaisParecida(cor) {
  const [l, a, b] = paraLab(cor);
  let melhor = CODIGO_PRETO;
  let menor = Infinity;
  CARTELA.forEach((linha, i) => {
    if (i + 1 === CODIGO_APLIQUE) return;
    const [l2, a2, b2] = paraLab(linha);
    const distancia = (l - l2) ** 2 + (a - a2) ** 2 + (b - b2) ** 2;
    if (distancia < menor) [menor, melhor] = [distancia, i + 1];
  });
  return linhaBrother(melhor);
}
