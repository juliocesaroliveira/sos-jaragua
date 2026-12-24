# ANALISE_UX_FLUXOS.md — Análise de telas, fluxos e bugs

Data: 2026-12-24 · Código analisado: `295b003` · Site: https://sos-jaragua.vercel.app/

Este documento lista o que foi encontrado em `295b003`, para você escolher o que corrigir.

**Situação:** B-01, B-02 e a validação do destino em B-07 foram corrigidos no PR #20. B-03, B-05, B-08, B-13, B-16, B-18, e a contagem na convocação (F-04) foram corrigidos no PR #21. As confirmações de F-01, B-06, B-19 e, em F-03, o padrão "Outros" e o saldo na saída avulsa foram corrigidos no PR #22; o estorno (lote 7) continua aberto. B-04 e, em F-02 e F-03, o reenvio preenchido, as máscaras, o link para "Minhas atividades" e a edição de atividade e de item foram corrigidos no PR #23; preencher o bairro pelo CEP continua aberto, porque depende de um serviço externo. B-09, B-14, B-15 e, em B-10, o aviso a quem entra depois do último lembrete foram corrigidos no PR #24; mais de um envio de lembrete por dia continua dependendo do plano da Vercel. No PR #25 (lote 6) foram corrigidos B-11, B-12, B-17 e B-20; buscas em Voluntários, Estoque, Usuários e na escala; filtros "abaixo do mínimo" e situação da atividade; datas e ordem das atividades; tabelas em cartões e Saída empilhada no celular; avisos clicáveis; desistência em "Minhas atividades"; e os itens de acessibilidade. Escalar a equipe interna sem cadastro de voluntário (F-02) entrou no PR #32. Os ajustes que restavam estão na branch `fix/ajustes-restantes`: `2.5` digitado com ponto vale 2,5; a saída por kit mostra quantos kits o saldo monta; turno de atividade cancelada não bloqueia a inscrição própria; quem já foi aprovado não volta para a fila reenviando com outro CPF; e o plural correto em fardos, caixas e na Zona de risco. O estorno de entrada, saída e descarte (lote 7, F-01) entrou no PR #26, com especificação em `specs/027-estorno-estoque`. As descrições abaixo mostram o estado anterior. Desativar e reativar conta, a proteção do último administrador e os demais itens de B-07 (mensagens do login, destino preservado na recusa do login social e "Esqueci minha senha") entraram no PR #27; o envio do link depende do e-mail transacional (`PENDENCIAS.md` §3). As pendências nos cards do Início e o atalho do gargalo para a entrada, com a quantidade que falta de cada item (F-04), entraram no PR #28. O retorno nos downloads de relatório, o nome "Zona de risco", os grupos recolhíveis no menu e o nome do sistema em uma linha no celular entraram no PR #29. Na conferência do PR #29 apareceu mais um erro: "Item removido", registro interno da Zona de risco, constava como item em falta no estoque crítico, no inventário, na planilha de contingência e nos alertas; corrigido no PR #30. O histórico de notificações, com filtros de não lidas e de assunto, entrou no PR #31.

## Como ler

- **Verificação:** `site` = visto em produção; `site + código` = visto e com a causa localizada; `código` = só pela leitura, não reproduzido.
- **Prioridade:** P0 = corrompe dado ou quebra tela; P1 = engana alguém ou trava um fluxo; P2 = atrito relevante; P3 = refinamento.
- **Esforço:** P (até meio dia de uma pessoa), M (1 a 3 dias), G (mais que isso). São estimativas aproximadas.
- **Caminhos:** `(staff)/` abrevia `app/(interno)/(staff)/`; `(interno)/` abrevia `app/(interno)/`; `voluntariado/`, `estoque/`, `notificacoes/` e `logistica/` como início de caminho de `application`, `domain` ou `presentation` ficam em `src/modules/`.

### Limites desta análise

