---
name: fase
description: Constrói uma fase do aplicativo de biblioteca, do plano à pull request. Use quando a pessoa pedir para começar ou continuar uma fase.
argument-hint: "[número da fase]"
---

# Construir a fase $ARGUMENTS

1. Leia o `CLAUDE.md` inteiro e veja no código o que já existe. Sem número, siga para a primeira fase incompleta.
2. Apresente um plano de até 10 linhas e só as dúvidas que mudam o resultado. Se não houver dúvida, comece.
3. Para telas, use a skill `frontend-design`, respeitando os requisitos do `CLAUDE.md`. Nada de fonte ou script de terceiros em tempo de execução: arquivos de fonte ficam no próprio projeto.
4. Escreva o código com testes. Rode `npm run tipos`, `npm test` e o build.
5. Peça ao agente `testador-celular` que use a tela em 360 px, com dados fictícios. Corrija o que ele encontrar.
6. Peça ao agente `revisor-do-app` que confira as mudanças. Corrija o que ele encontrar.
7. Abra a pull request explicando em linguagem simples o que mudou e como testar no celular. Liste os passos manuais com o caminho dos menus.
8. Pare e espere a aprovação antes da próxima fase.
