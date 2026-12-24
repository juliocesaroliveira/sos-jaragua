# Design System (DESIGN_SYSTEM.md)

## Projeto: SOS Jaraguá — Gestão e Mobilização em Situações de Emergência

Este documento define o tema Tailwind CSS v4 (tokens, cores, tipografia, espaçamento) e a
especificação de todos os componentes de UI a serem construídos sobre **Ark UI**. É a
referência que um agente de IA deve seguir ao implementar o design system — toda decisão
visual relevante está registrada aqui, sem pendências. Complementa `DESIGN.md` (arquitetura)
e `REQUISITOS_NAO_FUNCIONAIS.md` §2.2 (requisitos de design system, temas, ergonomia de
crise).

**Diretriz geral de UI**: a interface é usada por operadores sob estresse, muitas vezes em
campo via smartphone/tablet, potencialmente com conectividade instável. Toda decisão de
design abaixo prioriza clareza e velocidade de operação sobre densidade visual ou
ornamentação.

---

## 1. Fundamentos do Tema (`@theme` em `app/globals.css`)

### 1.1. Cores

**Decisão**: os tokens semânticos são **aliases das paletas nativas do Tailwind v4**
(já definidas em oklch, perceptualmente uniformes e testadas para contraste), em vez de
uma paleta hexadecimal customizada. Isso garante uma escala com 11 tons (`50`–`950`)
consistente e testada, sem trabalho de curadoria manual.

| Token semântico             | Paleta base         | Uso                                                                            |
| --------------------------- | ------------------- | ------------------------------------------------------------------------------ |
| `--color-primary-{50..950}` | `orange` (Tailwind) | Cor de marca "Defesa Civil" — ações primárias, links, foco, destaques de marca |
| `--color-neutral-{50..950}` | `slate` (Tailwind)  | Texto, bordas, fundos de superfície, ícones secundários                        |
| `--color-success-{50..950}` | `green`             | Aprovações, saldo suficiente, confirmações                                     |
| `--color-warning-{50..950}` | `amber`             | Pendências, alertas de atenção (ex.: cadastros acumulados)                     |
| `--color-danger-{50..950}`  | `red`               | Erros, rejeições, déficit de estoque, cancelamentos, urgência                  |
| `--color-info-{50..950}`    | `blue`              | Estados informativos neutros (ex.: atividade "aberta")                         |

Adicionar em `app/globals.css`, dentro de `@theme inline`:

```css
@theme inline {
    /* ...tokens existentes (--color-background, --color-foreground, --font-sans)... */

    --color-primary-50: var(--color-orange-50);
    --color-primary-100: var(--color-orange-100);
    --color-primary-200: var(--color-orange-200);
    --color-primary-300: var(--color-orange-300);
    --color-primary-400: var(--color-orange-400);
    --color-primary-500: var(--color-orange-500);
    --color-primary-600: var(--color-orange-600);
    --color-primary-700: var(--color-orange-700);
    --color-primary-800: var(--color-orange-800);
    --color-primary-900: var(--color-orange-900);
    --color-primary-950: var(--color-orange-950);

    --color-neutral-50: var(--color-slate-50);
    --color-neutral-100: var(--color-slate-100);
    --color-neutral-200: var(--color-slate-200);
    --color-neutral-300: var(--color-slate-300);
    --color-neutral-400: var(--color-slate-400);
    --color-neutral-500: var(--color-slate-500);
    --color-neutral-600: var(--color-slate-600);
    --color-neutral-700: var(--color-slate-700);
    --color-neutral-800: var(--color-slate-800);
    --color-neutral-900: var(--color-slate-900);
    --color-neutral-950: var(--color-slate-950);

    /* success/warning/danger/info seguem o mesmo padrão de alias, para green/amber/red/blue */

    --color-surface: var(--surface);
    --color-surface-muted: var(--surface-muted);
    --color-border: var(--border);
    --color-border-strong: var(--border-strong);
    --color-primary-foreground: var(--primary-foreground);
}
```

`primary`/`neutral`/`success`/`warning`/`danger`/`info` **não variam entre claro/escuro** —
são as mesmas 11 tonalidades oklch em ambos os modos (é assim que os presets do Tailwind
já funcionam; o que muda é _qual tom da escala_ é usado para uma função, ver §1.6). Já os
tokens de **superfície** (`background`, `foreground`, `surface`, `border`, etc.) mudam de
valor por modo — ver tabela completa na §2.

### 1.2. Tipografia

- **Fonte**: Inter (já configurada via `next/font/google` em `app/layout.tsx`, exposta como
  `--font-inter` → `--font-sans`). Nenhuma mudança necessária.
- **Base**: 16px (`text-base` padrão do Tailwind — não sobrescrever `font-size` no `html`).
- **Escala semântica** — usar diretamente as classes utilitárias do Tailwind, sem criar
  tokens novos de tamanho:

| Papel                   | Classes Tailwind                                    | Uso                               |
| ----------------------- | --------------------------------------------------- | --------------------------------- |
| `h1` (título de página) | `text-3xl font-bold tracking-tight` (`md:text-4xl`) | Título principal de cada tela     |
| `h2` (seção)            | `text-2xl font-semibold tracking-tight`             | Cabeçalho de seção/card grande    |
| `h3` (subseção)         | `text-xl font-semibold`                             | Cabeçalho de card/painel          |
| `h4`                    | `text-lg font-semibold`                             | Subtítulo dentro de card          |
| `body` (padrão)         | `text-base font-normal`                             | Texto corrido, valor de campos    |
| `body-sm`               | `text-sm font-normal`                               | Texto secundário, descrições      |
| `label`                 | `text-sm font-medium`                               | Rótulo de campo de formulário     |
| `caption`               | `text-xs font-normal text-neutral-500`              | Metadados, timestamps, contadores |

**Regra de clareza sob estresse**: nunca usar tamanho abaixo de `text-sm` (14px) para
informação acionável (valores, erros, botões). `text-xs` é reservado a metadados
não-críticos.

### 1.3. Espaçamento e área de toque (touch target)

- **Mínimo de 44×44px** para todo controle interativo (botão, input, item de lista
  clicável, ícone clicável) — alinhado a WCAG 2.5.5 (AAA) e Apple HIG, adequado a uso em
  campo sob estresse, inclusive com luvas.