- A sessão usada era de **administrador**. Os outros perfis foram analisados só pelo código.
- Nenhum formulário foi enviado. Gravações, e-mail, WhatsApp e lembretes **não foram exercitados**.
- A tela de login não foi vista (exigiria sair da sessão).
- O celular foi visto em 390–420 px em parte das telas: Estoque, Saída, Painel, Atividades, Crise, Kits, Atividades abertas, Voluntários e Inventário. Não houve teste em aparelho real nem com leitor de tela; a conferência de teclado foi pontual, e o contraste não foi medido.
- Checagens locais: `tsc --noEmit` sem erros e 861 testes unitários passando. Nenhum deles cobre os bugs P0 abaixo.

## Resumo

| ID   | Achado                                                                             | Prioridade | Esforço | Verificação   |
| ---- | ---------------------------------------------------------------------------------- | ---------- | ------- | ------------- |
| B-01 | Quantidades a partir de 1.000 são lidas como 1; decimais com vírgula são recusados | **P0**     | P/M     | site + código |
| B-02 | Endereço inexistente mostra tela de erro em inglês                                 | **P0**     | P       | site + código |
| B-03 | Candidato rejeitado nunca é avisado, mas a tela diz que foi                        | **P1**     | P       | código        |
| B-04 | Voluntário aprovado não consegue atualizar o próprio cadastro                      | **P1**     | M       | site + código |
| B-05 | Reabrir atividade cancelada não avisa quem foi dispensado                          | **P1**     | P       | código        |
| B-06 | Escala manual aceita conflito de horário e turno passado                           | **P1**     | M       | código        |
| B-07 | Parâmetro de retorno do login não é validado                                       | **P1**     | P       | código        |
| B-08 | "Minhas atividades" lista turnos antigos primeiro                                  | **P1**     | P       | código        |
| B-09 | Alerta de estoque crítico pode ser silenciado por outro item                       | **P1**     | M       | código        |
| B-10 | Lembrete de turno pode não sair                                                    | **P1**     | M       | código        |
| F-01 | Ações de alto impacto sem confirmação e sem desfazer                               | **P1**     | M       | código        |

## 1. Bugs

### B-01 — Quantidades numéricas são gravadas erradas (P0)

**O que acontece.** O campo numérico formata o valor em pt-BR ao perder o foco, e as telas convertem esse texto com `Number()`, que lê o ponto como decimal.

Reproduzido em `/estoque/entrada`, lendo o valor guardado no formulário, sem enviar:

| Digitado               | O campo mostra | `Number()` que a tela enviaria |
| ---------------------- | -------------- | ------------------------------ |
| `1500`                 | 1.500          | **1,5**                        |
| `999` + seta para cima | 1.000          | **1**                          |
| `2,5`                  | 2,5            | inválido (recusado)            |

Digitar `2.5` com ponto mostra **25** no campo.

**Impacto.** Uma doação de 1.500 unidades entraria como 1,5, com mensagem de sucesso. Isso distorce saldo, kits possíveis e alertas. Em "kg" e "litro", quem digita com vírgula recebe "A quantidade deve ser maior que zero", que não explica o problema.

| Tela            | Onde                                               | Efeito                                                      |
| --------------- | -------------------------------------------------- | ----------------------------------------------------------- |
| Entrada         | `(staff)/estoque/entrada/entrada-form.tsx:156`     | grava errado                                                |
| Saída           | `(staff)/estoque/saida/saida-form.tsx:126`         | baixa errada                                                |
| Descarte        | `(staff)/estoque/descarte/descarte-form.tsx:69,99` | a checagem de saldo também erra                             |
| Receita do kit  | `(staff)/estoque/kits/gestao-kits.tsx:229,237`     | receita errada                                              |
| Crise           | `(staff)/crise/gestao-crise.tsx:42,84-85`          | 1.000 famílias viram 1; 1.500 é recusado como "não inteiro" |
| Métrica por kit | `(staff)/crise/gestao-crise.tsx:200`               | proporção errada                                            |
| Estoque mínimo  | `(staff)/estoque/campo-estoque-minimo.ts:17`       | aceita vírgula, mas 1.500 vira 1,5                          |

**Caso inverso, ao editar.** Kit (`gestao-kits.tsx:200`), métrica (`gestao-crise.tsx:285`) e estoque mínimo (`estoque-minimo-dialog.tsx:53`) preenchem o campo com `String(2.5)`. O leitor pt-BR interpreta "2.5" como 25. Verificação: código.

