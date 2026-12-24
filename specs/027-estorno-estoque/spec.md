# Feature Specification: Estorno de Lançamentos de Estoque

**Feature Branch**: `feat/estorno-estoque`

**Created**: 2026-12-24

**Status**: Aprovada em 2026-12-24

**Input**: Lote 7 de `spec/ANALISE_UX_FLUXOS.md` (F-01): "Não encontrei estorno de entrada nem de saída. Um erro de digitação só se compensa com outro lançamento, que suja os relatórios."

## Resumo

Hoje uma entrada, saída ou descarte digitado errado não tem como ser desfeito. Esta feature cria o **estorno**: o lançamento é marcado como estornado, com motivo, autor e data, o saldo volta ao que seria sem ele, e ele sai dos relatórios. Nada é apagado.

Estorna-se o lançamento inteiro. Para corrigir uma quantidade, estorna-se e registra-se de novo.

### Decisões do responsável (2026-12-24)

| #   | Pergunta                    | Decisão                                                                                             |
| --- | --------------------------- | --------------------------------------------------------------------------------------------------- |
| D1  | Quem estorna                | Toda a equipe interna que registra entrada e saída, em qualquer lançamento desses tipos e sem prazo |
| D2  | Efeito nos relatórios       | O estornado sai das contas; continua visível no histórico                                           |
| D3  | O descarte entra no escopo? | Sim                                                                                                 |

### Suposições

- **S1**: o estorno de **descarte** fica com coordenador e administrador, os mesmos que podem registrá-lo. D1 fala de entrada e saída.
- **S2**: o estorno não é reversível. Estornou por engano, registra-se de novo.
- **S3**: ninguém é notificado do estorno. Ele aparece no histórico e na auditoria.

## User Scenarios & Testing

### User Story 1 - Desfazer uma saída digitada errada (Priority: P1)

Alguém da equipe registrou 100 cobertores em vez de 10. Abre "Movimentações", encontra a saída, escolhe "Estornar", informa o motivo e confirma. Os 100 voltam ao saldo, e a pessoa registra a saída certa.

**Acceptance Scenarios**:

1. **Given** uma saída com três itens, **When** ela é estornada, **Then** o saldo dos três volta na mesma operação, ou nenhum volta.
2. **Given** uma saída por kit cuja receita mudou depois, **When** ela é estornada, **Then** voltam as quantidades deduzidas na época, não as da receita atual.
3. **Given** uma saída já estornada, **When** outra pessoa tenta estorná-la, inclusive ao mesmo tempo, **Then** a segunda tentativa é recusada e o saldo muda uma vez só.

### User Story 2 - Desfazer uma entrada digitada errada (Priority: P1)

**Acceptance Scenarios**:

1. **Given** uma entrada de 50 e saldo de 80, **When** ela é estornada, **Then** o saldo passa a 30.
2. **Given** uma entrada de 50 e saldo de 20, porque parte já saiu, **When** alguém tenta estorná-la, **Then** nada é gravado e a mensagem diz o saldo atual e que é preciso estornar antes a saída correspondente.
3. **Given** que o estorno deixa o item abaixo do mínimo, **When** ele é concluído, **Then** o alerta de estoque crítico é avaliado como em uma saída.

### User Story 3 - Desfazer um descarte (Priority: P2)

1. **Given** um coordenador, **When** estorna um descarte, **Then** a quantidade volta ao saldo.
2. **Given** um membro da Defesa Civil, **When** abre o histórico, **Then** vê os descartes sem a ação de estornar, e o servidor recusa a tentativa direta.

### User Story 4 - Consultar o histórico (Priority: P1)

A tela **Movimentações** (`/estoque/movimentacoes`, menu Estoque, toda a equipe interna) lista entradas, saídas e descartes, do mais recente ao mais antigo.

