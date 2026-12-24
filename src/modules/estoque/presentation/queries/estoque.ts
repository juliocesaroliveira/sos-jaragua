import 'server-only'
import { cacheLife, cacheTag } from 'next/cache'
import { and, count, desc, eq, inArray, ne, sql, type AnyColumn, type SQL } from 'drizzle-orm'
import { db, ordemAlfabetica } from '@/src/shared/db/postgres'
import { item, kit, kitReceitaItem, saldoEstoque } from '@/db/schema/estoque'
import { CACHE_LIFE, CACHE_TAGS } from '@/src/shared/cache'
import { paginarComClamp, type PaginaDe, type ParametrosPaginacao } from '@/src/shared/paginacao/esquema'
import { contemTexto } from '@/src/shared/db/postgres/busca'
import { limiarEstoqueMinimoGlobal } from '@/src/shared/config/limiares-alerta'
import { escaparLike } from '@/src/shared/busca/escapar-like'
import { REGISTROS_SISTEMA } from '@/src/shared/kernel/registros-sistema'
import { paraNumero } from '../../domain/quantidade'
import type { CategoriaItem, UnidadeMedida } from '../../domain/item'

export type ItemComSaldo = {
    id: string
    nome: string
    categoria: CategoriaItem
    unidadeMedida: UnidadeMedida
    saldo: number
    /** `null` herda o padrão global; `0` desliga o alerta (feature 020, Q3). */
    estoqueMinimo: number | null
    /** Criado pelo kit, sem entrada ainda: fora do alerta de estoque crítico (022, FR-015). */
    aguardandoPrimeiraEntrada: boolean
}

/** `numeric` volta do driver como `string`; a tela e o alerta trabalham com `number`. */
function comNumeros<T extends { saldo: string | null; estoqueMinimo: string | null }>(linha: T) {
    return {
        ...linha,
        saldo: paraNumero(linha.saldo ?? '0'),
        estoqueMinimo: linha.estoqueMinimo === null ? null : paraNumero(linha.estoqueMinimo)
    }
}

export type FiltrosEstoque = ParametrosPaginacao & {
    categoria?: CategoriaItem
    /** Só itens com saldo > 0 — a visão útil na tela de saída. */
    somenteComSaldo?: boolean
    busca?: string
    /** Só itens que geram alerta de estoque crítico. */
    situacao?: 'abaixo'
}

/**
 * Listagem paginada de estoque (EST-12). O saldo vem de `saldo_estoque`
 * (read-model materializado), não de uma reagregação do ledger — é o que
 * sustenta o requisito de leitura <300ms do NFR §4.1.
 */
export async function listarEstoque(filtros: FiltrosEstoque): Promise<PaginaDe<ItemComSaldo>> {
    // Sem cache com termo digitado: seriam entradas de uso único.
    return filtros.busca ? paginarEstoque(filtros) : listarEstoqueCacheado(filtros)
}

async function listarEstoqueCacheado(filtros: FiltrosEstoque): Promise<PaginaDe<ItemComSaldo>> {
    'use cache'
    cacheTag(CACHE_TAGS.estoqueListagem, CACHE_TAGS.estoqueSaldo)
    cacheLife(CACHE_LIFE.curto)

    return paginarEstoque(filtros)
}

function paginarEstoque(filtros: FiltrosEstoque): Promise<PaginaDe<ItemComSaldo>> {
    return paginarComClamp(filtros, (p) => buscarEstoque({ ...filtros, ...p }))
}

/** `itensCriticos` (domain/estoque-minimo.ts) em SQL: as duas regras mudam juntas. */
function abaixoDoMinimo(): SQL {
    return sql`(not ${item.aguardandoPrimeiraEntrada}
        and ${item.estoqueMinimo} is distinct from 0
        and coalesce(${saldoEstoque.quantidadeAtual}, 0) <= coalesce(${item.estoqueMinimo}, ${limiarEstoqueMinimoGlobal()}::numeric))`
}

/**
 * "Item removido" (026-danger-zone-admin, research D15) recebe as movimentações
 * de itens apagados pela Danger Zone. Aparece nos relatórios de **movimentação**
 * — é a leitura certa do histórico —, mas nunca como item escolhível nem onde se
 * lê a posição atual do estoque: com saldo 0, viraria "item em falta" no
 * relatório, na planilha de contingência e no aviso aos coordenadores.
 */
