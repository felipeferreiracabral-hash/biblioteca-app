# Biblioteca pessoal: contexto do projeto

Aplicativo web para consultar, filtrar e cadastrar os livros de uma biblioteca pessoal, usado principalmente pelo celular. Uma única pessoa usa. Interface, commits e documentação em português do Brasil.

## O que o aplicativo precisa fazer

1. Buscar nos livros que a pessoa tem.
2. Filtrar e ordenar o acervo.
3. Cadastrar e editar livros, gravando na base.
4. Funcionar no celular, instalado na tela inicial.
5. Viver inteiro no GitHub, sem servidor próprio e sem custo mensal.

**Regra fixa:** o aplicativo não chama nenhuma IA. Busca e filtros são código comum rodando no aparelho sobre a base já baixada. Não adicione SDK, chave ou chamada a modelo de linguagem.

## Arquitetura

São dois repositórios, porque o GitHub Pages no plano gratuito só publica a partir de repositório público, e o acervo deve ficar privado.

| Repositório | Visibilidade | Conteúdo |
|---|---|---|
| `biblioteca-app` | público | código, testes, este arquivo, publicação no GitHub Pages |
| `biblioteca-dados` | privado | `livros.json` (a base) e `original/` (CSV exportado do Bookshelf) |

Fluxo:

1. O celular abre o site publicado pelo GitHub Pages.
2. O aplicativo baixa `livros.json` do repositório privado pela API do GitHub, usando a chave de acesso guardada no aparelho.
3. Guarda uma cópia local (IndexedDB). Busca e filtros usam só essa cópia, e por isso funcionam sem internet.
4. Ao cadastrar ou editar, grava um commit em `biblioteca-dados`. O histórico do Git serve de backup.

**Nunca coloque no repositório público:** o CSV, o `livros.json`, trechos reais do acervo, a chave de acesso ou o nome da pessoa. Os testes usam livros fictícios.

### Tecnologias

- Vite, React e TypeScript, com `vite-plugin-pwa` para instalação e uso offline.
- Vitest para testes. GitHub Actions para testar e publicar no Pages.
- Rotas com `#` (hash), porque o Pages não redireciona rotas de SPA. Configure `base: '/biblioteca-app/'` no Vite.
- Evite outras dependências. Para este tamanho de acervo, a busca não precisa de biblioteca nem de banco de dados.

### Chave de acesso do GitHub

- Personal access token do tipo *fine-grained*, restrito ao repositório `biblioteca-dados`, com a permissão **Contents: Read and write** e nenhuma outra além da obrigatória Metadata.
- É digitada uma vez na tela de configuração do aplicativo, junto com o usuário do GitHub, e fica só no aparelho. Nunca vai para código, log, URL ou GitHub Actions.
- A chave expira. Em erro 401, mostre como renová-la e mantenha a consulta offline funcionando.
- Todos os sites em `<usuario>.github.io` compartilham o mesmo armazenamento do navegador. Não carregue scripts de terceiros e defina uma Content-Security-Policy que limite `connect-src` às APIs usadas.
- Ofereça o botão "Esquecer este aparelho", que apaga a chave e a cópia local.

### Leitura e gravação pela API do GitHub

- **Leitura:** a base tem cerca de 0,7 MB e pode passar de 1 MB. Acima disso, `GET /repos/{dono}/biblioteca-dados/contents/livros.json` devolve o conteúdo vazio no formato padrão. Peça primeiro o `sha` com `Accept: application/vnd.github.object+json` e depois o conteúdo com `GET /repos/{dono}/biblioteca-dados/git/blobs/{sha}` e `Accept: application/vnd.github.raw+json`. Assim o conteúdo corresponde sempre ao `sha`.
- Use `fetch` com `cache: 'no-store'`. Cabeçalhos extras podem ser barrados pelo CORS; teste no navegador antes de adicionar algum.
- **Gravação:** `PUT` no mesmo caminho de `contents`, enviando o `sha` lido. Uma gravação por vez.
- **Conflito (409):** releia a base, reaplique somente a operação pendente e tente de novo. Nunca sobrescreva a versão remota com a cópia local inteira.
- **Acentos:** converta para bytes UTF-8 com `TextEncoder` antes do Base64. `btoa` direto falha ou corrompe caracteres.
- **Sem internet:** guarde a operação em uma fila local, mostre "pendente de envio" e envie quando a conexão voltar. Só mostre "salvo" depois da confirmação do GitHub.
- Mensagens de commit: `Adiciona: <título>`, `Edita: <título>`, `Remove: <título>`.

