import 'server-only'
import { cacheLife, cacheTag } from 'next/cache'
import { and, asc, count, desc, eq, or, sql } from 'drizzle-orm'
import { db, COLLATE_PT_BR } from '@/src/shared/db/postgres'
import { contemTexto } from '@/src/shared/db/postgres/busca'
import { user } from '@/db/schema/identidade'
import { voluntarioHabilidade, voluntarioPerfil } from '@/db/schema/voluntariado'
import { CACHE_LIFE, CACHE_TAGS } from '@/src/shared/cache'
import { paginarComClamp, type PaginaDe, type ParametrosPaginacao } from '@/src/shared/paginacao/esquema'
import type { Disponibilidade, TipoVeiculo } from '../../domain/candidatura'
import { apresentarSensiveis, nomeParaExibicao, textoOuAnonimizado } from './apresentar-sensiveis'
import type { ApresentacaoCampo } from '@/src/shared/mascara'

/**
 * Habilidades do perfil, agregadas no próprio banco — uma query por candidatura
 * seria N+1 numa fila que pode ter dezenas de linhas durante uma crise.
 *
 * Nomes qualificados à mão pelo mesmo motivo de `CONFIRMADOS_NO_TURNO` em
 * `atividades.ts`: em um `sql` correlacionado guardado em constante, o Drizzle
 * emite as colunas sem prefixo de tabela e a correlação silenciosamente compara
 * as colunas erradas.
 */
const HABILIDADES_DO_PERFIL = sql<string[]>`coalesce(
    array(
        select "habilidade"."nome"
        from "voluntario_habilidade"
        join "habilidade" on "habilidade"."id" = "voluntario_habilidade"."habilidade_id"
        where "voluntario_habilidade"."voluntario_perfil_id" = "voluntario_perfil"."id"
        order by "habilidade"."nome" ${COLLATE_PT_BR}
    ),
    '{}'
)`

export type CandidaturaPendente = {
    id: string
    userId: string
    nomeCompleto: string
    email: string
    /**
     * Campos sensíveis chegam **sempre mascarados** (feature 025, FR-012).
     *
     * Esta função é `'use cache'`, e `'use cache'` não admite `cookies()` nem
     * `headers()` no Next 16 — logo não há como decidir por role aqui, e se
     * houvesse, a entrada de cache de um `coordenador` serviria a um
     * `membro_defesa_civil`. O valor completo sai apenas pelo caminho de
     * revelação, que lê a sessão fora de cache e audita (research.md D4).
     */
    dataNascimento: ApresentacaoCampo
    cpf: ApresentacaoCampo
    telefone: string
    cep: ApresentacaoCampo
    bairro: string
    profissao: string
    restricoesSaude: string | null
    veiculoProprio: boolean
    tipoVeiculo: TipoVeiculo | null
    disponibilidade: Disponibilidade[]
    habilidades: string[]
    criadoEm: string
}

/**
 * Fila de Cadastros Pendentes (BR-VOL-01) — é literalmente
 * `voluntario_perfil where status = 'pendente'`, servida pelo índice
 * `voluntario_perfil_status_idx`.
 *
 * Cacheada sob `voluntariado:pendentes`, invalidada por submissão de
 * candidatura e por aprovação/rejeição (DESIGN.md §7).
 */
