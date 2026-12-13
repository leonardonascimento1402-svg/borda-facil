// Transforma uma região em caminhos de agulha. Medidas em células da grade.

/**
 * Preenche com linhas paralelas, indo e voltando. Devolve uma lista de caminhos.
 * `dentro(x, y)` diz se um ponto está na região.
 */
export function preencher(regiao, dentro, { angulo, espaco, ponto, sobra = 0 }) {
  const [cos, sen] = [Math.cos(angulo), Math.sin(angulo)];
  const paraGrade = (u, v) => [u * cos - v * sen, u * sen + v * cos];
  const cantos = [
    [regiao.x1, regiao.y1], [regiao.x2 + 1, regiao.y1],
    [regiao.x1, regiao.y2 + 1], [regiao.x2 + 1, regiao.y2 + 1],
  ];
  const us = cantos.map(([x, y]) => x * cos + y * sen);
  const vs = cantos.map(([x, y]) => -x * sen + y * cos);
  const [uMin, uMax] = [Math.floor(Math.min(...us)) - 0.5, Math.max(...us) + 1];

  // 1. Corta a região em faixas.
  const linhas = [];
  for (let n = Math.ceil(Math.min(...vs) / espaco); n * espaco <= Math.max(...vs); n++) {
    const v = n * espaco;
    const faixas = [];
    let inicio = null;
    for (let u = uMin; u <= uMax; u++) {
      const esta = dentro(...paraGrade(u, v));
      if (esta && inicio === null) inicio = u;
      if (!esta && inicio !== null) {
        const faixa = { n, v, a: inicio - sobra, b: u - 1 + sobra, usada: false };
        if (u - inicio >= 2 && faixa.b > faixa.a) faixas.push(faixa);
        inicio = null;
      }
    }
    linhas.push(faixas);
  }

  // 2. Costura uma faixa atrás da outra enquanto uma encostar na seguinte.
  const caminhos = [];
  for (let l = 0; l < linhas.length; l++) {
    for (const primeira of linhas[l]) {
      if (primeira.usada) continue;
      const caminho = [];
      let faixa = primeira;
      let ida = true;
      for (let k = l; faixa; k++) {
        faixa.usada = true;
        caminho.push(...pontosDaFaixa(faixa, ida, ponto).map((u) => paraGrade(u, faixa.v)));
        ida = !ida;
        const anterior = faixa;
        faixa = linhas[k + 1]?.find((f) => !f.usada && f.a < anterior.b && f.b > anterior.a
          && ligacaoBoa(caminho.at(-1), paraGrade(ida ? f.a : f.b, f.v), dentro));
      }
      caminhos.push(caminho);
    }
  }
  return caminhos;
}

const ligacaoBoa = (p, q, dentro) => Math.hypot(q[0] - p[0], q[1] - p[1]) <= 6 || retaDentro(p, q, dentro);

/** A linha reta entre dois pontos fica toda dentro da região? */
export function retaDentro(p, q, dentro) {
  const passos = Math.ceil(Math.hypot(q[0] - p[0], q[1] - p[1]));
  for (let k = 1; k < passos; k++) {
    if (!dentro(p[0] + ((q[0] - p[0]) * k) / passos, p[1] + ((q[1] - p[1]) * k) / passos)) return false;
  }
  return true;
}

const CAMINHADA_MAXIMA = 200; // células (40 mm); mais longe que isso, é melhor cortar a linha

/**
 * Procura caminhos por dentro de uma região, para a agulha andar sem cortar a linha.
 * Devolve uma função rota(p, q) => pontos até q, ou null se não der.
 */
export function criarRotas(dono, largura, altura) {
  const visita = new Int32Array(dono.length); // em qual busca a célula foi vista
  const veioDe = new Int32Array(dono.length);
  let busca = 0;

  return (p, q, id) => {
    const dentro = (x, y) => x >= 0 && y >= 0 && x < largura && y < altura
      && dono[Math.floor(y) * largura + Math.floor(x)] === id;
    const celulaPerto = ([px, py]) => {
      // A ponta da linha passa um pouquinho da borda, então olha em volta.
      let melhor = -1;
      let menor = Infinity;
      for (let y = Math.floor(py) - 3; y <= py + 3; y++) {
        for (let x = Math.floor(px) - 3; x <= px + 3; x++) {
          const d = Math.hypot(x + 0.5 - px, y + 0.5 - py);
          if (d < menor && dentro(x, y)) [menor, melhor] = [d, y * largura + x];
        }
      }
      return melhor;
    };
    const centro = (i) => [(i % largura) + 0.5, Math.floor(i / largura) + 0.5];

    const [origem, destino] = [celulaPerto(p), celulaPerto(q)];
    if (origem < 0 || destino < 0) return null;
    if (retaDentro(centro(origem), centro(destino), dentro)) return [q];

    busca++;
    visita[origem] = busca;
    let onda = [origem];
    for (let passo = 0; passo < CAMINHADA_MAXIMA && visita[destino] !== busca; passo++) {
      const proxima = [];
      for (const i of onda) {
        const x = i % largura;
        for (const j of [x > 0 ? i - 1 : i, x < largura - 1 ? i + 1 : i, i - largura, i + largura]) {
          if (dono[j] !== id || visita[j] === busca) continue;
          visita[j] = busca;
          veioDe[j] = i;
          proxima.push(j);
        }
      }
      if (!proxima.length) return null;
      onda = proxima;
    }
    if (visita[destino] !== busca) return null;

    const celulas = [destino];
    while (celulas.at(-1) !== origem) celulas.push(veioDe[celulas.at(-1)]);
    const trilha = celulas.reverse().map(centro);
    // Estica a trilha: só dobra onde a reta sairia do desenho.
    const rota = [];
    let ancora = trilha[0];
    for (let k = 2; k < trilha.length; k++) {
      if (!retaDentro(ancora, trilha[k], dentro)) {
        ancora = trilha[k - 1];
        rota.push(ancora);
      }
    }
    return [...rota, q];
  };
}