## Base de dados

`livros.json` tem o formato `{ "versao": 1, "livros": [ ... ] }`, ordenado por `id` e indentado, para que cada commit mostre só o que mudou. Omita campos vazios.

| Campo | Tipo | Origem no CSV |
|---|---|---|
| `id` | texto, obrigatório | `Book Id`; livros novos usam `crypto.randomUUID()` |
| `titulo` | texto, obrigatório | `Title` |
| `subtitulo` | texto | `Subtitle` |
| `autores` | lista de textos | `Authors` (separados por vírgula) |
| `tradutores`, `ilustradores`, `organizadores` | listas de textos | `Translators`, `Illustrators`, `Editors` |
| `isbn` | texto, 13 dígitos | `ISBN` |
| `editora` | texto | `Publisher` |
| `ano` | número | ano de `Published At` |
| `paginas` | número | `Page Count` |
| `idiomas` | lista de códigos | `Language` |
| `formato` | `brochura`, `capa-dura`, `cartonado`, `ebook` | `Format` |
| `serie`, `volume` | textos | `Series`, `Volume` |
| `categorias` | lista de textos | `Categories` |
| `etiquetas` | lista de textos | `Tags` |
| `status` | `nao-lido`, `lendo`, `lido` | `Read`: 1 é `lido`, 0 é `nao-lido` |
| `nota` | número de 0,5 a 5 | `My Rating` |
| `exemplares` | número | `Number of copies` |
| `descricao` | texto | `Description` |
| `adicionadoEm` | data ISO | `Date added` |
| `revisar` | lista de textos | dúvidas encontradas na importação |

As demais colunas estão vazias ou têm o mesmo valor em todas as linhas. Exceções: `Narrators` tem 1 valor, `Edition` tem 2 e `Pages Read` tem 118 acima de zero, todas em livros lidos. Elas continuam no CSV original.

**Regra de integridade:** nunca invente dado de edição (editora, ano, páginas, tradutor, ISBN). Campo vazio é melhor que campo errado. Na dúvida, mantenha o valor original e registre o motivo em `revisar`.

### Importação do CSV

Crie um script em `scripts/` que receba os caminhos de entrada e saída. O arquivo é UTF-8, separado por vírgula, com aspas e quebras de texto dentro de campos: use um leitor de CSV de verdade.

Números do CSV exportado em 16/11/2026, para conferir a importação (se houver um CSV mais novo, recalcule):

| Verificação | Esperado |
|---|---|
| Livros | 619 |
| Lidos / não lidos | 141 / 478 |
| Com nota | 16 |
| Com ISBN / sem ISBN | 592 / 27, sem ISBN repetido |
| Com descrição | 460 |
| Sem editora / páginas / ano | 38 / 92 / 89 |
| Sem idioma / formato | 38 / 201 |
| Sem categoria | 377 |

Problemas conhecidos:

- **Idioma:** `pt`, `pt-br`, `br`, `pt br`, `Português` e `Português ` viram `pt` (516 livros). `en` são 59, `fr` 2 e `la` 2. `pt - grg` (2) parece ser edição bilíngue português e grego: use `["pt", "grc"]` e marque `revisar`.
- **Autor:** 11 livros estão sem autor ou com `_`. Há também `Unknown`, `Desconhecido`, valores quebrados (`34`, `Karl`) e grafias diferentes da mesma pessoa.
- **Editora:** a mesma editora aparece com grafias diferentes, como `Record`, `RECORD` e `Editora Record`. Unifique só o que for inequívoco, com uma tabela de equivalências, e liste os casos duvidosos. Essa tabela fica em `biblioteca-dados`.
- **Ano:** 333 datas terminam em `-01-01`, ou seja, só o ano é informativo.
- **Categoria:** é pouco confiável. Mistura português e inglês e tem lixo, como `Arborist Merchandising Root`, `Subjects`, `Categories` e valores começados por `nyt:`. Descarte o lixo e mantenha o resto.
- **Descrição:** 70 têm exatamente 1.500 caracteres e provavelmente foram cortadas na exportação.
- **Títulos repetidos** são edições diferentes, com ISBNs diferentes. Não junte.

O script gera um relatório com o que foi normalizado e o que ficou para revisão.

## Telas

### 1. Acervo (inicial)