export const naoEhRegistroSistema = ne(item.id, REGISTROS_SISTEMA.item)

async function buscarEstoque(filtros: FiltrosEstoque): Promise<{ rows: ItemComSaldo[]; totalCount: number }> {
    const condicoes = [
        naoEhRegistroSistema,
        filtros.categoria ? eq(item.categoria, filtros.categoria) : undefined,
        filtros.somenteComSaldo ? sql`coalesce(${saldoEstoque.quantidadeAtual}, 0) > 0` : undefined,
        filtros.busca ? contemTexto(item.nome, filtros.busca) : undefined,
        filtros.situacao === 'abaixo' ? abaixoDoMinimo() : undefined
    ].filter(Boolean)

    const where = condicoes.length > 0 ? sql.join(condicoes, sql` and `) : undefined

    const [linhas, [total]] = await Promise.all([
        db
            .select({
                id: item.id,
                nome: item.nome,
                categoria: item.categoria,
                unidadeMedida: item.unidadeMedida,
                saldo: saldoEstoque.quantidadeAtual,
                estoqueMinimo: item.estoqueMinimo,
                aguardandoPrimeiraEntrada: item.aguardandoPrimeiraEntrada
            })
            .from(item)
            .leftJoin(saldoEstoque, eq(saldoEstoque.itemId, item.id))
            .where(where)
            .orderBy(ordemAlfabetica(item.nome))
            .limit(filtros.pageSize)
            .offset((filtros.page - 1) * filtros.pageSize),
        db.select({ total: count() }).from(item).leftJoin(saldoEstoque, eq(saldoEstoque.itemId, item.id)).where(where)
    ])

    return {
        rows: linhas.map(comNumeros) as ItemComSaldo[],
        totalCount: total?.total ?? 0
    }
}

// -- Leituras do Lookup (021, contracts/leituras-lookup.md) ------------------
//
// **Sem `'use cache'`**, de propósito: o termo muda a cada tecla, e cachear por
// termo encheria o cache de entradas de uso único — a mesma decisão do antigo
// autocomplete da Entrada. A velocidade vem do índice
// `item_nome_unaccent_trgm_idx` e do read-model `saldo_estoque`; a repetição
// imediata (voltar a uma página, reabrir as sugestões) é absorvida pelo
// TanStack Query no cliente.

/** Limite fixo de sugestões por digitação (L-02) — o cliente não escolhe. */
const LIMITE_SUGESTOES = 5

export type FiltrosLookup = ParametrosPaginacao & { termo?: string }

/**
 * Filtro por nome sem acento e sem caixa (FR-015). `%` (similaridade trigram)
 * usa o índice `item_nome_unaccent_trgm_idx`; o `ilike` cobre o termo curto,
 * cuja similaridade ainda não passa do limiar padrão do `pg_trgm` — o mesmo
 * par que `buscarPorNome` usava, agora sobre `f_unaccent`.
 */
function condicaoNome(coluna: AnyColumn, termo: string): SQL {
    return sql`(f_unaccent(${coluna}) % f_unaccent(${termo}) or f_unaccent(${coluna}) ilike '%' || f_unaccent(${escaparLike(termo)}) || '%' escape '\\')`
}

function ordemPorSemelhanca(coluna: AnyColumn, termo: string | undefined): SQL[] {
    return termo
        ? [desc(sql`similarity(f_unaccent(${coluna}), f_unaccent(${termo}))`), ordemAlfabetica(coluna)]
        : [ordemAlfabetica(coluna)]
}

const COLUNAS_ITEM_COM_SALDO = {
    id: item.id,
    nome: item.nome,
    categoria: item.categoria,
    unidadeMedida: item.unidadeMedida,
    saldo: saldoEstoque.quantidadeAtual,
    estoqueMinimo: item.estoqueMinimo,
    aguardandoPrimeiraEntrada: item.aguardandoPrimeiraEntrada
}

/** Sugestões de item para o Lookup — até 5, por semelhança com o termo. */
export async function sugerirItens(termo: string): Promise<ItemComSaldo[]> {
    const linhas = await db
        .select(COLUNAS_ITEM_COM_SALDO)
        .from(item)
        .leftJoin(saldoEstoque, eq(saldoEstoque.itemId, item.id))
        .where(and(naoEhRegistroSistema, condicaoNome(item.nome, termo)))
        .orderBy(...ordemPorSemelhanca(item.nome, termo))
        .limit(LIMITE_SUGESTOES)

    return linhas.map(comNumeros) as ItemComSaldo[]
}