- Na prática: componentes de tamanho `md` (padrão) usam `h-11` (44px = `2.75rem`, já exato
  na escala padrão do Tailwind — nenhum token novo necessário). Tamanho `sm` (`h-9`, 36px)
  é permitido apenas em contextos densos de desktop (ex.: célula de ação em tabela), nunca
  como único meio de executar uma ação crítica em mobile.

### 1.4. Radius (raio de borda)

Estilo definido: **suave/amigável**. Usar diretamente a escala padrão do Tailwind:

| Elemento                                     | Classe                        |
| -------------------------------------------- | ----------------------------- |
| Botões, inputs, selects, badges retangulares | `rounded-lg` (0.5rem / 8px)   |
| Cards, dialogs, drawers, painéis             | `rounded-xl` (0.75rem / 12px) |
| Badges/tags de status, avatar, pills, switch | `rounded-full`                |

### 1.5. Sombras / elevação

Usar a escala padrão do Tailwind (`shadow-sm`, `shadow-md`, `shadow-lg`), sem redefinição
de tokens:

- **Modo claro**: `shadow-sm` em cards e `shadow-md` em elementos flutuantes (dialog,
  popover, menu) é suficiente — sombra discreta, não decorativa.
- **Modo escuro**: sombra é pouco perceptível sobre fundo escuro — priorizar `border
border-neutral-800` em vez de depender de `shadow-*` para separar superfícies.

### 1.6. Uso de tons por função (light vs. dark)

| Função                         | Claro                          | Escuro        | Motivo                                                                                                                 |
| ------------------------------ | ------------------------------ | ------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Ação primária (fundo de botão) | `primary-600`                  | `primary-500` | `600` garante contraste AA sobre branco; `500` é suficientemente vívido sobre fundo escuro e evita saturação excessiva |
| Texto sobre ação primária      | `white` (`primary-foreground`) | `white`       | Contraste consistente nos dois modos                                                                                   |
| Texto padrão                   | `neutral-900`                  | `neutral-100` | —                                                                                                                      |
| Texto secundário               | `neutral-500`                  | `neutral-400` | —                                                                                                                      |
| Borda padrão                   | `neutral-200`                  | `neutral-800` | —                                                                                                                      |
| Anel de foco                   | `primary-500`                  | `primary-400` | Visibilidade em ambos os fundos                                                                                        |

### 1.7. Breakpoints

Escala padrão do Tailwind (`sm: 640px`, `md: 768px`, `lg: 1024px`, `xl: 1280px`,
`2xl: 1536px`) — sem customização. Abordagem **mobile-first**:

- **Base (sem prefixo)**: layout de coluna única, otimizado para celular em campo.
- **`md`**: tablet — grids de 2 colunas, Kanban com scroll horizontal vira colunas fixas.
- **`lg`+**: desktop da central de operações — tabelas completas, dashboards multi-coluna,
  navegação lateral fixa.

### 1.8. Ícones

- **Biblioteca**: `lucide-react` (adicionar a `package.json`).
- **Tamanho padrão**: `20px` quando inline com texto (botões, labels), `24px` quando
  standalone (ícone de card, header de seção).
- **`stroke-width`**: `2` (padrão da biblioteca) em todo o app, para consistência visual.

### 1.9. Barras de rolagem

Definidas uma única vez em `app/globals.css`, dentro de `@layer base`. Nenhum componente
declara estilo de barra próprio.

| Propriedade        | Valor                                    | Onde    |
| ------------------ | ---------------------------------------- | ------- |
| `scrollbar-width`  | `thin`                                   | `*`     |
| `scrollbar-color`  | `var(--color-border-strong) transparent` | `:root` |
| `scrollbar-gutter` | `stable`                                 | `html`  |

**Polegar em `--border-strong`**, o mesmo token dos divisores com ênfase (§2). Como esse
token já é definido nos três blocos de tema, claro e escuro saem sem nenhuma regra
adicional — a barra acompanha o tema pelo mesmo caminho que todo o resto.

**Trilho transparente.** A barra é cromo, não conteúdo: deixar a superfície aparecer atrás
mantém o polegar como único elemento visível, coerente com o estilo suave/amigável (§1.4).

**Propriedades padrão, não `::-webkit-scrollbar`.** Manter as duas em paralelo criaria duas
fontes de verdade para a mesma cor, e navegadores que suportam ambas dão precedência às
padrão — a versão webkit viraria código morto divergindo em silêncio. Onde as padrão não
são suportadas, o navegador desenha a barra do sistema operacional, que é utilizável:
degradação, não defeito.

**`scrollbar-gutter: stable` só no documento.** Reserva o espaço da barra mesmo quando a
página não rola, evitando o salto horizontal ao navegar de uma tela curta para uma longa.
Não se aplica a painéis: ali o salto é local, e reservar espaço sempre desperdiçaria
largura numa gaveta que já é estreita.

**Alcance.** Em celular e tablet a barra é transitória e desenhada pelo sistema; estas
regras têm efeito prático no desktop, onde a barra é persistente e o cinza padrão do Chrome
no Windows destoa do tema escuro.

---

## 2. Tabela de Tokens de Superfície — Claro/Escuro

Extensão direta do padrão já existente em `app/globals.css` (`:root` vs. `:root.dark`).

| Token CSS              | Claro                      | Escuro                     | Uso                                                   |
| ---------------------- | -------------------------- | -------------------------- | ----------------------------------------------------- |
| `--background`         | `#ffffff`                  | `#0a0a0a`                  | Já existente — fundo da página                        |
| `--foreground`         | `#171717`                  | `#ededed`                  | Já existente — texto padrão                           |
| `--surface`            | `oklch(1 0 0)` (branco)    | `var(--color-neutral-900)` | Fundo de cards/painéis                                |
| `--surface-muted`      | `var(--color-neutral-50)`  | `var(--color-neutral-800)` | Fundo de seções secundárias, hover de linha de tabela |
| `--border`             | `var(--color-neutral-200)` | `var(--color-neutral-800)` | Borda padrão de inputs/cards                          |
| `--border-strong`      | `var(--color-neutral-300)` | `var(--color-neutral-700)` | Divisores com mais ênfase                             |
| `--primary-foreground` | `#ffffff`                  | `#ffffff`                  | Texto sobre fundo `primary-*`                         |

