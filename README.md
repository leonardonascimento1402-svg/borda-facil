# Borda Fácil

PWA em HTML, CSS e JS puro que transforma imagens (PNG, JPG, WEBP, print) em bordado .PES e confere arquivos .PES e .DST antes de irem para a máquina (Brother BE-915L). Tudo roda no aparelho, sem servidor.

## Usar

```
npm start   # abre em http://localhost:8765
npm test    # testes automáticos (Node 22 ou mais novo, sem instalar nada)
```

Abrir o `index.html` com dois cliques não funciona: o navegador exige um endereço `http`. Para instalar no celular, é preciso publicar num endereço `https`. No GitHub: Settings, Pages, Deploy from a branch, `main`, `/ (root)`.

## Organização

- `src/nome-arquivo.js`: nome seguro para o arquivo
- `src/validador.js`: regras E01-E04, A01-A06 e I01
- `src/formatos/`: leitor e gravador de .PES e .DST, portados do [pyembroidery](https://github.com/EmbroidePy/pyembroidery) (licença MIT, em `LICENCAS-DE-TERCEIROS.txt`)
- `src/conversor/`: imagem para bordado. Ordem: `cores-da-imagem.js` (fundo e cores), `regioes.js` (limpeza), `tracados.js` (preenchimento, contorno e caminhos), `costura.js` (pontos, saltos e cortes). `converter.js` junta tudo e `trabalhador.js` roda em segundo plano.
- `src/historico.js`: "Meus bordados", guardado no aparelho (IndexedDB)
- `src/app.js`, `src/ajustes.js`, `src/previa.js`, `index.html`, `css/`: telas
- `sw.js`, `manifest.webmanifest`: instalação e uso sem internet. Todo arquivo novo do app entra na lista do `sw.js`.
- `tests/referencia/`: arquivos gerados pelo pyembroidery para comparação

## Decisões além da especificação

- Arquivo que abre mas não tem nenhum ponto recebe E03.
- .DST sem a marca de fim recebe E02.
- O arquivo original é entregue sem alteração, só com o nome trocado. Ele só é regravado no caso A06.
