# Requisitos — Especulação de Mercado

## Objetivo

Criar uma plataforma em português para pesquisa, monitoramento e simulação educacional de ações e opções da B3.

## Regras obrigatórias

- Não enviar, simular envio ou executar ordens.
- Não apresentar dados demonstrativos como cotações reais.
- Exibir origem, status da fonte e horário de atualização.
- Separar fato, leitura técnica, cenário e risco.
- Exibir `NÃO DISPONÍVEL` quando um dado não existir.
- Não tratar ranking como probabilidade de lucro.
- Destacar que compra de opções pode perder integralmente o prêmio.

## Primeira entrega

- Dashboard com cenário macro resumido.
- Scanner de ações com tendência, RSI, volume, volatilidade e score.
- Scanner de opções com CALL/PUT, strike, vencimento, prêmio, spread, IV e delta.
- Filtros por direção, tipo e liquidez.
- Cenários educacionais de payoff para CALL e PUT.
- Área de posições simuladas, sem assumir que são posições reais.
- Feed de alertas e eventos.
- Painel de fontes e limitações.
- Layout responsivo para desktop, tablet e celular.

## Dados

A primeira versão usa um conjunto local demonstrativo para permitir validação da interface sem inventar que há integração com B3. Integrações reais ficam como etapa posterior e exigem fonte, credenciais, licença e validação de timestamp.

## Critérios de aceite

- A aplicação abre em `/` e exibe o dashboard.
- A tabela filtra ativos e opções sem recarregar a página.
- Os cartões deixam explícito que os dados são demonstrativos.
- A navegação troca a seção ativa no mesmo app.
- O build e o typecheck passam.
- Não existem controles de compra ou venda.
