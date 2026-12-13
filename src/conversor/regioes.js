// Operações em um mapa de rótulos: cada célula guarda o número da cor, ou FUNDO.

export const FUNDO = -1;

/**
 * Separa o mapa em regiões de mesmo rótulo.
 * Devolve `regioes` e `dono`, que diz a qual região cada célula pertence.
 */
export function separarRegioes(mapa, largura, altura) {
  const total = largura * altura;
  const dono = new Int32Array(total).fill(-1);
  const fila = new Int32Array(total); // as células de cada região ficam juntas aqui
  const regioes = [];
  let fim = 0;

  for (let semente = 0; semente < total; semente++) {
    if (dono[semente] !== -1) continue;
    const rotulo = mapa[semente];
    const id = regioes.length;
    const inicio = fim;
    let [x1, y1, x2, y2] = [largura, altura, 0, 0];
    const visitar = (i) => {
      if (dono[i] === -1 && mapa[i] === rotulo) {
        dono[i] = id;
        fila[fim++] = i;
      }
    };
    visitar(semente);
    for (let k = inicio; k < fim; k++) {
      const i = fila[k];
      const x = i % largura;
      const y = (i - x) / largura;
      if (x < x1) x1 = x;
      if (x > x2) x2 = x;
      if (y < y1) y1 = y;
      if (y > y2) y2 = y;
      if (x > 0) visitar(i - 1);
      if (x < largura - 1) visitar(i + 1);
      if (y > 0) visitar(i - largura);
      if (y < altura - 1) visitar(i + largura);
    }
    regioes.push({ id, rotulo, celulas: fila.subarray(inicio, fim), x1, y1, x2, y2 });
  }
  return { regioes, dono };
}

/** Pinta as manchas pequenas com a cor que mais encosta nelas. Muda o próprio mapa. */
export function absorverManchas(mapa, largura, altura, areaMinima) {
  for (let passada = 0; passada < 2; passada++) {
    const { regioes } = separarRegioes(mapa, largura, altura);
    let mudou = false;
    for (const { rotulo, celulas } of regioes) {
      if (celulas.length >= areaMinima) continue;
      const vizinhos = new Map();
      const contar = (i) => {
        if (mapa[i] !== rotulo) vizinhos.set(mapa[i], (vizinhos.get(mapa[i]) ?? 0) + 1);
      };
      for (const i of celulas) {
        const x = i % largura;
        if (x > 0) contar(i - 1);
        if (x < largura - 1) contar(i + 1);
        if (i >= largura) contar(i - largura);
        if (i + largura < mapa.length) contar(i + largura);
      }
      if (!vizinhos.size) continue;
      const [novo] = [...vizinhos].reduce((a, b) => (b[1] > a[1] ? b : a));
      for (const i of celulas) mapa[i] = novo;
      mudou = true;
    }
    if (!mudou) return;
  }
}

/** Alisa as bordas serrilhadas: cada célula segue a maioria das vizinhas (3 x 3). */
export function alisar(mapa, largura, altura) {
  const saida = mapa.slice();
  for (let y = 1; y < altura - 1; y++) {
    for (let x = 1; x < largura - 1; x++) {
      const i = y * largura + x;
      const atual = mapa[i];
      let iguais = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) if (mapa[i + dy * largura + dx] === atual) iguais++;
      }
      if (iguais >= 5) continue;
      const votos = new Map();
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const r = mapa[i + dy * largura + dx];
          votos.set(r, (votos.get(r) ?? 0) + 1);
        }
      }
      for (const [r, n] of votos) if (n >= 5) saida[i] = r;
    }
  }
  return saida;
}