/** Um item pelo id, para abrir a entrada já preenchida. `null` se não existe mais. */
export async function buscarItemComSaldo(id: string): Promise<ItemComSaldo | null> {
    const [linha] = await db
        .select(COLUNAS_ITEM_COM_SALDO)
        .from(item)
        .leftJoin(saldoEstoque, eq(saldoEstoque.itemId, item.id))
        .where(and(naoEhRegistroSistema, eq(item.id, id)))
        .limit(1)
    return linha ? (comNumeros(linha) as ItemComSaldo) : null
}

/** Página da tabela de pesquisa de itens do Lookup (FR-005, FR-007). */
export async function listarItensLookup(filtros: FiltrosLookup): Promise<PaginaDe<ItemComSaldo>> {
    return paginarComClamp(filtros, async ({ page, pageSize }) => {
        const where = filtros.termo
            ? and(naoEhRegistroSistema, condicaoNome(item.nome, filtros.termo))
            : naoEhRegistroSistema
        const [linhas, [total]] = await Promise.all([
            db
                .select(COLUNAS_ITEM_COM_SALDO)
                .from(item)
                .leftJoin(saldoEstoque, eq(saldoEstoque.itemId, item.id))
                .where(where)
                .orderBy(...ordemPorSemelhanca(item.nome, filtros.termo))
                .limit(pageSize)
                .offset((page - 1) * pageSize),
            db.select({ total: count() }).from(item).where(where)
        ])
        return { rows: linhas.map(comNumeros) as ItemComSaldo[], totalCount: total?.total ?? 0 }
    })
}

export type KitLookup = {
    id: string
    nome: string
    ativo: boolean
    /** `0` ⇒ kit sem receita — não selecionável na saída (FR-023). */
    totalComponentes: number
    /** Quantos kits inteiros o saldo atual monta; `0` sem receita. */
    possiveis: number
}

const COLUNAS_KIT_LOOKUP = {
    id: kit.id,
    nome: kit.nome,
    ativo: kit.ativo,
    // `count` da coluna do lado direito do left join: kit sem receita conta 0.
    totalComponentes: count(kitReceitaItem.itemId),
    // `kitsPossiveis` (domain/receita-kit.ts) em SQL: as duas regras mudam juntas.
    possiveis: sql<number>`coalesce(min(greatest(floor(coalesce(${saldoEstoque.quantidadeAtual}, 0) / nullif(${kitReceitaItem.quantidade}, 0)), 0)), 0)::int`
}

/** Só kits ativos: é o que a saída e a destinação da entrada aceitam. */
function condicaoKit(termo: string | undefined): SQL {
    const ativo = eq(kit.ativo, true)
    return termo ? (and(ativo, condicaoNome(kit.nome, termo)) as SQL) : ativo
}

/** Sugestões de kit para o Lookup — até 5, só ativos. */
export async function sugerirKits(termo: string): Promise<KitLookup[]> {
    return db
        .select(COLUNAS_KIT_LOOKUP)
        .from(kit)
        .leftJoin(kitReceitaItem, eq(kitReceitaItem.kitId, kit.id))
        .leftJoin(saldoEstoque, eq(saldoEstoque.itemId, kitReceitaItem.itemId))
        .where(condicaoKit(termo))
        .groupBy(kit.id)
        .orderBy(...ordemPorSemelhanca(kit.nome, termo))
        .limit(LIMITE_SUGESTOES)
}

/** Página da tabela de pesquisa de kits do Lookup — só ativos. */
export async function listarKitsLookup(filtros: FiltrosLookup): Promise<PaginaDe<KitLookup>> {
    return paginarComClamp(filtros, async ({ page, pageSize }) => {
        const where = condicaoKit(filtros.termo)
        const [linhas, [total]] = await Promise.all([
            db
                .select(COLUNAS_KIT_LOOKUP)
                .from(kit)
                .leftJoin(kitReceitaItem, eq(kitReceitaItem.kitId, kit.id))
                .leftJoin(saldoEstoque, eq(saldoEstoque.itemId, kitReceitaItem.itemId))
                .where(where)
                .groupBy(kit.id)
                .orderBy(...ordemPorSemelhanca(kit.nome, filtros.termo))
                .limit(pageSize)
                .offset((page - 1) * pageSize),
            db.select({ total: count() }).from(kit).where(where)
        ])
        return { rows: linhas, totalCount: total?.total ?? 0 }
    })
}

