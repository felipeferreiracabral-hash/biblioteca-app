# Biblioteca pessoal: contexto do projeto

**Nome do aplicativo:** Biblioteca Pessoal. Use esse nome na tela, no ícone instalado e no manifesto. O repositório se chama `biblioteca-app`.

Aplicativo web para consultar, filtrar e cadastrar os livros de uma biblioteca pessoal, usado principalmente pelo celular. Uma única pessoa usa. Interface, commits e documentação em português do Brasil.

## O que o aplicativo precisa fazer

1. Buscar nos livros que a pessoa tem.
2. Filtrar e ordenar o acervo.
3. Cadastrar um livro com título, editora, páginas, ISBN e foto da capa. O Claude pesquisa e completa o resto.
4. Editar livros, gravando na base.
5. Funcionar no celular, instalado na tela inicial.
6. Viver inteiro no GitHub, sem servidor próprio.

**Regra fixa:** o aplicativo em si não chama nenhuma IA. Busca e filtros são código comum rodando no aparelho sobre a base já baixada, sem gastar tokens. O Claude só trabalha fora do aplicativo, no repositório `biblioteca-dados`, para completar dados de livros. Não adicione SDK, chave ou chamada a modelo de linguagem ao aplicativo.

## Arquitetura

São dois repositórios, porque o GitHub Pages no plano gratuito só publica a partir de repositório público, e o acervo deve ficar privado.

| Repositório | Visibilidade | Conteúdo |
|---|---|---|
| `biblioteca-app` | público | código, testes, este arquivo, publicação no GitHub Pages |
| `biblioteca-dados` | privado | `livros.json` (a base), `capas/`, vocabulário de assuntos e as skills e agentes que completam os dados |

Fluxo:

1. O celular abre o site publicado pelo GitHub Pages.
2. O aplicativo baixa `livros.json` do repositório privado pela API do GitHub, usando a chave de acesso guardada no aparelho.
3. Guarda uma cópia local (IndexedDB). Busca e filtros usam só essa cópia, e por isso funcionam sem internet.
4. Ao cadastrar ou editar, grava um commit em `biblioteca-dados`. O histórico do Git serve de backup.
5. Livro novo entra na base na hora, com `pesquisa: { "estado": "pendente" }`, e o aplicativo abre uma issue `Completar: <título>` em `biblioteca-dados`.
6. A issue aciona uma tarefa do Claude Code na nuvem, que roda `/completar-livros novos`, grava o que achou em `livros.json` e fecha a issue. O aplicativo mostra os dados na atualização seguinte.

A tarefa usa a assinatura do Claude da pessoa e não exige computador ligado. Ela também roda uma vez por dia, para o caso de a issue falhar. A configuração está em `docs/tarefa-do-claude.md`. Esse recurso está em prévia e pode mudar: o cadastro nunca pode depender dele para salvar.

**Nunca coloque no repositório público:** o CSV, o `livros.json`, trechos reais do acervo, a chave de acesso ou o nome da pessoa. Os testes usam livros fictícios.

### Tecnologias

- Vite, React e TypeScript, com `vite-plugin-pwa` para instalação e uso offline.
- Vitest para testes. GitHub Actions para testar e publicar no Pages.
- Rotas com `#` (hash), porque o Pages não redireciona rotas de SPA. Configure `base: '/biblioteca-app/'` no Vite.
- Evite outras dependências. Para este tamanho de acervo, a busca não precisa de biblioteca nem de banco de dados.

### Chave de acesso do GitHub

- Personal access token do tipo *fine-grained*, restrito ao repositório `biblioteca-dados`, com as permissões **Contents: Read and write** e **Issues: Read and write**, e nenhuma outra além da obrigatória Metadata.
- É digitada uma vez na tela de configuração do aplicativo, junto com o usuário do GitHub, e fica só no aparelho. Nunca vai para código, log, URL ou GitHub Actions.
- A chave expira. Em erro 401, mostre como renová-la e mantenha a consulta offline funcionando.
- Todos os sites em `<usuario>.github.io` compartilham o mesmo armazenamento do navegador. Não carregue scripts de terceiros e defina uma Content-Security-Policy que limite `connect-src` a `https://api.github.com` e aos caminhos dos dois catálogos de ISBN.
- Ofereça o botão "Esquecer este aparelho", que apaga a chave e a cópia local.

### Leitura e gravação pela API do GitHub

