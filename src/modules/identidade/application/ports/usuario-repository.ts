import type { Role } from '@/src/shared/auth/roles'

/**
 * Ports do módulo de Identidade (DESIGN.md §4). A `application` define o
 * contrato; `infrastructure/drizzle` implementa. Nenhum caso de uso importa
 * Drizzle diretamente.
 *
 * Único ponto de leitura/escrita de `user.role` no projeto
 * (006-user-management-page, research.md D6) — `voluntariado` importa este
 * port em vez de manter uma cópia própria.
 */

export type LinhaUsuario = {
    id: string
    nome: string
    email: string
    role: Role
    criadoEm: string
    /**
     * Derivado: a conta possui senha própria (criada manualmente em `/admin`).
     * `false` para quem entra só por Google/Facebook — é o que decide a
     * exibição da ação "Trocar Senha" (008-admin-password-reset, FR-005).
     *
     * Booleano derivado em vez do `providerId` cru para que a regra de quem
     * pode trocar senha exista em um lugar só.
     */
    podeTrocarSenha: boolean
    /** `false` = acesso desativado: a conta não entra e as sessões foram encerradas. */
    ativo: boolean
    /** Dados eliminados a pedido do titular: a conta não pode ser reativada. */
    anonimizada: boolean
}

/** O que as regras de acesso precisam saber de uma conta. */
export type SituacaoConta = Pick<LinhaUsuario, 'nome' | 'email' | 'role' | 'ativo' | 'anonimizada'>

export type FiltrosUsuarios = {
    page: number
    pageSize: number
    /** Parte do nome ou do e-mail. */
    busca?: string
}

export interface UsuarioRepository {
    /** Listagem paginada de todas as contas (FR-001, FR-002). */
    listar(filtros: FiltrosUsuarios): Promise<{ rows: LinhaUsuario[]; totalCount: number }>

    /**
     * Atualiza nome e papel juntos — a tela de edição de `/admin` nunca
     * chama um método por campo, para não deixar a decisão de ordem para
     * quem chama (contracts/gestao-usuarios.md, R-02).
     */
    atualizarNomeERole(userId: string, dados: { nome: string; role: Role }): Promise<void>

    /**
     * Atualiza só o papel — usado por fluxos que promovem role como efeito
     * colateral de outra regra de negócio (ex.: `AprovarCandidaturaUseCase`),
     * sem precisar buscar e re-enviar o nome atual só para satisfazer uma
     * assinatura de dois campos.
     */
    atualizarRole(userId: string, role: Role): Promise<void>

    buscarRole(userId: string): Promise<Role | null>

    /** `null` quando a conta não existe ou é o registro de sistema "Usuário removido". */
    buscarSituacao(userId: string): Promise<SituacaoConta | null>

    /** Libera ou bloqueia o acesso. Não encerra sessões: isso é do `AutenticacaoService`. */
    definirAtivo(userId: string, ativo: boolean): Promise<void>

    /**
     * Ids dos administradores ativos, com as linhas **travadas** até o fim da
     * transação (`FOR UPDATE`). Sem a trava, dois administradores que se
     * desativassem ao mesmo tempo passariam os dois pela contagem.
     *
     * Só faz sentido dentro de `TransacaoUsuarios` ou `UnidadeDeTrabalho`.
     */
    travarAdministradoresAtivos(): Promise<string[]>

    /**
     * Grava a data de nascimento **apenas se a conta ainda não tiver uma**
     * (011-auto-cadastro-provedor, FR-016).
     *
     * A condição "se ausente" pertence ao `WHERE` do UPDATE, não a uma leitura
     * anterior seguida de escrita: dois envios simultâneos de candidatura não
     * podem competir, e a operação precisa ser idempotente. Chamar duas vezes
     * com valores diferentes deixa o primeiro valor intacto — é o que garante
     * que a data seja gravada uma única vez, na primeira candidatura que a
     * informa.
     *
     * `data` no formato `YYYY-MM-DD`, o mesmo da coluna `date`.
     */
    definirDataNascimentoSeAusente(userId: string, data: string): Promise<void>

    /** `YYYY-MM-DD` ou `null`. A sessão já traz o valor; isto serve a testes e consumidores futuros. */
    buscarDataNascimento(userId: string): Promise<string | null>

    /**
     * `true` quando existe credencial de senha para a conta. Reconsultado no
     * servidor no momento da escrita: o valor que a tela conhece pode estar
     * defasado, e a ausência do botão não pode ser a única proteção
     * (008-admin-password-reset, FR-013).
     */
    possuiSenhaPropria(userId: string): Promise<boolean>

    /**
     * Anonimiza a conta a pedido do titular (feature 025, FR-022 a FR-028).
     *
     * Sobrescreve nome, e-mail e data de nascimento, desativa a conta e remove
     * sessões e vínculos de login. A **linha permanece**: apagá-la faria o
     * `DELETE` falhar para quem tem histórico operacional, ou destruiria o
     * histórico de turnos por cascade em `alocacao` (research.md D7).
     *
     * O e-mail recebe um valor neutro e **irrepetível**, não nulo: a coluna é
     * `notNull unique`, a conta não pode ser reativável, e um futuro cadastro
     * independente da mesma pessoa não pode ficar bloqueado.
     */
    anonimizarConta(userId: string): Promise<void>
}

/** Transação sobre as contas: a checagem e a escrita valem juntas ou não valem. */
export interface TransacaoUsuarios {
    executar<T>(fn: (usuarios: UsuarioRepository) => Promise<T>): Promise<T>
}