Implementação: adicionar essas variáveis nos mesmos blocos já existentes em
`app/globals.css` (`:root`, `@media (prefers-color-scheme: dark) :root:not(.light):not(.dark)`,
e `:root.dark`), seguindo exatamente o padrão já usado por `--background`/`--foreground`.

---

## 3. Mapeamento Semântico de Status → Cor

Todo `Badge`/`Tag` de status no sistema **deve** usar esta tabela — não inventar cores
ad-hoc por tela.

| Entidade.campo                                    | Valor        | Cor semântica                                                                    |
| ------------------------------------------------- | ------------ | -------------------------------------------------------------------------------- |
| `voluntario_perfil.status`                        | `pendente`   | `warning`                                                                        |
| `voluntario_perfil.status`                        | `aprovado`   | `success`                                                                        |
| `voluntario_perfil.status`                        | `rejeitado`  | `danger`                                                                         |
| `atividade.status`                                | `aberta`     | `info`                                                                           |
| `atividade.status`                                | `encerrada`  | `neutral`                                                                        |
| `atividade.status`                                | `cancelada`  | `danger`                                                                         |
| `alocacao.status`                                 | `confirmado` | `success`                                                                        |
| `alocacao.status`                                 | `cancelado`  | `danger`                                                                         |
| `saida.tipo`                                      | `avulso`     | `neutral`                                                                        |
| `saida.tipo`                                      | `kit`        | `primary`                                                                        |
| `notificacao_envio.status`                        | `pendente`   | `warning`                                                                        |
| `notificacao_envio.status`                        | `enviado`    | `success`                                                                        |
| `notificacao_envio.status`                        | `falhou`     | `danger`                                                                         |
| Turno com déficit (Kanban, `preenchidas < vagas`) | —            | fundo `danger-50`/borda `danger-400` (claro), `danger-950`/`danger-700` (escuro) |
| Alerta "Estoque Crítico"                          | —            | banner `warning`                                                                 |
| Item com saldo ≤ mínimo (tabela de estoque)       | —            | badge `warning` "Abaixo do mínimo" (`COR_ESTOQUE_ITEM`)                          |
| Lançamento de estoque estornado                   | —            | badge `danger` "Estornado" (`COR_MOVIMENTO`)                                     |
| Alerta "Déficit de Atendimento"                   | —            | banner `danger`                                                                  |
| Alerta "Cadastros Acumulados"                     | —            | banner `info`                                                                    |

---

## 4. Especificação de Componentes (Ark UI)

Convenção geral: cada componente recebe `variant`/`size` como props, nunca classes
Tailwind arbitrárias no ponto de uso — mantém consistência e evita drift visual entre
telas. Todo componente interativo deve expor `focus-visible:ring-2
focus-visible:ring-primary-500 dark:focus-visible:ring-primary-400
focus-visible:ring-offset-2`.

### 4.1. Button / IconButton

- **Base**: elemento nativo `<button>` (Ark UI não expõe um primitivo de botão — é
  wrapper próprio).
- **Variantes**: `primary` (fundo `primary-600`/`primary-500`), `secondary` (fundo
  `surface`, borda `border`), `ghost` (sem fundo/borda, hover `surface-muted`), `danger`
  (fundo `danger-600`).
- **Tamanhos**: `sm` (`h-9`, uso restrito a desktop denso), `md` (`h-11`, padrão),
  `lg` (`h-13`, ações primárias de tela cheia em mobile).
- **Estados**: `disabled` (opacidade 50%, `cursor-not-allowed`), `loading` (spinner
  `lucide-react` `Loader2` com `animate-spin`, texto mantido para não colapsar largura).
- **IconButton**: mesma API, `w-11 h-11` (quadrado), exige `aria-label` obrigatório.

### 4.2. Input / Password / Textarea / NumberInput

- **Input/Textarea**: elemento nativo estilizado (Ark UI não tem primitivo de texto
  simples). `h-11`, `rounded-lg`, borda `border`, foco com anel `primary`.
- **InputMascarado**: `Input` que formata durante a digitação (CPF, telefone, CEP). Recebe `mascara`,
  uma função pura de `identidade/domain/mascaras.ts`, e preserva a posição do cursor.
- **Password**: Ark UI `PasswordInput` (partes `Root`, `Control`, `Input`,
  `VisibilityTrigger`, `Indicator`) — ver §4.2.2.
- **NumberInput**: Ark UI `NumberInput` (partes `Root`, `Input`, `IncrementTrigger`,
  `DecrementTrigger`) — usado em quantidade de estoque (decimal, `min=0`).
  Exibe pt-BR (`1.500`, `2,5`), mas entrega e recebe texto canônico (`1500`, `2.5`),
  seguro para `Number()`.
- **Estado de erro**: borda `danger-500` + `text-danger-600` abaixo do campo (mensagem
  de validação Zod), com `aria-invalid`/`aria-describedby`.
- **Texto de apoio e erro** — ver §4.2.1.

#### 4.2.1. Faixa de mensagem: apoio e erro

Vale para **todos** os campos que usam a moldura compartilhada `Campo` — Input, Textarea,
NumberInput, Select, Combobox e DatePicker.

**Layout**: rótulo → controle → **faixa de mensagem**. O texto de apoio fica **abaixo do
controle**, no mesmo lugar da mensagem de erro — nunca entre o rótulo e o controle.

**Regra de exclusão**: apoio e erro **nunca aparecem juntos**. Havendo erro, ele ocupa a
faixa e o apoio deixa de ser exibido; corrigido o erro, o apoio volta.

| Situação            | O que é exibido na faixa                        |
| ------------------- | ----------------------------------------------- |
| Sem erro, com apoio | Apoio, `text-sm text-neutral-500`               |
| Com erro            | Erro, `text-sm text-danger-600`, `role="alert"` |
| Com erro e apoio    | Somente o erro                                  |

**Por que substituir em vez de empilhar**: o erro é a informação acionável do momento e
perde destaque competindo com a dica; e empilhar mudaria a altura do campo a cada
validação, empurrando o restante do formulário para baixo.