- **Leitura:** a base tem cerca de 0,7 MB e pode passar de 1 MB. Acima disso, `GET /repos/{dono}/biblioteca-dados/contents/livros.json` devolve o conteúdo vazio no formato padrão. Peça primeiro o `sha` com `Accept: application/vnd.github.object+json` e depois o conteúdo com `GET /repos/{dono}/biblioteca-dados/git/blobs/{sha}` e `Accept: application/vnd.github.raw+json`. Assim o conteúdo corresponde sempre ao `sha`.
- Use `fetch` com `cache: 'no-store'`. Cabeçalhos extras podem ser barrados pelo CORS; teste no navegador antes de adicionar algum. O único em uso é `If-None-Match`, para não baixar de novo a base que não mudou. Se for barrado, o pedido é repetido sem ele.
- **Gravação:** `PUT` no mesmo caminho de `contents`, enviando o `sha` lido. Uma gravação por vez.
- **Conflito (409):** releia a base, reaplique somente a operação pendente e tente de novo. Nunca sobrescreva a versão remota com a cópia local inteira.
- **Acentos:** converta para bytes UTF-8 com `TextEncoder` antes do Base64. `btoa` direto falha ou corrompe caracteres.
- **Sem internet:** guarde a operação em uma fila local, mostre "pendente de envio" e envie quando a conexão voltar. Só mostre "salvo" depois da confirmação do GitHub.
- **Capas:** ficam em arquivos separados. Baixe sob demanda pela mesma API, guarde no IndexedDB e mostre a capa desenhada quando não houver foto. Não baixe todas de uma vez.
- **Livro novo com foto:** envie primeiro a imagem e depois o `livros.json`. Se a segunda gravação falhar, a operação continua na fila.
- **Fila:** cada alteração é um registro na tabela `fila` do IndexedDB (`src/dominio/operacoes.ts`) e só sai dela depois da confirmação do GitHub ou se a pessoa descartar. Guarde só os campos mudados: repetir a operação não pode mudar nada, porque a resposta do GitHub pode se perder. A alteração impossível, como editar um livro já removido, para e espera a pessoa, sem prender as outras.
- **Vocabulário:** gêneros, assuntos e estantes vêm de `vocabulario.json`, em `biblioteca-dados`, pela mesma API. Não copie a lista para este repositório.
- **`pessoal.json`:** metas, planos de leitura e lista de desejos ficam em `biblioteca-dados`, fora de `livros.json`, para nenhuma ferramenta de catalogação mexer neles (`src/dominio/pessoal.ts`). Usa a mesma fila. Cada meta, plano, livro de um plano e desejo é um item, gravado pelo `id`. O arquivo nasce na primeira gravação, e um arquivo ilegível nunca é sobrescrito.
- **Issue:** crie depois do commit. Se falhar, não mostre erro de cadastro: a execução diária encontra o livro.
- Ao editar, preserve campos que o aplicativo não conhece.
- Mensagens de commit: `Adiciona: <título>`, `Edita: <título>`, `Remove: <título>`. O commit da foto termina em `(capa)`. Excluir um livro não apaga a foto dele do repositório.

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
| `revisar` | lista de textos | dúvidas da importação e da pesquisa, para a pessoa conferir |

Estes campos não vêm do CSV:

| Campo | Tipo | Quem preenche |
|---|---|---|
| `capa` | caminho, como `capas/<id>.jpg` | foto da pessoa ou pesquisa |
| `tituloOriginal`, `idiomaOriginal`, `anoOriginal` | texto, código, número (negativo se antes de Cristo) | pesquisa |
| `genero` | um termo de `vocabulario.json` | pesquisa |
| `assuntos` | até 3 termos de `vocabulario.json` | pesquisa |
| `leituras` | lista de `{ id, inicio, fim, pagina }`: uma por vez que o livro foi lido | aplicativo |
| `anotacoes` | lista de `{ id, tipo, texto, pagina, foto, criadaEm }`, com `tipo` `citacao` ou `anotacao`. `foto` é o caminho da foto da página, em `fotos/`; com ela, o texto pode ficar vazio | aplicativo |
| `local` | onde o livro está na casa, em texto livre, como `Sala, prateleira 2` | aplicativo |
| `estante` | um nome da lista `estantes` de `vocabulario.json`: a prateleira da tela inicial | pesquisa |
| `resumo` | um parágrafo curto, até 400 caracteres, sobre o que é o livro | pesquisa |
| `cdd` | classe da CDD sugerida pelo assunto | pesquisa |
| `fontes` | campo e endereço de onde veio | pesquisa |
| `pesquisa` | `estado` (`pendente` ou `concluida`), `data`, `naoEncontrados` | aplicativo e pesquisa |

