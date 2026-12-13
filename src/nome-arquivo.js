// Nome de arquivo que a máquina consegue ler: sem espaço, acento ou símbolo.

export const TAMANHO_MAXIMO = 32; // sem contar o final .PES

const EXTENSOES_CONHECIDAS = /\.(pes|dst|pec|zip|pdf|png|jpe?g|webp|gif|bmp|heic|heif|avif)$/i;

/** Extensão em maiúsculas e sem ponto, ou '' se não houver. */
export function extensao(nome) {
  return (nome.match(/\.([^.\s]+)\s*$/)?.[1] ?? '').toUpperCase();
}

function semExtensao(nome) {
  let base = nome.trim();
  // Repete por causa de nomes como "natal.pes.PES".
  while (EXTENSOES_CONHECIDAS.test(base)) base = base.replace(EXTENSOES_CONHECIDAS, '').trim();
  return base;
}

/**
 * "h2297 natal sino nazaré.PES" vira "H2297_NATAL_SINO_NAZARE.PES".
 * `formato` ('PES' ou 'DST') força o final; sem ele, mantém .DST e usa .PES no resto.
 */
export function sanitizarNome(nome, formato) {
  const base = semExtensao(nome)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_/, '')
    .slice(0, TAMANHO_MAXIMO)
    .replace(/_$/, '');
  const final = formato ?? (extensao(nome) === 'DST' ? 'DST' : 'PES');
  return `${base || 'BORDADO'}.${final}`;
}

/** Diz se o nome tem espaço, acento, símbolo ou é comprido demais. */
export function nomePrecisaTrocar(nome) {
  const base = nome.replace(/\.[^.\s]+$/, '');
  return !/^[A-Za-z0-9_]+$/.test(base) || base.length > TAMANHO_MAXIMO;
}