1. **Given** a tela aberta, **Then** cada linha mostra data, tipo, itens com quantidade, destino ou motivo do descarte, e quem registrou.
2. **Given** um lançamento estornado, **Then** ele aparece com o selo "Estornado", o motivo, quem estornou e quando.
3. **Given** os filtros de tipo, nome do item e situação (todos, válidos, estornados), **Then** a lista e a paginação respeitam a combinação.

### Edge Cases

- **Item com a unidade corrigida depois do lançamento**: vale a quantidade numérica gravada, a mesma que compõe o saldo.
- **Estorno da única entrada de um item**: o saldo vai a zero e o item segue no alerta de estoque crítico. Ele não volta a "aguardando primeira entrada".
- **Autor do estorno excluído na Danger Zone**: o lançamento continua estornado, sem o nome; a auditoria preserva a autoria.

## Requirements

- **FR-001**: Estornar uma entrada DEVE subtrair do saldo a quantidade dela; estornar saída ou descarte DEVE somar. Marca e saldo mudam na mesma transação.
- **FR-002**: O estorno de entrada DEVE ser recusado quando deixaria o saldo negativo.
- **FR-003**: Um lançamento só pode ser estornado uma vez, mesmo com tentativas simultâneas.
- **FR-004**: O motivo é obrigatório, de 5 a 300 caracteres.
- **FR-005**: A permissão DEVE ser verificada no servidor, conforme D1 e S1.
- **FR-006**: Antes de gravar, um diálogo DEVE mostrar o lançamento e o efeito no saldo.
- **FR-007**: Lançamentos estornados NÃO entram nos relatórios de saídas, entradas, descartes, validades, movimentação por item e entregas por destino, nem no pacote de contingência.
- **FR-008**: O recálculo de saldo e a prévia da Danger Zone DEVEM ignorar lançamentos estornados. Hoje eles somam todos os lançamentos; sem isso, uma exclusão desfaria os estornos.
- **FR-009**: O estorno DEVE ser auditado, com os dados do lançamento, o motivo e o autor. Tentativas recusadas por saldo também.
- **FR-010**: Depois do estorno, saldo, listagens e painel DEVEM refletir o novo valor sem recarregar a página à mão.
- **FR-011**: Os avisos de confirmação de saída e descarte DEVEM deixar de dizer, onde disserem, que a ação não pode ser desfeita.

## Desenho técnico

- **Dados**: três colunas em `entrada`, `saida` e `descarte`: `estornado_em`, `estornado_por` (FK para `user`, `on delete set null`) e `motivo_estorno`. Uma restrição exige data e motivo juntos. Os itens de uma saída seguem a situação da saída.
- **Migração `0014`**: só acrescenta colunas opcionais. O código atual continua funcionando com ela, então DEVE ser aplicada **antes** do deploy do preview e da produção. Exceção: entre a migração e o merge, a Danger Zone em produção bloqueia por segurança as ações que envolvem usuários, entradas, saídas e descartes, porque o catálogo antigo não conhece `estornado_por`.
- **Alternativa descartada**: tabela própria de estornos. Exigiria uma junção em cada relatório para o mesmo resultado.
- **Concorrência**: a transação trava o lançamento e depois os saldos, com os itens em ordem fixa, para não haver bloqueio cruzado.
- **Danger Zone**: `estornado_por` entra no catálogo de vínculos das três tabelas.

## Success Criteria

- **SC-001**: Para todo item, saldo = entradas válidas − saídas válidas − descartes válidos, antes e depois de qualquer estorno e de qualquer exclusão pela Danger Zone.
- **SC-002**: Nos relatórios, um lançamento estornado e seu relançamento correto aparecem como um só.
- **SC-003**: Testes unitários cobrem regras e permissões. Testes de integração em Postgres cobrem saldo, estorno duplo simultâneo, relatórios e Danger Zone.

## Fora do escopo

- Estorno parcial ou edição direta da quantidade.
- Aprovação por uma segunda pessoa.
- Saldo por lote ou validade.
- Estornos feitos antes desta feature por lançamento contrário: continuam como estão.