As demais colunas estão vazias ou têm o mesmo valor em todas as linhas. Exceções: `Narrators` tem 1 valor, `Edition` tem 2 e `Pages Read` tem 118 acima de zero, todas em livros lidos. Elas continuam no CSV original.

**Regra de integridade:** nunca invente dado de edição (editora, ano, páginas, tradutor, ISBN). Campo vazio é melhor que campo errado. Na dúvida, mantenha o valor original e registre o motivo em `revisar`.

### Importação do CSV

Feita por `npm run importar -- <arquivo.csv> <pasta de biblioteca-dados>`. O script só acrescenta livros novos, comparando id e ISBN, e nunca altera os que já estão na base. Planilhas novas entram pela skill `/importar-planilha` de `biblioteca-dados`.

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
| Sem categoria | 377 no CSV, 400 na base, depois de descartar categorias inúteis |

Limpezas aplicadas:

- **Idioma:** `pt`, `pt-br`, `br`, `pt br`, `Português` e `Português ` viram `pt` (516 livros). `en` são 59, `fr` 2 e `la` 2. `pt - grg` (2) parece ser edição bilíngue português e grego: use `["pt", "grc"]` e marque `revisar`.
- **Autor:** 11 livros estão sem autor ou com `_`. Há também `Unknown`, `Desconhecido`, valores quebrados (`34`, `Karl`) e grafias diferentes da mesma pessoa.
- **Editora e autor:** grafias diferentes do mesmo nome, como `Record`, `RECORD` e `Editora Record`, foram unificadas quando era inequívoco. A tabela é `equivalencias.json`, em `biblioteca-dados`.
- **Ano:** 333 datas terminam em `-01-01`, ou seja, só o ano é informativo.
- **Categoria:** é pouco confiável. Mistura português e inglês e tem lixo, como `Arborist Merchandising Root`, `Subjects`, `Categories` e valores começados por `nyt:`. Descarte o lixo e mantenha o resto.
- **Descrição:** 70 têm exatamente 1.500 caracteres e provavelmente foram cortadas na exportação.
- **Título:** o sufixo de loja "(Em Portugues do Brasil)" foi removido. Títulos que parecem anúncio foram marcados em `revisar`.
- **Aspas e travessões** exportados como caracteres de controle foram corrigidos.
- **Títulos repetidos** são edições diferentes, com ISBNs diferentes. Não junte.

O script gera um relatório com o que foi normalizado e o que ficou para revisão.

## Telas

### 1. Acervo (inicial)

- Campo de busca sempre à vista, com resultado a cada letra digitada.
- Busca em título, subtítulo, autores, tradutores, editora, série, assuntos, categorias, etiquetas, título original e ISBN. A descrição entra só se a pessoa ligar essa opção.
- Ignora acentos e maiúsculas (`dostoievski` encontra `Dostoiévski`). Várias palavras: todas precisam aparecer, em qualquer campo e ordem.
- Relevância: título, depois autor, depois os demais campos.
- Filtros combináveis: estante, gênero, assunto, status, autor, tradutor, editora, idioma do texto, idioma original, etiqueta, formato, faixa de ano, faixa de páginas, nota, com ou sem capa, "para conferir" (`revisar`) e "dados incompletos". Mostre estante, gênero, assunto, status e autor primeiro, e os demais em "Mais filtros".
- `categorias` veio suja do Bookshelf. Entra na busca, mas o filtro principal é `assuntos`.
- "Dados incompletos" é o livro sem autor, editora, ano, páginas ou idioma.
- A tela de filtros só aplica pelo botão "Ver N livros". O voltar sai dela sem aplicar.
- Dentro de um filtro as opções somam (OU); entre filtros diferentes restringem (E). Cada opção mostra a quantidade de livros.
- Mostre o total de resultados, os filtros ativos com botão de remover e "Limpar tudo".
- Ordenação: relevância, título, autor, ano, páginas e data de inclusão.
- Os filtros ficam na URL, para que o botão voltar funcione.

### 2. Livro

Capa, o resumo logo abaixo da situação de leitura, todos os dados preenchidos, a descrição da editora fechada, as dúvidas em `revisar` com botão "Conferido", mudança rápida de status e nota, botões de editar e excluir. Excluir pede confirmação.