export async function listarCandidaturasPendentes(): Promise<CandidaturaPendente[]> {
    'use cache'
    cacheTag(CACHE_TAGS.voluntariadoPendentes)
    cacheLife(CACHE_LIFE.curto)

    const linhas = await db
        .select({
            id: voluntarioPerfil.id,
            userId: voluntarioPerfil.userId,
            nomeCompleto: voluntarioPerfil.nomeCompleto,
            email: user.email,
            dataNascimento: voluntarioPerfil.dataNascimento,
            cpf: voluntarioPerfil.cpf,
            telefone: voluntarioPerfil.telefone,
            cep: voluntarioPerfil.cep,
            bairro: voluntarioPerfil.bairro,
            profissao: voluntarioPerfil.profissao,
            restricoesSaude: voluntarioPerfil.restricoesSaude,
            veiculoProprio: voluntarioPerfil.veiculoProprio,
            tipoVeiculo: voluntarioPerfil.tipoVeiculo,
            disponibilidade: voluntarioPerfil.disponibilidade,
            criadoEm: voluntarioPerfil.criadoEm,
            habilidades: HABILIDADES_DO_PERFIL
        })
        .from(voluntarioPerfil)
        .innerJoin(user, eq(user.id, voluntarioPerfil.userId))
        .where(eq(voluntarioPerfil.status, 'pendente'))
        .orderBy(asc(voluntarioPerfil.criadoEm))

    return linhas.map((l) => ({
        ...l,
        ...apresentarSensiveis(l),
        // Titular anonimizado mantém a linha, com os campos pessoais vazios
        // (FR-022). Resolver isso aqui deixa as telas sem tratar nulo.
        nomeCompleto: nomeParaExibicao(l.nomeCompleto),
        telefone: textoOuAnonimizado(l.telefone),
        bairro: textoOuAnonimizado(l.bairro),
        profissao: textoOuAnonimizado(l.profissao),
        tipoVeiculo: l.tipoVeiculo as TipoVeiculo | null,
        disponibilidade: l.disponibilidade as Disponibilidade[],
        criadoEm: l.criadoEm.toISOString()
    }))
}

/**
 * Contador usado pelo alerta `cadastros_acumulados` (BRD §6). Sem cache: é
 * lido logo após a submissão de uma candidatura, e precisa já contá-la.
 */
export async function contarCandidaturasPendentes(): Promise<number> {
    const [linha] = await db
        .select({ total: count() })
        .from(voluntarioPerfil)
        .where(eq(voluntarioPerfil.status, 'pendente'))
    return linha?.total ?? 0
}

export type StatusVoluntarioFiltro = 'pendente' | 'aprovado' | 'rejeitado'

export type FiltrosVoluntarios = ParametrosPaginacao & {
    status?: StatusVoluntarioFiltro
    habilidadeId?: string
    /** Parte do nome ou do e-mail. */
    busca?: string
}

export type LinhaVoluntario = {
    id: string
    nomeCompleto: string
    email: string
    bairro: string
    telefone: string
    status: StatusVoluntarioFiltro
    disponibilidade: Disponibilidade[]
    habilidades: string[]
}

/**
 * Alcance da convocação de urgência (NOT-05): total e por habilidade, com os
 * mesmos critérios do envio (aprovado **e** com conta ativa).
 *
 * **Não** cacheada: é o número que a pessoa confirma antes de um disparo sem
 * desfazer, e desativar uma conta não invalida a tag da listagem.
 */
export async function contarPublicoConvocacao(): Promise<PublicoConvocacao> {
    const publico = and(eq(voluntarioPerfil.status, 'aprovado'), eq(user.ativo, true))

    const [[linha], porHabilidade] = await Promise.all([
        db
            .select({ total: count() })
            .from(voluntarioPerfil)
            .innerJoin(user, eq(user.id, voluntarioPerfil.userId))
            .where(publico),
        db
            .select({ habilidadeId: voluntarioHabilidade.habilidadeId, total: count() })
            .from(voluntarioHabilidade)
            .innerJoin(voluntarioPerfil, eq(voluntarioPerfil.id, voluntarioHabilidade.voluntarioPerfilId))
            .innerJoin(user, eq(user.id, voluntarioPerfil.userId))
            .where(publico)
            .groupBy(voluntarioHabilidade.habilidadeId)
    ])

    return {
        total: linha?.total ?? 0,
        porHabilidade: Object.fromEntries(porHabilidade.map((h) => [h.habilidadeId, h.total]))
    }
}

export type PublicoConvocacao = {
    total: number
    /** Habilidade sem ninguém não aparece aqui. */
    porHabilidade: Record<string, number>
}

