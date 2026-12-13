// "Meus bordados": guardados só neste aparelho (IndexedDB).

const BANCO = 'borda-facil';
const LOJA = 'bordados';

const esperar = (pedido) => new Promise((pronto, falhou) => {
  pedido.onsuccess = () => pronto(pedido.result);
  pedido.onerror = () => falhou(pedido.error);
});

let banco = null;

async function abrir() {
  banco ??= new Promise((pronto, falhou) => {
    const pedido = indexedDB.open(BANCO, 1);
    pedido.onupgradeneeded = () => pedido.result.createObjectStore(LOJA, { keyPath: 'id' });
    pedido.onsuccess = () => pronto(pedido.result);
    pedido.onerror = () => falhou(pedido.error);
  });
  try {
    return await banco;
  } catch (erro) {
    banco = null; // deixa tentar de novo
    throw erro;
  }
}

async function comLoja(modo, acao) {
  const transacao = (await abrir()).transaction(LOJA, modo);
  const terminou = new Promise((pronto, falhou) => {
    transacao.oncomplete = pronto;
    transacao.onabort = () => falhou(transacao.error);
  });
  const [resultado] = await Promise.all([esperar(acao(transacao.objectStore(LOJA))), terminou]);
  return resultado;
}

export const guardarBordado = (bordado) => comLoja('readwrite', (loja) => loja.put(bordado));
export const apagarBordado = (id) => comLoja('readwrite', (loja) => loja.delete(id));

/** Do mais novo para o mais antigo. */
export async function listarBordados() {
  const todos = await comLoja('readonly', (loja) => loja.getAll());
  return todos.sort((a, b) => b.criadoEm - a.criadoEm);
}
