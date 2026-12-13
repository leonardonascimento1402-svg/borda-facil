// Junta os caminhos em uma sequência de pontos, com arremates, saltos e cortes.
// Medidas em décimos de milímetro, como no padrão.
import { CORTE, FIM, PONTO, SALTO, TROCA_COR } from '../formatos/padrao.js';

const MAIOR_PONTO = 35;
const ARREMATE = 7;
const SEM_CORTE = 15; // até essa distância vale mais seguir do que cortar a linha

export class Costura {
  pontos = [];
  #mudouDeCor = true;

  get posicao() { return this.pontos.at(-1) ?? [0, 0]; }

  /** `rota(p, q)` devolve os pontos para ir costurando até q, ou null se for preciso cortar. */
  adicionar(caminho, rota) {
    const inicio = caminho[0];
    const [x, y] = this.posicao;
    const distancia = Math.hypot(inicio[0] - x, inicio[1] - y);
    if (this.#mudouDeCor) {
      this.#saltar(caminho);
    } else {
      const passagem = distancia <= SEM_CORTE ? [inicio] : rota(this.posicao, inicio);
      if (passagem) {
        for (const p of passagem) this.#costurarAte(p);
      } else {
        this.#arrematarFim();
        this.pontos.push([x, y, CORTE]);
        this.#saltar(caminho);
      }
    }
    this.#mudouDeCor = false;
    caminho.forEach((p, i) => {
      const atual = this.posicao;
      const perto = Math.hypot(p[0] - atual[0], p[1] - atual[1]) < 3;
      if (i && !(perto && i < caminho.length - 1)) this.#costurarAte(p);
    });
  }

  trocarCor() {
    this.#arrematarFim();
    const [x, y] = this.posicao;
    this.pontos.push([x, y, TROCA_COR]);
    this.#mudouDeCor = true;
  }

  terminar() {
    this.#arrematarFim();
    const [x, y] = this.posicao;
    this.pontos.push([x, y, FIM]);
    return this.pontos;
  }

  #costurarAte([px, py]) {
    const [x, y] = this.posicao;
    const partes = Math.ceil(Math.hypot(px - x, py - y) / MAIOR_PONTO);
    for (let k = 1; k <= partes; k++) {
      this.pontos.push([Math.round(x + ((px - x) * k) / partes), Math.round(y + ((py - y) * k) / partes), PONTO]);
    }
  }

  #saltar(caminho) {
    const p = caminho[0];
    this.pontos.push([p[0], p[1], SALTO], [p[0], p[1], PONTO]);
    this.#arrematar(p, caminho[1]);
  }

  #arrematarFim() {
    const ultimo = this.pontos.at(-1);
    const anterior = this.pontos.at(-2);
    if (ultimo?.[2] === PONTO && anterior?.[2] === PONTO) this.#arrematar(ultimo, anterior);
  }

  /** Vai um pouquinho na direção de q e volta, para a linha não soltar. */
  #arrematar(p, q) {
    if (!q) return;
    const distancia = Math.hypot(q[0] - p[0], q[1] - p[1]);
    if (distancia < 1) return;
    const parte = Math.min(1, ARREMATE / distancia);
    const meio = [Math.round(p[0] + (q[0] - p[0]) * parte), Math.round(p[1] + (q[1] - p[1]) * parte), PONTO];
    this.pontos.push(meio, [p[0], p[1], PONTO]);
  }
}