**Consequência em acessibilidade — não opcional**: quando há erro, o apoio some do DOM,
então seu id **precisa sair** do `aria-describedby`. Referenciar elemento inexistente faz o
leitor de tela não anunciar nada no lugar da dica, e o usuário perderia a mensagem de erro
por causa de uma referência quebrada antes dela. A regra está centralizada em `idsCampo`,
que só inclui o id do apoio quando não há erro — nenhum componente de campo repete essa
lógica.

**Onde a faixa é compartilhada sem o `Campo` inteiro**: `CheckboxGroup`, `RadioGroup` e
`Switch` (§4.5) **não** usam a moldura `Campo`, porque ela emite `<label htmlFor>` — e um
grupo de opções não tem um controle único para o rótulo apontar (o correto ali é
`<legend>`/`Ark.Label`). Os três usam o componente `FaixaMensagem`, extraído do `Campo`:
mesma posição, mesmas classes, mesmo `role="alert"`, mesma regra de exclusão. Antes de
016-formularios-rhf-zod cada um reimplementava a faixa por conta própria, sem `apoio` e sem
`aria-invalid`, e a mensagem saía diferente da dos campos de texto na mesma tela.

**Switch**: seu `apoio` continua junto ao rótulo, ao lado do controle — é o correto para
esse padrão. Só o **erro** vai para a faixa abaixo da linha inteira, que é onde ele está em
todos os outros campos; consistência de posição é o que permite encontrá-lo sem procurar.

#### 4.2.2. Password: campo de senha com alternância de visibilidade

Base: Ark UI `PasswordInput`, partes `Root`, `Control`, `Input`, `VisibilityTrigger` e
`Indicator`. **`PasswordInput.Label` não é usada** — quem renderiza rótulo, marcação de
obrigatório e faixa de apoio/erro é a moldura `Campo`, como em todos os outros campos.

| Detalhe            | Regra                                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------------------------ |
| Caixa visual       | É o `Control`, não o `<input>` — o gatilho vive dentro da mesma borda. Anel de foco por `focus-within` |
| Gatilho            | `size-11` (44×44, §1.3) com ícone de 20px (§1.8): `Eye` quando oculto, `EyeOff` quando visível         |
| Posição do gatilho | **Irmão** do input no flex, nunca sobreposto — o texto digitado não tem como passar por baixo          |
| `autoComplete`     | Obrigatório e sem padrão: `current-password` para autenticar, `new-password` para criar ou redefinir   |
| Estado inicial     | Sempre oculto, em qualquer montagem                                                                    |

**Duas correções sobre o que a biblioteca entrega** — as duas são obrigatórias, e nenhuma
falha de forma visível se for removida:

1. **`ids={{ input: id }}` no `Root`.** Sem isso o Ark gera um id próprio e o `htmlFor` do
   `Campo` aponta para um elemento inexistente: o rótulo para de funcionar para clique e
   para leitor de tela.
2. **`tabIndex={0}` e `onKeyDown` no gatilho.** O `@zag-js/password-input` emite
   `tabIndex: -1` e trata apenas `onPointerDown` — sem nenhum manipulador de teclado. Como
   vem, o botão é inalcançável por Tab e inoperável por Enter ou Espaço, contra a §6.
   **Usar `onKeyDown`, nunca `onClick`**: o Zag chama `preventDefault()` no `pointerdown`,
   o que impede o foco mas não o `click` seguinte, e um `onClick` alternaria duas vezes no
   clique de mouse.

O Ark também **não** emite `aria-describedby` — o componente o calcula com `idsCampo()` e o
passa na parte `Input`, igual ao `Input` comum.

**Ao conferir na galeria (§7), testar por teclado.** No mouse tudo parece funcionar mesmo se
a correção nº 2 se perder; a falha só aparece com Tab.

### 4.3. Select

- Ark UI `Select` (`Root`, `Trigger`, `Content`, `Item`, `ItemGroup`, `ClearTrigger`).
- Uso: categoria de item, condição, unidade de medida, tipo de veículo, disponibilidade.
- Trigger com mesma altura/estilo do `Input` (`h-11`, `rounded-lg`) para consistência
  visual entre campos de formulário.
- **Limpar seleção** — ver §4.3.1.

#### 4.3.1. Limpar seleção (Select e Combobox)

**Regra**: o botão de limpar aparece quando o campo **não é obrigatório** e não está
desabilitado. O primitivo já o esconde sozinho enquanto não houver valor selecionado, então
o componente condiciona apenas por obrigatoriedade.

**Por que só em campo opcional.** Num campo obrigatório limpar não tem uso: troca-se a
opção escolhendo outra, e o único efeito de esvaziar seria criar um estado inválido que o
usuário precisaria desfazer. Já nos campos opcionais — os filtros de listagem, com
placeholder "Todos"/"Todas" — sem o botão **não existe caminho de volta** para "sem filtro"
depois da primeira escolha.

| Aspecto          | Definição                                                    |
| ---------------- | ------------------------------------------------------------ |
| Ícone            | `X` (`lucide-react`), `size-4`                               |
| Cor              | `text-neutral-500`, `hover:text-foreground`                  |
| Alvo de toque    | `w-11` × altura do campo — 44px (§1.3), sem exceção          |
| Posição          | Antes do indicador de abertura (chevron), à direita do valor |
| Rótulo acessível | `Limpar seleção` via `translations.clearTriggerLabel`        |

**Rótulo em pt-BR é obrigatório**: o padrão do primitivo é `"Clear value"`, e §6 proíbe
texto em inglês na interface.

**Estrutura**: `Trigger` e `ClearTrigger` são ambos `<button>` e precisam ser **irmãos** —
botão aninhado em botão é HTML inválido. No `Select`, o `Control` recebe `relative` e o
limpar é posicionado por cima, para ficar antes do chevron sem tirá-lo de dentro do
trigger (onde clicar nele abre a lista). No `Combobox`, o `Control` já é uma linha flex e o
limpar entra como irmão do input.

**Limite conhecido**: no `Combobox` com `permitirValorLivre`, texto digitado e ainda não
escolhido não é "valor selecionado" — o botão permanece oculto, e esse texto continua sendo
apagado pelo teclado.