As fontes ficam gravadas em `fontes`, mas não aparecem na tela, nem os endereços dentro das dúvidas: a pessoa pediu os textos limpos.

### 3. Cadastrar e editar

- Só o título é obrigatório.
- Campo de ISBN com validação do dígito verificador. Converta ISBN-10 em ISBN-13.
- Avise se o ISBN já existe ou se há título e autor iguais, e permita salvar mesmo assim, pois pode ser outra edição ou exemplar.
- Autocompletar autor, editora, categoria e etiqueta com valores já usados, para evitar novas grafias.
- Campos do cadastro, nesta ordem: ISBN, título, editora, número de páginas e foto da capa. Os demais ficam em "Mais dados", fechados.
- **Foto:** use a câmera ou a galeria. No aparelho, reduza para no máximo 900 px no lado maior e grave em JPEG, o que também remove a localização da foto. Salve em `capas/<id>.jpg`.
- Depois de salvar, mostre "Salvo. O Claude vai completar os dados." No livro, mostre "Pesquisa pendente" enquanto `pesquisa.estado` for `pendente`.
- Botão "Pesquisar de novo" no livro: volta o estado para `pendente` e abre outra issue.
- **Código de barras:** "Escanear código de barras" abre a câmera e lê o ISBN. Usa o `BarcodeDetector` do navegador e, onde faltar, o leitor próprio de `src/dominio/codigoDeBarras.ts`.
- **Catálogos:** só no livro novo, depois de escanear ou ao tocar em "Procurar os dados deste ISBN", o aplicativo consulta a BrasilAPI e a Open Library (`src/dados/catalogos.ts`) e preenche os campos vazios. Só o ISBN é enviado. Nunca troca o que a pessoa digitou, e guarda em `fontes` a origem do que ficou como veio. A pessoa confere e salva. O Claude continua completando o que faltar.
- O Google Books não aceita consulta sem chave. Não ponha chave no aplicativo: a BrasilAPI já tenta consultá-lo.

### 4. Diário de leitura

- Tocar em "Lendo" registra o dia de início, e em "Lido", o de término (`src/dominio/diario.ts`). Desfazer no mesmo dia não deixa registro falso. Passar direto de "Não lido" a "Lido" não registra data: o livro pode ter sido lido há anos.
- Na tela do livro: página em que parou, enquanto está lendo, leituras com datas corrigíveis e citações e anotações.
- **Foto da página:** até 1600 px, para as letras continuarem legíveis. Cada foto tem um nome novo.
- **Cartão de citação:** imagem desenhada no aparelho (`src/cartao.ts`), para compartilhar ou baixar. Trecho longo aumenta a altura e nunca é cortado.
- **Citação do dia:** a tela inicial abre com uma citação guardada, a mesma durante o dia inteiro.
- **Meta do ano:** conta as leituras com data de término no ano e mostra o ritmo necessário.
- O botão de livro aberto, no menu do topo, abre o diário de todos os livros: leituras por ano e citações.
- `leituras` e `anotacoes` são gravadas item por item, pelo `id`, e nunca como lista inteira, para um aparelho não apagar o que outro escreveu.
- É conteúdo da pessoa. O Claude não preenche nem corrige esses campos.

### 5. Menu

O botão de três linhas, no topo da tela inicial, leva a:

- **O que ler agora:** sorteia um não lido pela estante e pelo tamanho, sem repetir até todos saírem.
- **Planos de leitura:** listas próprias, em ordem, com o avanço de cada uma.
- **Lista de desejos:** escanear diz se a pessoa já tem o livro. "Comprei" abre o cadastro preenchido, e salvar tira o livro da lista.
- **Retrato da biblioteca:** obras por século, autores, estantes e línguas. Cada linha abre os livros dela.
- **Lugares na casa:** marca vários livros e grava o lugar de todos em um commit só.
- **Conferência rápida:** um livro por vez, primeiro os que têm sugestão pronta. `src/dominio/conferencia.ts` lê os textos de `revisar`: se a pesquisa mudar a forma de escrevê-los, ajuste as duas pontas.

O nome do autor, na tela do livro, abre a página dele, com as obras em ordem cronológica e as citações guardadas.

### 6. Configurações

Chave de acesso, situação da sincronização, última atualização, operações pendentes, exportar CSV e JSON, esquecer este aparelho.

## Requisitos de qualidade