- Campo de busca fixo no topo, com resultado a cada letra digitada.
- Busca em título, subtítulo, autores, tradutores, editora, série, categorias, etiquetas e ISBN. A descrição entra só se a pessoa ligar essa opção.
- Ignora acentos e maiúsculas (`dostoievski` encontra `Dostoiévski`). Várias palavras: todas precisam aparecer, em qualquer campo e ordem.
- Relevância: título, depois autor, depois os demais campos.
- Filtros combináveis: status, autor, editora, idioma, categoria, etiqueta, formato, faixa de ano, faixa de páginas, nota e "dados incompletos".
- Dentro de um filtro as opções somam (OU); entre filtros diferentes restringem (E). Cada opção mostra a quantidade de livros.
- Mostre o total de resultados, os filtros ativos com botão de remover e "Limpar tudo".
- Ordenação: relevância, título, autor, ano, páginas e data de inclusão.
- Os filtros ficam na URL, para que o botão voltar funcione.

### 2. Livro

Todos os dados preenchidos, mudança rápida de status e nota, botões de editar e excluir. Excluir pede confirmação.

### 3. Cadastrar e editar

- Só o título é obrigatório.
- Campo de ISBN com validação do dígito verificador. Converta ISBN-10 em ISBN-13.
- Avise se o ISBN já existe ou se há título e autor iguais, e permita salvar mesmo assim, pois pode ser outra edição ou exemplar.
- Autocompletar autor, editora, categoria e etiqueta com valores já usados, para evitar novas grafias.
- "Buscar dados pelo ISBN" consulta catálogos públicos e **preenche uma prévia para conferência**. Nada é salvo sem a pessoa confirmar. Se não encontrar, o cadastro manual continua.
  - Open Library: `https://openlibrary.org/isbn/{isbn}.json` traz a edição exata. A Search API pode misturar dados de várias edições, então não a use para editora, ano ou páginas.
  - Google Books: a documentação exige identificador, como uma chave de API. Deixe como opção configurável no aparelho, com `q=isbn:{isbn}`.
  - Teste o acesso das duas pelo navegador (CORS) antes de construir a tela. A cobertura de editoras brasileiras pequenas pode ser baixa.
- Leitura do código de barras pela câmera: fase 4.

### 4. Configurações

Chave de acesso, situação da sincronização, última atualização, operações pendentes, exportar CSV e JSON, esquecer este aparelho.

## Requisitos de qualidade

- Desenhe primeiro para 360 px de largura. Alvos de toque de pelo menos 44 px, tema claro e escuro, sem rolagem horizontal.
- Busca e filtro respondem em menos de 100 ms com 2.000 livros.
- Testes obrigatórios: normalização de texto, busca, combinação de filtros, validação de ISBN, importação, codificação UTF-8, conflito 409 e fila offline.
- Controles com rótulo acessível e contraste adequado.

## Fases

Faça uma fase por vez, em pull request própria, e pare para a pessoa testar no celular.

| Fase | Entrega | Pronto quando |
|---|---|---|
| 1. Base | Importação do CSV para `livros.json` | Os totais conferem com a tabela e o relatório de revisão existe |
| 2. Consulta | Configuração da chave, acervo, busca, filtros, tela do livro, instalação e publicação | A pessoa instala no celular, busca sem acento, combina filtros e consulta em modo avião |
| 3. Cadastro | Adicionar, editar, excluir, fila offline, conflitos e busca por ISBN | Um livro cadastrado no celular aparece como commit em `biblioteca-dados` e em outro aparelho após atualizar |
| 4. Conforto | Código de barras, exportação, tela para revisar dados incompletos | Definir com a pessoa depois do uso real |

Na fase 4, o suporte a `BarcodeDetector` varia entre navegadores. Verifique o celular da pessoa e preveja uma alternativa.

Fora do escopo: contas de usuário, recursos sociais, recomendações por IA, loja de aplicativos, empréstimos e sincronização com o Bookshelf. Depois da importação, `livros.json` é a base oficial. Não reimporte o CSV por cima dela.

## Como trabalhar neste projeto

- Antes de cada fase, apresente um plano curto e as dúvidas que mudam o resultado.
- A pessoa pode não ser programadora: explique passos manuais no GitHub com o caminho dos menus.
- Confira na documentação atual os limites do GitHub e das APIs antes de depender deles.
- Rode testes e build antes de abrir a pull request.
- Atualize este arquivo quando uma decisão de arquitetura mudar.