### 4.4. Combobox

- Ark UI `Combobox` (`Root`, `Input`, `Content`, `Item`, `ClearTrigger`).
- Base do `Lookup` (§4.4.1), que é como as telas o usam. Debounce de 200–300ms na digitação
  é responsabilidade do componente.
- **Limpar seleção** — ver §4.3.1.
- **Extensões (021)**, todas opcionais e sem efeito sobre usos que não as passam:
    - `OpcaoCombobox.disabled` — opção exibida, mas não selecionável (atenuada, com o motivo
      na `descricao`).
    - `acaoFim` — ação dentro da borda do campo, à direita (a lupa do Lookup).
    - `rodapeLista` — conteúdo no fim da lista (ex.: "Tentar de novo" após erro de busca).
    - `selectionBehavior="preserve"` + `inputValueExterno={{ texto, versao }}` — o texto do
      input passa a ser de quem usa: só é reescrito quando `versao` muda, e essa escrita não
      dispara busca. Necessário porque, no comportamento padrão do primitivo, mudar o valor
      selecionado reescreve o input a partir das opções carregadas — o que apagava o texto em
      digitação e esvaziava o campo quando o registro escolhido não estava entre as opções.

#### 4.4.1. Lookup (021-componente-lookup)

Campo de referência a um registro de outro cadastro (FK). `src/shared/ui/lookup/lookup.tsx`.

- **Anatomia**: `Combobox` + `IconButton` de lupa ("Pesquisar {rótulo}", com tooltip) dentro
  da borda do campo + diálogo de pesquisa (`LookupDialog`: filtro + `Table` paginada no
  servidor).
- **Dois caminhos para a mesma seleção**:
    - **Digitação**: a partir de 2 caracteres, até 5 sugestões do servidor, com linha
      secundária de detalhe (ex.: categoria · saldo). Abaixo de 2 caracteres, a lista diz
      "Digite ao menos 2 caracteres." sem consultar o servidor.
    - **Pesquisa**: o diálogo abre com o foco no filtro. Mudar o filtro volta à página 1.
      Clique, Enter ou Espaço numa linha seleciona e fecha. Fechar sem escolher não altera nada.
- **Valor**: o campo do formulário guarda só o identificador. A descrição exibida vem de
  quem usa, pela prop `descricao`. Em edição, ela vem do dado já carregado, sem nova seleção.
- **Digitar com algo selecionado desfaz a seleção** e mantém o texto em tela. Sem o modo valor
  livre, texto que não virou seleção é descartado ao sair do campo, e a validação de
  obrigatório cuida do envio.
- **Modo valor livre** (`permitirValorLivre` + `onTextoLivre`): o texto digitado é um valor
  válido. A Entrada e a composição de kit (022) usam, para o nome de item novo.
- **Vínculo por nome idêntico** (`vincularIdentico`, só com valor livre — 022): ao sair do
  campo sem seleção, se exatamente um registro das sugestões carregadas para o texto atual é
  "idêntico" a ele (critério de quem usa; no kit, nome sem acento/caixa), ele é selecionado.
  Ir para a lista, para a lupa ou para o diálogo não conta como sair. Zero ou mais de um
  idêntico: nada acontece (o servidor decide ao salvar). Usado só no kit.
- **Item novo em formulário com linhas** (022): os campos do cadastro novo aparecem logo
  abaixo da linha, num `<fieldset>` com borda e `<legend>` "Item novo", só enquanto a linha
  é item novo — sem diálogo secundário.