- Desenhe primeiro para 360 px de largura. Alvos de toque de pelo menos 44 px, sem rolagem horizontal.
- Busca e filtro respondem em menos de 100 ms com 2.000 livros.
- Testes obrigatórios: normalização de texto, busca, combinação de filtros, validação de ISBN, importação, codificação UTF-8, conflito 409 e fila offline.
- A versão nova do aplicativo é baixada sozinha e entra quando a pessoa toca em "Atualizar", no aviso (`src/versao.ts`). Sem o toque, só entra quando todas as janelas são fechadas. Nunca recarregue no meio do uso.
- Controles com rótulo acessível e contraste adequado.

### Identidade visual

Escolhida pela pessoa entre três propostas: a "Noturno" com a estante da "Estante". Quer impressionar pela qualidade visual, com simplicidade e elegância.

- **Cor:** fundo azul-noite e um único tema, escuro. A cor vem dos livros. Marfim marca a ação principal e a opção escolhida. Vermelho só para erro e para apagar. As cores ficam em variáveis no topo de `src/estilos.css`, e as das capas em `src/dominio/marcador.ts`.
- **Fontes:** Literata, em peso 500, nos títulos, nas citações e nos cartões, e Instrument Sans no resto, com os arquivos no próprio projeto. A Bodoni Moda saiu porque a pessoa achou o traço fino difícil de ler: não use fonte de alto contraste.
- **Estante:** a tela inicial mostra os livros de pé, em prateleiras pelo campo `estante`, na ordem do vocabulário, escolhida com a pessoa. Livro sem estante fica na última, "Ainda sem estante". A largura da lombada acompanha as páginas. Busca, filtros ou "Ver em lista" trocam a estante por uma lista.
- **Capas:** a capa é sempre a foto original da pessoa, na proporção da foto. Na tela do livro ele aparece em volume, com a lombada na cor predominante da foto. Sem foto, o aplicativo desenha uma capa com cores que se repetem para a mesma pessoa autora.
- **Menu do topo:** o nome do aplicativo e os botões de situação acompanham a rolagem na tela inicial.
- **Situação de leitura:** botões "Não lido", "Lendo" e "Lido", de que a pessoa gostou. No acervo filtram, e na tela do livro mudam a situação.
- **Busca:** barra embaixo, ao alcance do polegar. Sobe para o topo enquanto a pessoa digita.

## Fases

Faça uma fase por vez, em pull request própria, e pare para a pessoa testar no celular.

| Fase | Entrega | Pronto quando |
|---|---|---|
| 1. Base (feita) | Importação do CSV para `livros.json`, skills e agentes de catalogação | Os totais conferem com a tabela e o relatório de revisão existe |
| 2. Consulta (feita) | Configuração da chave, acervo, busca, filtros, tela do livro, instalação e publicação | A pessoa instala no celular, busca sem acento, combina filtros e consulta em modo avião |
| 3. Cadastro (feita) | Adicionar com foto, editar, excluir, fila offline, conflitos e acionamento do Claude | Um livro cadastrado no celular aparece em `biblioteca-dados`, é completado pelo Claude e volta para o aplicativo com fontes |
| Diário de leitura (em teste no celular) | Datas, página atual, citações e anotações | A pessoa registra uma leitura e uma citação no celular e as encontra no diário |
| Onze ideias (em teste no celular) | Cartão, citação do dia, meta, planos, página de autor, lugares, foto da página, retrato, sorteio, desejos e conferência | A pessoa usa cada uma no celular |
| 4. Conforto | Exportação de CSV e JSON | Definir com a pessoa depois do uso real |

Fora do escopo: contas de usuário, recursos sociais, recomendações por IA, loja de aplicativos, empréstimos e sincronização com o Bookshelf. Depois da importação, `livros.json` é a base oficial. Não reimporte o CSV por cima dela.

## Como trabalhar neste projeto

- `/fase <número>` conduz uma fase do plano à pull request.
- Agentes: `testador-celular` usa o aplicativo em tela de 360 px, e `revisor-do-app` procura perda de dados e falhas de privacidade.
- A skill `frontend-design` é da Anthropic, copiada de https://github.com/anthropics/skills, com a licença junto.
- Antes de cada fase, apresente um plano curto e as dúvidas que mudam o resultado.
- A pessoa pode não ser programadora: explique passos manuais no GitHub com o caminho dos menus.
- Confira na documentação atual os limites do GitHub e das APIs antes de depender deles.
- Rode testes e build antes de abrir a pull request.
- Atualize este arquivo quando uma decisão de arquitetura mudar.
