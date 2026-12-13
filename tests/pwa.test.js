import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';

const raiz = new URL('../', import.meta.url);
const ler = (caminho) => readFileSync(new URL(caminho, raiz), 'utf8');

test('o uso sem internet guarda todos os arquivos do app', () => {
  const lista = [...ler('sw.js').match(/const ARQUIVOS = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  for (const arquivo of lista) assert.ok(existsSync(new URL(arquivo, raiz)), `não existe: ${arquivo}`);
  const modulos = readdirSync(new URL('src/', raiz), { recursive: true }).filter((f) => f.endsWith('.js'));
  for (const modulo of modulos) assert.ok(lista.includes(`src/${modulo}`), `falta no sw.js: ${modulo}`);
});

test('o app não busca nada fora do aparelho', () => {
  for (const arquivo of ['index.html', 'css/estilo.css', 'src/app.js', 'sw.js']) {
    assert.doesNotMatch(ler(arquivo), /https?:\/\//, arquivo);
  }
});

test('todos os caminhos são relativos, para funcionar numa subpasta (GitHub Pages)', () => {
  const manifesto = JSON.parse(ler('manifest.webmanifest'));
  const caminhos = [
    ...[...ler('index.html').matchAll(/(?:href|src)="([^"]+)"/g)].map((m) => m[1]),
    ...[...ler('sw.js').match(/const ARQUIVOS = \[([^\]]*)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]),
    ...[...ler('src/app.js').matchAll(/register\('([^']+)'/g)].map((m) => m[1]),
    manifesto.start_url, manifesto.scope, ...manifesto.icons.map((i) => i.src),
  ];
  assert.ok(caminhos.length > 30);
  for (const caminho of caminhos) assert.doesNotMatch(caminho, /^(\/|[a-z]+:)/i, caminho);
});