- **Indisponíveis** (`motivoIndisponivel`): o registro aparece, com o motivo em texto ("Sem
  saldo", "Sem receita"), mas não é selecionável — nas sugestões e na tabela, onde ganha a
  coluna "Situação". A regra é do **uso**, não da fonte.
- **Fonte** (`FonteLookup<T>`): declarada pelo módulo dono dos dados (ex.:
  `src/modules/estoque/presentation/lookups/fontes.ts`) — ações de sugestão e de página,
  `idDe`, `descricaoDe`, `detalheDe`, colunas e título da pesquisa. O componente não importa
  nada de módulo.
- **Estados**: carregando (spinner no campo; tabela atenuada na troca de página), vazio,
  erro com "Tentar de novo" — todos em pt-BR.
- **Limpar**: campo opcional mostra o botão de limpar; campo obrigatório limpa apagando o
  texto (§4.3.1).
- **Cache no cliente**: sugestões e páginas ficam sob `['lookup', …]`. Toda escrita que muda
  saldo ou cadastro invalida `RAIZ_LOOKUP`.

### 4.5. CheckboxGroup / RadioGroup / Switch

- Ark UI `CheckboxGroup`, `RadioGroup`, `Switch`.
- **CheckboxGroup**: habilidades específicas no formulário de candidatura (múltipla
  escolha).
- **RadioGroup**: tipo de veículo, condição do item (quando exibido como opções curtas).
- Os três aceitam `apoio`, `erro` e `obrigatorio`, com a faixa de mensagem de §4.2.1, e
  encaminham `ref` para o foco no primeiro erro (§4.17).
- **Switch**: booleanos (veículo próprio, perecível). O `ThemeToggle` atual
  (`src/shared/ui/theme/theme-toggle.tsx`) usa um `<button role="switch">` custom com
  emoji — ao construir o `Switch` do design system, avaliar migrar o toggle de tema para
  reutilizá-lo (não obrigatório nesta etapa, apenas nota para consistência futura).

### 4.6. DatePicker

- Ark UI `DatePicker`.
- Uso: data de nascimento (validação de maioridade no domínio), data de validade (bloqueio
  de data passada quando `perecivel = true`).
- Locale `pt-BR`, formato de exibição `dd/mm/aaaa`.

### 4.7. Dialog / Drawer

- Ark UI `Dialog` — confirmações destrutivas (rejeitar candidatura, cancelar alocação),
  detalhe de candidatura na fila de triagem.
- `ConfirmacaoDialog` (`src/shared/ui/confirmacao-dialog/`) — antes de toda ação sem volta ou que
  avisa outras pessoas. O corpo diz o que vai acontecer; os botões são "Voltar" e o verbo da ação.
- Ark UI `Dialog` variante tela-cheia em mobile (`Drawer` = mesmo primitivo `Dialog` com
  posicionamento lateral/inferior via CSS) — filtros de listagem em mobile, formulários
  longos que não cabem em modal centralizado.
- `rounded-xl`, `shadow-lg`, overlay `bg-black/50`.
- `focoInicial` (021) define quem recebe o foco ao abrir. Sem ele, o primitivo foca o primeiro
  tabulável (o "Fechar" do cabeçalho), e `autoFocus` no conteúdo é ignorado.

### 4.8. Toast

- `react-toastify` pelo entry point **`unstyled`** — a biblioteca fornece só o comportamento
  (fila, limite de 4, temporizador, pausa, desmontagem); a aparência inteira vem dos tokens
  deste documento. `react-toastify/ReactToastify.css` **não** é importado: traria a paleta
  própria da biblioteca, que teríamos de combater token a token.
- Disparo pelos atalhos em pt-BR `avisar.sucesso` / `.erro` / `.atencao` / `.info`, com
  assinatura `(titulo, descricao?)`. Duração, posição e tom são decisão do design system,
  não da tela — não há opções por chamada.
- Feedback de mutações client-side (ex.: "Saída registrada com sucesso", erros de
  validação de saída de kit). Variantes `success`/`danger`/`warning`/`info` seguem §3.
- Auto-dismiss por tom — sucesso e informação 5s, atenção 6s, erro 8s (ler um erro custa
  mais que registrar um sucesso) —, pausável em hover e em perda de foco da janela.
- Avisos em **coluna**, todos visíveis. Não empilhar colapsado: pilha só expande no hover,
  e mobile não tem hover — em campo os avisos de baixo ficariam inalcançáveis.
- O tema sai das variantes `dark:` do Tailwind, nunca da prop `theme` da biblioteca: assim
  um aviso já aberto acompanha a troca de tema, em CSS puro.
- ⚠️ Três regras em `app/globals.css` sustentam o componente e não podem ser removidas:
  os keyframes de entrada/saída e — principalmente — a animação da barra de progresso, que
  **é** o cronômetro do auto-dismiss (a biblioteca fecha o aviso no `animationend` dela).

### 4.9. Tabs / Accordion

- Ark UI `Tabs` — navegação dentro de telas com múltiplas visões (ex.: Relatórios:
  Inventário vs. Histórico de Saídas).
- Ark UI `Accordion` — detalhes expansíveis em mobile (ex.: detalhe de turno dentro de um
  card de atividade, quando o Kanban colapsa para lista em telas pequenas).

### 4.10. Tooltip / Popover / Menu

- Ark UI `Tooltip` — texto de apoio em ícones sem label visível.
- Ark UI `Popover` — painéis contextuais leves (ex.: detalhes rápidos de saldo de um
  item).
- Ark UI `Menu` — ações contextuais em linha de tabela/card (Aprovar, Rejeitar, Editar,
  Cancelar).

#### Tooltip: os dois papéis (015-tooltip-acoes-icone)

Todo controle de ação representado **apenas por ícone** recebe tooltip; controle com texto
visível **não** recebe (seria repetir a mesma informação duas vezes).

O primitivo escreve `aria-describedby` no gatilho. Como o `IconButton` exige `aria-label`,
passar o mesmo texto aos dois faz o leitor de tela anunciar duas vezes. Daí a distinção:

- **Repetição visual** (padrão): a dica só repete na tela o nome que o controle já tem.
  Não é exposta a leitores de tela. É o caso da esmagadora maioria.
- **Descrição** (`descricao`): a dica acrescenta informação que o nome não carrega — na
  prática, o motivo de a ação estar indisponível. Aí ser anunciada é o objetivo.

Com o papel padrão, o texto da dica e o nome acessível saem da **mesma expressão** no
código — nunca de duas strings literais iguais escritas em separado, que divergem com o
tempo.

**A dica nunca é o único canal**: não existe hover em toque, e em celular ela jamais
aparece. Nenhuma informação necessária para concluir uma tarefa pode existir só nela.

#### `inativo` vs. `disabled` no `IconButton`

Um `<button disabled>` não dispara evento de ponteiro nem entra na ordem de foco — regra do
navegador. Logo, **um botão `disabled` não tem como explicar por que está indisponível**.

Para esse caso existe `inativo`: mesma aparência esmaecida, mas focável e sensível ao
ponteiro, com o clique bloqueado dentro do componente (`aria-disabled` é informação para
tecnologia assistiva e não impede nada por si).

Use `inativo` **somente** acompanhado de um `Tooltip descricao` com o motivo — sem ele,
produz apenas um controle focável que não faz nada, pior que `disabled`. Para
indisponibilidade sem explicação e para estados transitórios (`loading`), continue usando
`disabled`.

#### Cobertura

**Todo** controle só-ícone tem dica, inclusive os internos dos primitivos: fechar
diálogo/gaveta/popover/aviso, setas de paginação, aumentar/diminuir do campo numérico,
abrir calendário e navegação de meses, revelar senha, limpar seleção. Quem cria um controle
só-ícone novo acrescenta a dica junto.

#### Cuidado ao envolver o gatilho de um primitivo Ark

O `Tooltip` usa `asChild`, e a fusão de props do Ark faz **o último vencer** para o `id`.
Ao envolver um gatilho que o próprio primitivo localiza por `id`, o id do tooltip
sobrescreve o do primitivo e quebra comportamento silenciosamente — clique-fora, restauração
de foco, auto-repetir.

Onde isso vale, o id é **fixado dos dois lados**: `ids={{ ... }}` na `Root` e o mesmo `id`
no elemento. Já está feito em `date-picker` (trigger), `select` e `combobox` (clearTrigger)
e `number-input` (increment/decrementTrigger). O tooltip não se prejudica: ele encontra o
próprio gatilho por atributo (`data-part="trigger"`) quando o id não bate.

#### Camada

A dica fica na camada `dica` (110), acima de tudo — inclusive dos avisos (100), que também
têm botão de fechar com dica. É seguro porque o conteúdo da dica não recebe ponteiro.

### 4.11. Avatar / Badge

- Ark UI `Avatar` — foto/iniciais do usuário (header, listagem de voluntários).
- **Badge/Tag**: componente próprio (Ark UI não tem primitivo de badge — é só estilo),
  `rounded-full`, `text-xs font-medium`, cores conforme §3 (`bg-{cor}-100 text-{cor}-800`
  no claro, `bg-{cor}-950 text-{cor}-300` no escuro).

### 4.12. Progress / StatCard

- Ark UI `Progress`/`ProgressCircle` — indicador visual de "Kits Possíveis" vs. "Kits
  Necessários" (percentual de capacidade atendida).
- **StatCard** (componente próprio, sem primitivo Ark): card com label + valor grande +
  variação/ícone, usado nos indicadores do dashboard (BR-INT-02). Fundo `surface`, borda
  `border`, `rounded-xl`, `shadow-sm`.

### 4.13. Pagination / Table

- Ark UI `Pagination` — paginação **sempre server-side** (NFR §2.1), nunca client-side.
- **Table**: wrapper de apresentação sobre TanStack Table headless (não um primitivo Ark).
  Densidade **confortável**: linha com altura mínima efetiva de `h-12` (48px,
  `py-3`), cabeçalho `text-xs font-semibold uppercase text-neutral-500`, linha com hover
  `bg-surface-muted`, linha clicável quando aplicável mantém o touch target de 44px em
  cada célula de ação.
- **Celular**: abaixo de `md` cada linha vira um cartão, com a primeira coluna como título e o
  cabeçalho ao lado dos demais valores. Não há rolagem lateral.
- **Linha acionável (021)**: com `onLinhaClick`, cada linha é focável (`tabIndex=0`), ativa
  com Enter/Espaço e mostra anel de foco — clicar na linha nunca depende só do mouse.
  `linhaDesabilitada` torna uma linha visível, mas inerte (`aria-disabled`, atenuada, fora da
  ordem de foco). O motivo vai numa coluna de texto, não só no visual.
- **Paginação fora da URL**: tabelas dentro de diálogo usam `useListagemLocal`
  (`src/shared/query`), com o mesmo contrato de `useListagemPaginada`, mas com página em
  estado local.

### 4.14. Alert / Banner

- Componente próprio (sem primitivo Ark equivalente): faixa full-width ou card de
  destaque, ícone + título + descrição, cores conforme §3. Usado para os três alertas de
  coordenador (`cadastros_acumulados`, `estoque_critico`, `deficit_atendimento`) e para o
  broadcast de urgência.

### 4.15. Skeleton

- Componente próprio: bloco `bg-neutral-200 dark:bg-neutral-800 animate-pulse
rounded-lg`. Usado em listagens/dashboard durante carregamento (Suspense boundaries dos
  Server Components).

### 4.16. KanbanCard / KanbanColumn

- **Sem primitivo Ark equivalente** — construído do zero sobre HTML semântico
  (`<section>`/`<ul>`), sem drag-and-drop (não requerido pelo BRD).
- `KanbanColumn`: uma por `atividade`, cabeçalho com título + contagem de turnos.
- `KanbanCard`: um por `turno`, mostra horário, vagas preenchidas/total; em atividade aberta, aplica o
  destaque de déficit definido em §3 quando `preenchidas < vagas`.
- Em `md-`: colunas empilhadas verticalmente (lista); em `md+`: colunas lado a lado com
  scroll horizontal ou grid fixo, conforme espaço.
- **Painel de escala de uma atividade** (019-cards-escala-atividade): sem `KanbanColumn`.
  Cada `KanbanCard` fica sozinho numa grade
  `repeat(auto-fill, minmax(min(100%, 18rem), 1fr))` com `items-start`. Os cards ficam lado a
  lado com a mesma largura, quebram de linha quando não cabem e, no celular, ficam um por
  linha. `auto-fill` (e não `auto-fit`) evita que um turno único estique na largura toda. A
  `KanbanColumn` segue para agrupar turnos por atividade.

---

### 4.17. Formulário: o padrão único (016-formularios-rhf-zod)

Vale para **todo** formulário da aplicação, existente ou novo. Seguindo estas quatro peças,
os requisitos de validação estão atendidos sem nenhuma decisão adicional.

#### As peças

| Peça                     | Onde                              | Papel                                                                       |
| ------------------------ | --------------------------------- | --------------------------------------------------------------------------- |
| `Formulario`             | `src/shared/ui/formulario`        | O `<form>`, sempre com `noValidate`                                         |
| `useFormulario(esquema)` | `src/shared/formulario`           | `useForm` com a configuração fixa do padrão                                 |
| Construtores de campo    | `src/shared/formulario/campos.ts` | `textoObrigatorio`, `email`, `senha`, `selecaoObrigatoria`, `listaNaoVazia` |
| `aplicarErrosDoServidor` | `src/shared/formulario`           | Recusa do servidor → campo certo, ou aviso geral                            |

#### Regras

1. **Nenhum `<form>` cru.** Use `Formulario`. Há regra de ESLint (`no-restricted-syntax`)
   que transforma o desvio em erro de lint — a conformidade é estrutural, não disciplinar.
2. **Validação nativa do navegador desligada**, sempre. É o que o `noValidate` do
   `Formulario` garante. O react-hook-form é a única autoridade no cliente.
3. **As regras moram no esquema Zod**, uma vez por formulário — inclusive as condicionais
   (`.superRefine()` com `path` no campo dependente), nunca espalhadas por manipulador de
   evento. Ao desligar a condição, limpe o erro do campo dependente com `clearErrors`: o
   campo sai da tela, e uma mensagem órfã bloquearia o envio sem nada visível para corrigir.
4. **Toda mensagem em pt-BR, no esquema, nunca no JSX.** Declare o texto também no _tipo_
   (`z.string({ error })`, o que os construtores já fazem): com o campo `undefined` — o
   formulário enviado vazio, o caso mais comum — o `.min()` sequer roda e a mensagem cairia
   no locale.
5. **Erro abaixo do controle**, via prop `erro` do componente de campo. Nenhum componente
   reimplementa a faixa (§4.2.1).
6. **`ref={field.ref}` em todo `Controller`.** Sem isso o `shouldFocusError` não tem o que
   focar, e um erro abaixo da dobra fica invisível para quem acabou de enviar.
7. **Erro do servidor por `aplicarErrosDoServidor`**, nunca por laço manual de `setError`.
   Mensagem de campo que o formulário não conhece sobe para o aviso geral — descartá-la
   produziria envio recusado sem explicação alguma na tela.

#### Comportamento fixado por `useFormulario`

| Opção              | Valor        | Por quê                                                             |
| ------------------ | ------------ | ------------------------------------------------------------------- |
| `mode`             | `'onSubmit'` | Não marca erro antes da primeira tentativa — não pune quem preenche |
| `reValidateMode`   | `'onChange'` | Depois do envio, a mensagem some sozinha ao corrigir                |
| `shouldFocusError` | `true`       | Foco no primeiro campo com erro                                     |

Não são parametrizáveis: é o que torna o comportamento igual entre formulários. Divergir
exige decisão documentada, não um parâmetro a mais.

#### Exemplo mínimo

```tsx
const esquema = z.object({
    nome: textoObrigatorio('Informe o nome.'),
    papel: selecaoObrigatoria(ROLES, 'Selecione o papel.')
})

const {
    register,
    control,
    handleSubmit,
    formState: { errors, isSubmitting }
} = useFormulario(esquema)

;<Formulario onSubmit={handleSubmit(enviar)} className="flex flex-col gap-4">
    <Input id="nome" label="Nome" obrigatorio erro={errors.nome?.message} {...register('nome')} />
    <Controller
        control={control}
        name="papel"
        render={({ field }) => (
            <Select ref={field.ref} id="papel" label="Papel" obrigatorio opcoes={OPCOES} erro={errors.papel?.message} />
        )}
    />
    <Button type="submit" loading={isSubmitting}>
        Salvar
    </Button>
</Formulario>
```

#### O que **não** muda

A validação do cliente é experiência de uso, não segurança. As Server Actions continuam
validando toda entrada de forma independente, e regra de negócio (dígito verificador de CPF,
maioridade) permanece no `domain/` — o cliente valida forma, o servidor decide.

---

## 5. Convenção de Organização de Arquivos

```
src/shared/ui/
  button/button.tsx
  icon-button/icon-button.tsx
  input/input.tsx
  password/password.tsx
  textarea/textarea.tsx
  number-input/number-input.tsx
  select/select.tsx
  combobox/combobox.tsx
  checkbox-group/checkbox-group.tsx
  radio-group/radio-group.tsx
  switch/switch.tsx
  date-picker/date-picker.tsx
  dialog/dialog.tsx
  drawer/drawer.tsx
  toast/toast.tsx
  tabs/tabs.tsx
  accordion/accordion.tsx
  tooltip/tooltip.tsx
  popover/popover.tsx
  menu/menu.tsx
  avatar/avatar.tsx
  badge/badge.tsx
  progress/progress.tsx
  stat-card/stat-card.tsx
  pagination/pagination.tsx
  table/table.tsx
  alert/alert.tsx
  skeleton/skeleton.tsx
  kanban/kanban-card.tsx
  kanban/kanban-column.tsx
  theme/                      # já existe (theme-provider.tsx, theme-toggle.tsx)
```

Um componente por pasta (padrão já usado em `src/shared/ui/theme/`); cada pasta pode ter
um `index.ts` de barrel se o componente crescer em múltiplos arquivos (ex.: partes
compostas de `select/`).

**Telas importam do arquivo do componente**, nunca do barrel `src/shared/ui/index.ts`
(ex.: `import { Button } from '@/src/shared/ui/button/button'`). O barrel importado de uma
página ou layout faz o bundler tratar todo Client Component reexportado como parte daquele
segmento — com ele na fronteira `not-found` raiz, select, combobox, date-picker, menu e a
tabela iam para o bundle de toda rota, inclusive `/login`. A regra `no-restricted-imports`
do `eslint.config.mjs` impede a regressão. O `index.ts` continua como índice do que o design
system oferece. Continua valendo que telas não importam `@ark-ui/react` diretamente.

---

## 6. Diretrizes de Acessibilidade e Responsividade

- **Foco visível obrigatório** em todo elemento interativo (`focus-visible:ring-2
ring-primary-500`/`ring-primary-400` no escuro) — nunca `outline-none` sem substituto.
- **Contraste mínimo AA** (4.5:1 para texto normal, 3:1 para texto grande/ícones) —
  garantido pela escolha de tons por função na §1.6; não usar `primary-400`/`primary-300`
  como fundo de texto no claro (contraste insuficiente sobre branco).
- **Touch target 44px** (§1.3) em todo controle, sem exceção em telas mobile.
- **Mobile-first**: toda tela é desenhada primeiro para a largura base, depois
  progressivamente aprimorada com `md:`/`lg:` — nunca o inverso.
- **pt-BR**: todo texto de interface, mensagem de erro e rótulo de componente em
  português brasileiro (herdado do NFR §2.2) — nenhum componente deve conter texto em
  inglês hardcoded (usar props de conteúdo, nunca texto fixo no componente base).
- **Teste manual obrigatório** de cada componente em claro e escuro antes de ser
  considerado pronto — a alternância de tema já está implementada
  (`src/shared/ui/theme/theme-provider.tsx`) e deve ser usada durante o desenvolvimento.

---

## 7. Checklist de Implementação

1. Adicionar `lucide-react` a `package.json`.
2. Aplicar os tokens da §1.1 e §2 em `app/globals.css` (extensão do `@theme inline` e dos
   blocos `:root`/`:root.dark` já existentes).
3. Implementar componentes primitivos de formulário primeiro (Button, Input, Select,
   Checkbox/Radio/Switch, NumberInput), depois os de overlay (Dialog, Drawer, Toast,
   Popover, Menu, Tooltip), depois os de exibição de dados (Badge, Avatar, Table,
   Pagination, Progress, StatCard, Alert, Skeleton), e por último os compostos
   específicos de domínio (Combobox de item, KanbanCard/KanbanColumn).
4. Validar cada componente novo em claro/escuro e em pelo menos duas larguras
   (mobile ~375px, desktop ~1280px) antes de integrá-lo a uma tela de negócio.
5. Ao construir uma tela, mapear cada status de domínio ao `Badge` correspondente usando
   exclusivamente a tabela da §3 — nunca cores ad-hoc.