/** Furos desencontrados entre uma linha e outra, como tijolos, para não marcar o tecido. */
function pontosDaFaixa({ n, a, b }, ida, ponto) {
  const passo = ponto * 0.86; // sobra espaço para juntar o resto curto da ponta
  const folga = (ponto - passo) * 0.99;
  const desvio = (((n % 3) + 3) % 3) * (passo / 3);
  const us = [a];
  for (let u = Math.ceil((a - desvio) / passo) * passo + desvio; u < b - folga; u += passo) {
    if (u > a + folga) us.push(u);
  }
  us.push(b);
  return ida ? us : us.reverse();
}

/** Voltas fechadas em torno da região, por fora e em cada buraco. */
export function contornar(regiao, dono, largura, altura, { ponto }) {
  const coluna = largura + 1;
  const saidas = new Map(); // esquina -> próximas esquinas
  const ligar = (x1, y1, x2, y2) => {
    const de = y1 * coluna + x1;
    const para = y2 * coluna + x2;
    if (saidas.has(de)) saidas.get(de).push(para);
    else saidas.set(de, [para]);
  };
  for (const i of regiao.celulas) {
    const x = i % largura;
    const y = (i - x) / largura;
    if (y === 0 || dono[i - largura] !== regiao.id) ligar(x, y, x + 1, y);
    if (x === largura - 1 || dono[i + 1] !== regiao.id) ligar(x + 1, y, x + 1, y + 1);
    if (y === altura - 1 || dono[i + largura] !== regiao.id) ligar(x + 1, y + 1, x, y + 1);
    if (x === 0 || dono[i - 1] !== regiao.id) ligar(x, y + 1, x, y);
  }

  const voltas = [];
  for (const [inicio, proximas] of saidas) {
    while (proximas.length) {
      const volta = [];
      let atual = inicio;
      do {
        volta.push([atual % coluna, Math.floor(atual / coluna)]);
        atual = saidas.get(atual).pop();
      } while (atual !== inicio);
      if (volta.length >= 12) voltas.push(pontosDaVolta(volta, ponto));
    }
  }
  return voltas;
}

function pontosDaVolta(volta, ponto) {
  const n = volta.length;
  const suave = volta.map((_, i) => {
    let [x, y] = [0, 0];
    for (let d = -2; d <= 2; d++) {
      const p = volta[(i + d + n) % n];
      x += p[0] / 5;
      y += p[1] / 5;
    }
    return [x, y];
  });
  suave.push(suave[0]);
  const cantos = simplificar(suave, 0.4);

  const saida = [cantos[0]];
  for (const q of cantos.slice(1)) {
    const p = saida.at(-1);
    const d = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (d < 3 && q !== cantos.at(-1)) continue; // pontos muito juntos embolam a linha
    const partes = Math.ceil(d / ponto);
    for (let k = 1; k <= partes; k++) saida.push([p[0] + ((q[0] - p[0]) * k) / partes, p[1] + ((q[1] - p[1]) * k) / partes]);
  }
  return saida;
}

/** Tira os pontos que quase não mudam o desenho (Douglas-Peucker). */
function simplificar(pontos, tolerancia) {
  const manter = new Uint8Array(pontos.length);
  manter[0] = manter[pontos.length - 1] = 1;
  const pilha = [[0, pontos.length - 1]];
  while (pilha.length) {
    const [a, b] = pilha.pop();
    const [ax, ay] = pontos[a];
    const [dx, dy] = [pontos[b][0] - ax, pontos[b][1] - ay];
    const comprimento = Math.hypot(dx, dy);
    let maior = tolerancia;
    let indice = -1;
    for (let i = a + 1; i < b; i++) {
      const [px, py] = [pontos[i][0] - ax, pontos[i][1] - ay];
      const d = comprimento > 1e-9 ? Math.abs(px * dy - py * dx) / comprimento : Math.hypot(px, py);
      if (d > maior) [maior, indice] = [d, i];
    }
    if (indice === -1) continue;
    manter[indice] = 1;
    pilha.push([a, indice], [indice, b]);
  }
  return pontos.filter((_, i) => manter[i]);
}