/**
 * Listagem paginada de voluntários (VOL-12). Paginação **server-side**
 * obrigatória (NFR §2.1): a query recebe `{page, pageSize, filtros}` e devolve
 * `{ rows, totalCount }` — a tabela inteira nunca vai para o cliente.
 *
 * Devolve também `page`/`pageSize` efetivos, para que o rodapé anuncie a
 * página que está de fato em tela quando a entrada foi corrigida
 * (007-datatable-server-pagination, L-01.3).
 */
export async function listarVoluntarios(filtros: FiltrosVoluntarios): Promise<PaginaDe<LinhaVoluntario>> {
    // Sem cache com termo digitado: seriam entradas de uso único.
    return filtros.busca ? paginarVoluntarios(filtros) : listarVoluntariosCacheado(filtros)
}

async function listarVoluntariosCacheado(filtros: FiltrosVoluntarios): Promise<PaginaDe<LinhaVoluntario>> {
    'use cache'
    cacheTag(CACHE_TAGS.voluntariadoListagem)
    cacheLife(CACHE_LIFE.medio)

    return paginarVoluntarios(filtros)
}

function paginarVoluntarios(filtros: FiltrosVoluntarios): Promise<PaginaDe<LinhaVoluntario>> {
    return paginarComClamp(filtros, (p) => buscarVoluntarios({ ...filtros, ...p }))
}

async function buscarVoluntarios(
    filtros: FiltrosVoluntarios
): Promise<{ rows: LinhaVoluntario[]; totalCount: number }> {
    const condicoes = [
        filtros.status ? eq(voluntarioPerfil.status, filtros.status) : undefined,
        filtros.habilidadeId
            ? sql`exists (
                  select 1 from "voluntario_habilidade"
                  where "voluntario_habilidade"."voluntario_perfil_id" = "voluntario_perfil"."id"
                    and "voluntario_habilidade"."habilidade_id" = ${filtros.habilidadeId}
              )`
            : undefined,
        filtros.busca
            ? or(contemTexto(voluntarioPerfil.nomeCompleto, filtros.busca), contemTexto(user.email, filtros.busca))
            : undefined
    ].filter(Boolean)

    const where = condicoes.length > 0 ? sql.join(condicoes, sql` and `) : undefined

    const [linhas, [total]] = await Promise.all([
        db
            .select({
                id: voluntarioPerfil.id,
                nomeCompleto: voluntarioPerfil.nomeCompleto,
                email: user.email,
                bairro: voluntarioPerfil.bairro,
                telefone: voluntarioPerfil.telefone,
                status: voluntarioPerfil.status,
                disponibilidade: voluntarioPerfil.disponibilidade,
                habilidades: HABILIDADES_DO_PERFIL
            })
            .from(voluntarioPerfil)
            .innerJoin(user, eq(user.id, voluntarioPerfil.userId))
            .where(where)
            .orderBy(desc(voluntarioPerfil.criadoEm))
            .limit(filtros.pageSize)
            .offset((filtros.page - 1) * filtros.pageSize),
        db
            .select({ total: count() })
            .from(voluntarioPerfil)
            .innerJoin(user, eq(user.id, voluntarioPerfil.userId))
            .where(where)
    ])

    return {
        rows: linhas.map((l) => ({
            ...l,
            nomeCompleto: nomeParaExibicao(l.nomeCompleto),
            bairro: textoOuAnonimizado(l.bairro),
            telefone: textoOuAnonimizado(l.telefone),
            disponibilidade: l.disponibilidade as Disponibilidade[]
        })),
        totalCount: total?.total ?? 0
    }
}

/** Voluntários aprovados — origem da lista de alocação (BR-VOL-05). */
export async function listarVoluntariosAprovados(): Promise<LinhaVoluntario[]> {
    const { rows } = await listarVoluntarios({ page: 1, pageSize: 1000, status: 'aprovado' })
    return rows
}
