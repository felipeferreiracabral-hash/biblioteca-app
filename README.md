# Biblioteca pessoal

Aplicativo web para consultar, filtrar e cadastrar os livros de uma biblioteca pessoal, feito para o celular.

O contexto e as fases do projeto estão em [CLAUDE.md](CLAUDE.md). O acervo fica em um repositório privado separado e nunca deve ser enviado para este.

## Desenvolvimento

Precisa do Node 22.18 ou mais novo.

- `npm ci` instala as dependências.
- `npm run dev` abre o aplicativo no computador.
- `npm run tipos`, `npm test` e `npm run build` conferem o código.

Cada mudança na `main` é testada e publicada no GitHub Pages por `.github/workflows/publicar.yml`.