**Sugestão.** Corrigir em um lugar só: o `NumberInput` passa a entregar e receber número (a biblioteca já fornece `valueAsNumber`), ou um texto canônico com ponto decimal. Cobrir com teste 1.000, 1.500, 2,5 e a edição de 2,5.

**Antes de confiar nos dados atuais:** revisar entradas, saídas, receitas e histórico da crise em busca de valores como 1, 1,5 ou 12 onde se esperava milhar.

### B-02 — Endereço inexistente quebra em inglês (P0)

Com sessão ativa, qualquer endereço desconhecido mostra "This page couldn't load", sem menu. Reproduzido em dois endereços.

**Causa provável, pelo código:** `app/not-found.tsx` monta o `ShellAutenticado`, que inclui o sino. O sino usa `useQueryClient` (`src/modules/notificacoes/presentation/client/use-notificacoes.ts:51`), mas o `QueryProvider` só existe em `app/(interno)/layout.tsx`.

**Sugestão.** Envolver o shell com `QueryProvider` também no 404 ou mover o provider para dentro de `ShellAutenticado`. Também não existem `error.tsx` nem `global-error.tsx` em `app/`: qualquer erro de tela cai nesse mesmo texto em inglês. Criar os dois em pt-BR.

### B-03 — Rejeição sem aviso (P1)

- `voluntariado/application/use-cases/rejeitar-candidatura.ts:26` não recebe serviço de notificação; o de aprovação recebe (`aprovar-candidatura.ts:34`).
- A equipe lê "foi notificado do motivo" (`(staff)/cadastros-pendentes/fila-triagem.tsx:91`) e "O motivo é enviado a…" (`:256`).
- O candidato leu que seria avisado por e-mail e pelo sino (`(interno)/voluntariado/candidatura/candidatura-form.tsx:170`).

**Sugestão.** Enviar o aviso com o motivo e um link para corrigir. O BRD só prevê mensagem de aprovação, então o texto precisa de aval do negócio.

### B-04 — Voluntário aprovado não atualiza o cadastro (P1)

`(interno)/conta/notificacoes/page.tsx:78` manda "Atualizar meu cadastro", mas o destino só mostra "Você já é voluntário" (visto no site). Telefone, bairro, disponibilidade, veículo e habilidades ficam congelados. Quem tem telefone fixo não consegue ativar o WhatsApp.

**Sugestão.** Edição em "Meus dados" para telefone, endereço, disponibilidade, veículo e habilidades, sem nova triagem. Nome, CPF e nascimento continuam travados.

### B-05 — Reabertura silenciosa (P1)

`voluntariado/application/use-cases/gerir-atividade.ts:155` só avisa no cancelamento. As pessoas recebem "Você não precisa comparecer" (`:174`), mas continuam confirmadas. Se a atividade é reaberta, a escala parece cheia e ninguém sabe que voltou.

**Sugestão.** Avisar na reabertura e pedir nova confirmação, ou cancelar as escalas junto com a atividade.

### B-06 — Escala manual sem as regras da inscrição (P1)

A inscrição própria recusa conflito de horário e turno iniciado (`voluntariado/domain/inscricao.ts`). A escala feita pela equipe (`voluntariado/application/use-cases/alocar-voluntario.ts:39`) não verifica nenhum dos dois.

**Sugestão.** Bloquear turno encerrado e **avisar**, com opção de prosseguir, em caso de conflito. Exceder vagas é decisão registrada no `DESIGN.md` e não é defeito.

### B-07 — Retorno do login sem validação (P1)

`app/(publico)/login/login-form.tsx:77` usa `?redirecionar=` direto em `router.push`. Um link forjado provavelmente leva a pessoa a outro site logo após entrar, útil para golpe. Não testei.

