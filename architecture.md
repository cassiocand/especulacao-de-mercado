# Especulação de Mercado — arquitetura e design

## Produto

Dashboard educacional de inteligência para ações e opções da B3. A primeira entrega é somente leitura e usa uma camada de dados demonstrativos identificada na interface. Nenhuma ordem é enviada.

## Design

### Opções de estilo consideradas

- **Terminal editorial** (0,07): painel escuro e denso, inspirado em research desks.
- **Clareza regulatória** (0,05): visual claro, institucional e orientado a auditoria.
- **Mercado noturno** (0,03): dashboard escuro, neon e mais operacional.

Escolha: **Terminal editorial**.

### Movimento

Editorial de terminal financeiro: informação em camadas, contraste alto, tipografia compacta e acentos usados apenas para direção e risco.

### Princípios

- Densidade informativa sem ruído decorativo.
- Dados e limitações visíveis no mesmo nível da conclusão.
- Verde e vermelho comunicam direção, não promessa de resultado.
- Cada cartão responde a uma pergunta concreta do operador.

### Paleta

Fundo azul-marinho quase preto para reduzir fadiga. Superfícies em azul-petróleo separam contexto de decisão. Ciano elétrico é a cor proprietária da marca e sinaliza navegação, links e foco. Verde e vermelho ficam reservados a alta/baixa.

### Layout

Navegação lateral fixa no desktop e barra horizontal rolável no mobile. A área de trabalho usa uma coluna de contexto macro, uma faixa de KPIs e painéis assimétricos: ranking e gráfico ao centro, feed de eventos na lateral.

### Elementos de assinatura

- Marca circular com linha de strike no logotipo.
- Etiqueta `DADOS DEMONSTRATIVOS` sempre visível quando a origem não é uma API validada.
- Linhas finas de grade e pequenos marcadores de atualização em vez de grandes gráficos ornamentais.

### Interação e animação

Filtros atualizam a tabela sem navegação. Cartões elevam 2px no hover. Entradas do ranking aparecem com fade curto, sem animações contínuas. Estados de risco mudam por cor e texto, nunca só por ícone.

### Tipografia

`IBM Plex Sans` para interface e `IBM Plex Mono` para tickers, preços, horários e números. Títulos em 24–32px, labels em 11–12px com tracking amplo, corpo em 13–14px.

### Marca

Especulação de Mercado é um radar de cenários para quem quer estudar opções brasileiras com rastreabilidade. Personalidade: criteriosa, direta, didática.

Voz: “O dado vem antes da tese.” / “Sem liquidez, não há oportunidade classificável.”

### Logotipo

Monograma `EM` dentro de um círculo incompleto, atravessado por uma linha horizontal que lembra strike e eixo de preço.

### Cor proprietária

Ciano elétrico `#27D3C2`.
