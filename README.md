# Evidence Report Generator

Gera um **relatório HTML de execução de testes** a partir de uma pasta de evidências por passo (prints) e de um JSON simples de resultados. Sem dependências: só Node.js.

> **Status: versão 0.1.** Executado localmente em 16/12/2026 com Node.js 18.16.1, sobre as evidências reais do projeto [qarena-cypress-framework](https://github.com/wagnermsilva/qarena-cypress-framework) (11 cenários, 14 prints). Veja [Validação](#validação) e [Limitações](#limitações).

![Relatório gerado a partir das evidências do QARENA](docs/img/relatorio-claro.png)

## Problema que resolve

Depois de uma execução, as evidências ficam espalhadas em pastas de prints. Para mostrar o resultado a alguém do time, é preciso abrir imagem por imagem ou montar um documento à mão. Este gerador transforma a pasta em uma página única, com status por cenário, resumo e filtro.

## Como funciona

```mermaid
flowchart LR
    A[Pasta de evidências: Área / Cenário / NN - passo.png] --> G[gerar-relatorio.js]
    B[resultados.json: status e observação por cenário] --> G
    G --> H[relatorio.html]
    G --> I[img/: prints copiados]
    G --> J[resumo.json]
```

1. Lê as pastas `<Área>/<Cenário>/NN - passo.png`, ignorando prints de retentativa (`(attempt N)`, `(failed)`) e as pastas de falha do Cypress (`<spec>.cy.js`).
2. Cruza cada cenário com o status informado no JSON de resultados.
3. Copia as imagens e gera `relatorio.html` (com resumo, filtro por status, tema claro e escuro) e `resumo.json`.

## Como executar

Requisito: Node.js 18 ou superior.

```bash
node src/gerar-relatorio.js \
  --evidencias exemplo/evidencias \
  --resultados exemplo/resultados.json \
  --saida exemplo/relatorio \
  --titulo "Relatório de execução: QARENA" \
  --ambiente "QARENA (ambiente público) · Cypress 14.5.4"
```

Ou, com o exemplo pronto: `npm run exemplo` e abra `exemplo/relatorio/relatorio.html`.

| Argumento | Obrigatório | O que faz |
|---|---|---|
| `--evidencias` | não (padrão `cypress/evidencias`) | Pasta com as evidências |
| `--resultados` | não | JSON com o status de cada cenário. Sem ele, todos ficam "Sem status" |
| `--saida` | não (padrão `relatorio`) | Pasta onde o relatório é gravado |
| `--titulo`, `--ambiente` | não | Texto do cabeçalho |

### Formato dos resultados

```json
[
  { "area": "Login", "cenario": "Cenário 04", "status": "falhou",
    "observacao": "O usuário Bloqueado entrou na área logada." }
]
```

`status` aceita `passou`, `falhou` e `pulado`. `cenario` é o **início** do nome da pasta do cenário. O gerador não descobre o status sozinho: ele mostra o que você informou.

## Valor para a rotina de qualidade

- Um link só com o resultado e a evidência de cada passo, em vez de uma pasta de imagens.
- Falhas aparecem junto com a observação de quem executou, o que acelera a conversa com o time.
- Funciona com qualquer ferramenta que salve prints nessa estrutura, não só o Cypress.
- Sem dependências, então roda em um pipeline ou em uma máquina limpa.

## Como a IA participa

O gerador foi escrito com apoio do Claude Code, a partir de um problema que eu tinha: tornar legível a pasta de evidências dos meus projetos de teste. O formato de entrada, as regras de leitura e a validação são decisões minhas, e o resultado foi conferido executando o script. A ferramenta em si não usa IA ao rodar.

## Validação

Executei o gerador sobre as evidências reais do framework QARENA, com os resultados dessa execução. Conferi:

- **Entrada de exemplo:** 11 cenários e 14 prints geraram um relatório com 7 passou e 4 falhou, igual ao resultado dos testes (as 4 falhas esperadas estão em `exemplo/resultados.json`).
- **Pasta inexistente:** sai com a mensagem "Pasta de evidências não encontrada" e código de saída 1.
- **Status inválido no JSON:** sai com mensagem clara e código 1.
- **Resultado sem pasta correspondente:** o relatório é gerado e o aviso aparece no terminal e na página.
- **Sem arquivo de resultados:** todos os cenários ficam "Sem status".

O relatório foi aberto no Chrome para conferir o layout. Não há testes automatizados do gerador e o filtro e o botão de tema não foram testados em outros navegadores.

## Limitações

- O status vem do JSON. O gerador **não** lê a saída do Cypress, do Mocha nem de outros executores.
- A estrutura de pastas tem dois níveis (Área e Cenário). Outras profundidades não são lidas.
- As imagens são copiadas para a pasta de saída, não embutidas. Para compartilhar, envie a pasta inteira.
- Testado só no Windows com Node.js 18.16.1.
- Os prints do exemplo vêm do ambiente público de treino [QARENA](https://qarenaqa.vercel.app/), criado por Andreline Lira. Este repositório não tem vínculo com ele.

## Estrutura

```
src/gerar-relatorio.js
exemplo/evidencias/      prints reais do QARENA (entrada de exemplo)
exemplo/resultados.json  status de cada cenário
docs/img/                imagem usada neste README
```

## Licença

MIT. Veja [LICENSE](LICENSE).

## Tópicos

`quality-assurance` `qa-engineering` `test-reporting` `test-evidence` `test-automation` `nodejs` `cypress`