**Sugestão.** Aceitar somente caminhos internos (começam com `/`, sem `//` nem `/\`).

Na mesma tela: qualquer falha, inclusive de rede ou limite de tentativas, aparece como "E-mail ou senha incorretos."; a volta do login social com erro perde o destino; e não há "Esqueci minha senha".

### B-08 — Turnos passados primeiro (P1)

`voluntariado/presentation/queries/atividades.ts:187-204` não filtra turnos encerrados e ordena do mais antigo para o mais novo. A tela promete "do mais próximo ao mais distante". Com o tempo, o próximo turno vai parar no fim da lista.

**Sugestão.** Separar "Próximos" e "Histórico".

### B-09 — Alerta crítico silenciado (P1)

`notificacoes/application/use-cases/alertas-coordenador.ts:45-60` compara só o tipo do alerta em 12 h. Se o arroz gera alerta às 8h e a água acaba às 9h, a água não alerta.

O déficit de atendimento vai para coordenador e administrador (`:40`), enquanto o BRD §6 o destina à **Defesa Civil**, dona de `/crise`.

**Sugestão.** Considerar o conjunto de itens na repetição e incluir `membro_defesa_civil` no alerta de déficit.

### B-10 — Lembrete de turno com lacunas (P1)

O envio roda uma vez por dia, às 9h de Brasília (`vercel.json:6`). Quem se inscreve às 10h para um turno às 14h não recebe lembrete. O registro de "enviado" é gravado antes do envio (`app/api/cron/lembrete-turno/route.ts:79`), então uma falha não é repetida (escolha registrada no código para evitar avisos em dobro).

O aviso diário é decisão documentada; a lacuna está em quem entra depois dele. **Sugestão:** mostrar o horário na confirmação da inscrição e, se o plano da Vercel permitir, rodar mais vezes ao dia.

### Bugs menores

| ID   | Achado                                                                                                                  | Onde                                                          | Prior. | Esf. | Verificação   |
| ---- | ----------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | ------ | ---- | ------------- |
| B-11 | Depois das 21h, item que vence hoje é recusado como vencido (servidor em UTC)                                           | `estoque/domain/entrada.ts:79`                                | P2     | P    | código        |
| B-12 | "Meus dados" sem ícone no menu e na home: falta `User` no mapa. `NomeIcone` é `string`, por isso o TypeScript não acusa | `src/shared/ui/shell/icones.ts`                               | P3     | P    | site + código |
| B-13 | Atividade cancelada mostra "faltam 10" em vermelho, na lista e na escala                                                | `(staff)/atividades/gestao-atividades.tsx:180`                | P2     | P    | site + código |
| B-14 | Total de kits soma tipos diferentes; sobra de um esconde falta de outro, e componentes compartilhados contam duas vezes | `logistica/application/use-cases/projetar-demanda.ts:96-97`   | P2     | M    | código        |
| B-15 | "Por pessoa desabrigada" usa o total de pessoas **afetadas**                                                            | `logistica/domain/projecao.ts:13,41`                          | P2     | P/M  | site + código |
| B-16 | Convocação aceita texto longo e o servidor recusa com "Informe título e mensagem" (limites 120 e 2.000)                 | `notificacoes/presentation/actions/notificacoes.ts:48-49`     | P2     | P    | código        |
| B-17 | "Remova os vínculos" ao excluir habilidade: nenhuma tela faz isso                                                       | `(staff)/habilidades/excluir-habilidade-dialog.tsx:100`       | P3     | P    | código        |
| B-18 | Aviso de retirada da escala não diz qual atividade nem horário                                                          | `voluntariado/application/use-cases/alocar-voluntario.ts:143` | P2     | P    | código        |
| B-19 | Aprovar e rejeitar não conferem a situação atual; duas pessoas podem decidir em sequência                               | `aprovar-candidatura.ts`, `rejeitar-candidatura.ts`           | P2     | P    | código        |
| B-20 | Histórico da Danger Zone usa o fuso do navegador                                                                        | `(staff)/admin/danger-zone/historico.tsx:31`                  | P3     | P    | código        |

## 2. Fluxos

### F-01 — Alto impacto sem confirmação nem desfazer (P1, M)

| Ação                                | Onde                                            | Hoje                                          |
| ----------------------------------- | ----------------------------------------------- | --------------------------------------------- |
| Cancelar atividade (avisa todos)    | `gestao-atividades.tsx:213`                     | um clique no menu                             |
| Retirar da escala (avisa a pessoa)  | `(staff)/atividades/[id]/painel-escala.tsx:186` | um clique                                     |
| Aprovar candidatura (muda o perfil) | `fila-triagem.tsx:134`                          | um clique na lista, ao lado de "Rejeitar"     |
| Descarte e saída                    | `descarte-form.tsx`, `saida-form.tsx`           | envio direto, sem resumo                      |
| Atualizar números da crise          | `gestao-crise.tsx:84`                           | sem conferir, por exemplo, famílias > pessoas |

Não encontrei estorno de entrada nem de saída. Um erro de digitação só se compensa com outro lançamento, que suja os relatórios. **Sugestão:** confirmação com resumo e, depois, "Estornar" com motivo e autor.

### F-02 — Candidatura → triagem → escala

| Achado                                                                                                                     | Prior. | Esf. |
| -------------------------------------------------------------------------------------------------------------------------- | ------ | ---- |
| Reenvio após rejeição só traz o nome (e o nascimento, se estiver na conta) (`candidatura-form.tsx:129`)                    | P2     | M    |
| CPF, telefone e CEP sem máscara; CEP não preenche o bairro                                                                 | P2     | P/M  |
| "Acesse Minhas atividades" não é um link (`candidatura-form.tsx:179`)                                                      | P3     | P    |
| Uma ação deixa os botões de toda a fila em carregamento (`fila-triagem.tsx:43`)                                            | P3     | P    |
| Escalar exige escolher um por um, sem busca por nome, e não mostra disponibilidade nem conflito                            | P2     | M    |
| Equipe interna sem cadastro de voluntário não pode ser escalada por outra pessoa                                           | P2     | M    |
| Não há tela para editar atividade; `editarAtividade` existe sem uso (`voluntariado/presentation/actions/atividades.ts:92`) | P2     | M    |

Sem edição, corrigir o local obriga a cancelar, avisar todos e recriar.

### F-03 — Doação → kit → saída

| Achado                                                                                                                                       | Prior. | Esf. |
| -------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ---- |
| Item novo nasce em "Outros" / "Unidade" sem escolha (`entrada-form.tsx:100-101`); no site, "Feijão 5kg" está em Kg e "Feijao 1kg" em Unidade | P2     | P    |
| Não há edição do item (nome, categoria, unidade) para corrigir isso                                                                          | P2     | M    |
| Saída não mostra o saldo após escolher o item; o descarte mostra                                                                             | P2     | P    |
| Estoque sem busca por nome nem filtro "abaixo do mínimo" (o relatório de inventário tem)                                                     | P2     | M    |

### F-04 — Crise → painel → convocação

| Achado                                                                                          | Prior. | Esf. |
| ----------------------------------------------------------------------------------------------- | ------ | ---- |
| Painel mostra o gargalo ("Limitado por Arroz 5kg"), mas não leva à entrada nem diz quanto falta | P2     | M    |
| Convocação com filtro de habilidade não informa quantas pessoas receberão                       | P1     | P    |
| Coordenação vê o painel, mas não acessa `/crise`; é regra do sistema e vale explicar na tela    | P3     | P    |

### F-05 — Notificações

| Achado                                                                                         | Prior. | Esf. |
| ---------------------------------------------------------------------------------------------- | ------ | ---- |
| Clicar no aviso só marca como lido, não abre o assunto (`(interno)/sino-notificacoes.tsx:116`) | P2     | M    |
| O sino traz as 30 mais recentes e não há página de histórico                                   | P3     | M    |
| "Notificações" no menu abre preferências de WhatsApp; melhor "Preferências de aviso"           | P3     | P    |

## 3. Telas

| Tela              | Melhoria                                                                                          | Prior. | Esf. |
| ----------------- | ------------------------------------------------------------------------------------------------- | ------ | ---- |
| Início            | Mostrar pendências nos cards ("3 cadastros aguardando")                                           | P2     | M    |
| Atividades        | Mostrar data dos turnos; filtrar por situação; ordenar pela data, não pela criação                | P2     | M    |
| Escala            | Pôr o filtro de habilidade dentro do diálogo de escalar; ocultá-lo em atividade cancelada         | P3     | P    |
| Minhas atividades | Permitir desistir ali mesmo e levar a "Atividades abertas" quando vazia                           | P2     | P    |
| Voluntários       | Busca por nome, ficha com telefone e disponibilidade (o telefone já é carregado, mas não exibido) | P2     | M    |
| Usuários          | Busca; desativar conta (o campo `ativo` existe); impedir a remoção do último administrador        | P2     | M    |
| Meus dados        | Título "Minha conta" diverge do menu; faltam habilidades, disponibilidade, veículo e saúde        | P3     | P    |
| Relatórios        | Indicar geração e erro nos downloads                                                              | P3     | M    |
| Danger Zone       | Nome em pt-BR ("Zona de risco"); o aviso "Ambiente: PRODUÇÃO" é bom                               | P3     | P    |
| Todas as listas   | Padrão de 5 linhas é curto no computador; sugerir 10 ou 20                                        | P3     | P    |
| Textos            | Trocar "turno(s)" e "kit(s) montável(is)" pelo plural correto                                     | P3     | P    |

### Celular

- **Tabelas cortadas (P2, M):** Voluntários tem 676 px em uma área de 376 px. No Estoque, "Mínimo" e "Ações" ficam fora da tela, sem indicação de rolagem. Sugestão: cartões em telas estreitas.
- **Saída (P2, P):** o campo "Item" fica estreito demais ao lado da quantidade. Sugestão: empilhar.
- Painel, Kits, Atividades e Crise se adaptam bem.

### Acessibilidade

- **Menu "⋮" das atividades sem nome (P2, P):** `gestao-atividades.tsx:198` usa `Button` só com ícone. O leitor de tela anuncia apenas "botão". Trocar por `IconButton`, que exige `aria-label`.
- **Sem "Pular para o conteúdo" (P2, P):** como administrador, são 27 controles antes do conteúdo em cada página.
- **Botão dentro de link (P3, P):** "Abrir escala" (`gestao-atividades.tsx:185`) cria duas paradas de teclado.
- **Menu lateral (P3, P):** em telas baixas, parte de Estoque, Coordenação e Administração fica abaixo da dobra. Sugestão: grupos recolhíveis.
- O foco do teclado é visível e o tema claro não apresentou quebras nas telas vistas.

## 4. Lotes sugeridos

| Lote                          | Conteúdo                                                              | Por quê                                           |
| ----------------------------- | --------------------------------------------------------------------- | ------------------------------------------------- |
| **1. Dados e erros**          | B-01, B-02, B-07                                                      | Dado errado no estoque, tela quebrada e segurança |
| **2. Avisos corretos**        | B-03, B-05, B-08, B-13, B-16, B-18, contagem na convocação            | O sistema para de prometer o que não faz          |
| **3. Proteção contra engano** | F-01 (confirmações), B-06, B-19, padrão "Outros", saldo na saída      | Reduz erro sob pressão                            |
| **4. Cadastro vivo**          | B-04, reenvio preenchido, máscaras, edição de atividade e de item     | Elimina becos sem saída                           |
| **5. Alertas e painel**       | B-09, B-10, B-14, B-15                                                | Depende de decisões da Defesa Civil               |
| **6. Produtividade**          | Buscas, filtros, tabelas no celular, avisos clicáveis, acessibilidade | Ganho diário                                      |
| **7. Estorno**                | Estorno de entrada e saída                                            | Maior; merece especificação própria               |

B-11, B-12, B-17 e B-20 são pequenos e cabem em qualquer lote.

## 5. Decisões necessárias

1. **Rejeição:** o candidato recebe o motivo escrito pela equipe ou um texto padrão?
2. **Reabertura:** quem estava escalado volta confirmado ou precisa confirmar de novo?
3. **Desabrigados:** criar esse número em `/crise` ou renomear a métrica para "pessoa afetada"? _Decidido: criar o número._
4. **Total de kits:** manter a soma geral ou mostrar somente por tipo de kit? _Decidido: somente por tipo de kit._
5. **Dados de teste:** há atividades "[TESTE]" em produção. Podem ser removidas? (`PENDENCIAS.md` §1)