export type ComponenteDoKit = {
    itemId: string
    nome: string
    unidadeMedida: UnidadeMedida
    quantidadePorKit: number
    /** Saldo do componente — usado na tela de kits e no cálculo de capacidade. */
    saldo: number
}

export type KitComReceita = {
    id: string
    nome: string
    descricao: string | null
    ativo: boolean
    componentes: ComponenteDoKit[]
}

/**
 * Kits com a receita completa (BR-EST-02/03), para a tela de kits e a saída.
 * Cache remoto pelo mesmo motivo de `listarItens`.
 */
export async function listarKitsComReceita(apenasAtivos = false): Promise<KitComReceita[]> {
    'use cache: remote'
    cacheTag(CACHE_TAGS.estoqueKits, CACHE_TAGS.estoqueSaldo)
    cacheLife(CACHE_LIFE.curto)

    const kits = await db
        .select({ id: kit.id, nome: kit.nome, descricao: kit.descricao, ativo: kit.ativo })
        .from(kit)
        .where(apenasAtivos ? eq(kit.ativo, true) : undefined)
        .orderBy(ordemAlfabetica(kit.nome))

    if (kits.length === 0) return []

    const componentes = await db
        .select({
            kitId: kitReceitaItem.kitId,
            itemId: kitReceitaItem.itemId,
            nome: item.nome,
            unidadeMedida: item.unidadeMedida,
            quantidadePorKit: kitReceitaItem.quantidade,
            saldo: saldoEstoque.quantidadeAtual
        })
        .from(kitReceitaItem)
        .innerJoin(item, eq(item.id, kitReceitaItem.itemId))
        .leftJoin(saldoEstoque, eq(saldoEstoque.itemId, kitReceitaItem.itemId))
        // Só as receitas dos kits retornados — com `apenasAtivos`, as dos
        // inativos seriam lidas e descartadas.
        .where(
            apenasAtivos
                ? inArray(
                      kitReceitaItem.kitId,
                      kits.map((k) => k.id)
                  )
                : undefined
        )
        .orderBy(ordemAlfabetica(item.nome))

    const porKit = new Map<string, ComponenteDoKit[]>()
    for (const c of componentes) {
        const lista = porKit.get(c.kitId) ?? []
        lista.push({
            itemId: c.itemId,
            nome: c.nome,
            unidadeMedida: c.unidadeMedida as UnidadeMedida,
            quantidadePorKit: paraNumero(c.quantidadePorKit),
            saldo: paraNumero(c.saldo ?? '0')
        })
        porKit.set(c.kitId, lista)
    }

    return kits.map((k) => ({ ...k, componentes: porKit.get(k.id) ?? [] })) as KitComReceita[]
}

/** Saldo de todos os itens, como mapa — insumo do cálculo de capacidade. */
export async function saldoPorItem(): Promise<Map<string, number>> {
    'use cache'
    cacheTag(CACHE_TAGS.estoqueSaldo)
    cacheLife(CACHE_LIFE.curto)

    const linhas = await db
        .select({ itemId: saldoEstoque.itemId, quantidadeAtual: saldoEstoque.quantidadeAtual })
        .from(saldoEstoque)

    return new Map(linhas.map((l) => [l.itemId, paraNumero(l.quantidadeAtual)]))
}

// -- Leitura para o pacote de contingência e os alertas (BR-CON-01) -------

/**
 * Inventário completo, sem paginação e sem cache — o pacote de contingência
 * precisa do saldo **exato** no instante do download (DESIGN.md §15).
 */
export async function inventarioParaExportacao(): Promise<ItemComSaldo[]> {
    const linhas = await db
        .select({
            id: item.id,
            nome: item.nome,
            categoria: item.categoria,
            unidadeMedida: item.unidadeMedida,
            saldo: saldoEstoque.quantidadeAtual,
            estoqueMinimo: item.estoqueMinimo,
            aguardandoPrimeiraEntrada: item.aguardandoPrimeiraEntrada
        })
        .from(item)
        .leftJoin(saldoEstoque, eq(saldoEstoque.itemId, item.id))
        .where(naoEhRegistroSistema)
        .orderBy(ordemAlfabetica(item.nome))

    return linhas.map(comNumeros) as ItemComSaldo[]
}
