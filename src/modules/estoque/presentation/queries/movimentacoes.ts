import 'server-only'
import { and, asc, count, desc, eq, inArray, isNotNull, isNull, sql, type AnyColumn, type SQL } from 'drizzle-orm'
import { unionAll } from 'drizzle-orm/pg-core'
import { db, ordemAlfabetica } from '@/src/shared/db/postgres'
import { contemTexto } from '@/src/shared/db/postgres/busca'
import { descarte, entrada, item, saida, saidaItem, saldoEstoque } from '@/db/schema/estoque'
import { paginarComClamp, type PaginaDe, type ParametrosPaginacao } from '@/src/shared/paginacao/esquema'
import { nomesDeUsuarios } from '@/src/modules/identidade/presentation/queries/usuarios'
import type { TipoMovimento } from '../../domain/estorno'
import type { TipoSaida, UnidadeMedida } from '../../domain/item'
import { paraNumero } from '../../domain/quantidade'

/**
 * Histórico de lançamentos com os estornados (specs/027-estorno-estoque, US4).
 * Sem `'use cache'`: é onde se confere o que acabou de ser lançado.
 */
export type SituacaoMovimento = 'validos' | 'estornados'

export type FiltrosMovimentacoes = ParametrosPaginacao & {
    tipo?: TipoMovimento
    situacao?: SituacaoMovimento
    /** Parte do nome de um item do lançamento. */
    busca?: string
}

export type ItemMovimentado = {
    itemId: string
    nome: string
    unidadeMedida: UnidadeMedida
    quantidade: number
    /** Saldo de hoje, para mostrar o efeito do estorno. */
    saldo: number
}

export type Movimentacao = {
    id: string
    tipo: TipoMovimento
    tipoSaida: TipoSaida | null
    criadoEm: string
    registradoPor: string | null
    itens: ItemMovimentado[]
    destino: string | null
    motivoDescarte: string | null
    estorno: { em: string; por: string | null; motivo: string } | null
}

export function listarMovimentacoes(filtros: FiltrosMovimentacoes): Promise<PaginaDe<Movimentacao>> {
    return paginarComClamp(filtros, (p) => buscar({ ...filtros, ...p }))
}

function condicoes(filtros: FiltrosMovimentacoes, tipo: TipoMovimento, estornadoEm: AnyColumn, busca?: SQL) {
    return and(
        filtros.tipo && filtros.tipo !== tipo ? sql`false` : undefined,
        filtros.situacao === 'validos' ? isNull(estornadoEm) : undefined,
        filtros.situacao === 'estornados' ? isNotNull(estornadoEm) : undefined,
        busca
    )
}

async function buscar(filtros: FiltrosMovimentacoes): Promise<{ rows: Movimentacao[]; totalCount: number }> {
    const itens = filtros.busca
        ? db.select({ id: item.id }).from(item).where(contemTexto(item.nome, filtros.busca))
        : undefined

    const lancamentos = unionAll(
        db
            .select({
                id: entrada.id,
                criadoEm: entrada.criadoEm,
                tipo: sql<TipoMovimento>`'entrada'::text`.as('tipo')
            })
            .from(entrada)
            .where(condicoes(filtros, 'entrada', entrada.estornadoEm, itens && inArray(entrada.itemId, itens))),
        db
            .select({ id: saida.id, criadoEm: saida.criadoEm, tipo: sql<TipoMovimento>`'saida'::text`.as('tipo') })
            .from(saida)
            .where(
                condicoes(
                    filtros,
                    'saida',
                    saida.estornadoEm,
                    itens &&
                        inArray(
                            saida.id,
                            db.select({ id: saidaItem.saidaId }).from(saidaItem).where(inArray(saidaItem.itemId, itens))
                        )
                )
            ),
        db
            .select({
                id: descarte.id,
                criadoEm: descarte.criadoEm,
                tipo: sql<TipoMovimento>`'descarte'::text`.as('tipo')
            })
            .from(descarte)
            .where(condicoes(filtros, 'descarte', descarte.estornadoEm, itens && inArray(descarte.itemId, itens)))
    ).as('lancamentos')

    const [pagina, [total]] = await Promise.all([
        db
            .select({ id: lancamentos.id, tipo: lancamentos.tipo })
            .from(lancamentos)
            .orderBy(desc(lancamentos.criadoEm), asc(lancamentos.id))
            .limit(filtros.pageSize)
            .offset((filtros.page - 1) * filtros.pageSize),
        db.select({ total: count() }).from(lancamentos)
    ])

    return { rows: await detalhar(pagina), totalCount: total?.total ?? 0 }
}

const COLUNAS_ITEM = {
    itemId: item.id,
    nome: item.nome,
    unidadeMedida: item.unidadeMedida,
    saldo: saldoEstoque.quantidadeAtual
}

/** Completa só os lançamentos da página, uma consulta por tipo presente. */
async function detalhar(pagina: { id: string; tipo: TipoMovimento }[]): Promise<Movimentacao[]> {
    const idsDe = (tipo: TipoMovimento) => pagina.filter((l) => l.tipo === tipo).map((l) => l.id)
    const [entradas, saidas, descartes] = [idsDe('entrada'), idsDe('saida'), idsDe('descarte')]

    const [linhasEntrada, linhasSaida, linhasDescarte] = await Promise.all([
        entradas.length === 0
            ? []
            : db
                  .select({ lancamento: entrada, item: COLUNAS_ITEM })
                  .from(entrada)
                  .innerJoin(item, eq(item.id, entrada.itemId))
                  .leftJoin(saldoEstoque, eq(saldoEstoque.itemId, item.id))
                  .where(inArray(entrada.id, entradas)),
        saidas.length === 0
            ? []
            : db
                  .select({ lancamento: saida, quantidade: saidaItem.quantidade, item: COLUNAS_ITEM })
                  .from(saida)
                  .innerJoin(saidaItem, eq(saidaItem.saidaId, saida.id))
                  .innerJoin(item, eq(item.id, saidaItem.itemId))
                  .leftJoin(saldoEstoque, eq(saldoEstoque.itemId, item.id))
                  .where(inArray(saida.id, saidas))
                  .orderBy(ordemAlfabetica(item.nome), asc(saidaItem.id)),
        descartes.length === 0
            ? []
            : db
                  .select({ lancamento: descarte, item: COLUNAS_ITEM })
                  .from(descarte)
                  .innerJoin(item, eq(item.id, descarte.itemId))
                  .leftJoin(saldoEstoque, eq(saldoEstoque.itemId, item.id))
                  .where(inArray(descarte.id, descartes))
    ])

    const todos = [...linhasEntrada, ...linhasSaida, ...linhasDescarte].map((l) => l.lancamento)
    const nomes = await nomesDeUsuarios([
        ...new Set(todos.flatMap((l) => (l.estornadoPor ? [l.registradoPor, l.estornadoPor] : [l.registradoPor])))
    ])

    const comum = (l: (typeof todos)[number]) => ({
        id: l.id,
        criadoEm: l.criadoEm.toISOString(),
        registradoPor: nomes.get(l.registradoPor) ?? null,
        tipoSaida: null,
        destino: null,
        motivoDescarte: null,
        estorno: l.estornadoEm
            ? {
                  em: l.estornadoEm.toISOString(),
                  por: l.estornadoPor ? (nomes.get(l.estornadoPor) ?? null) : null,
                  motivo: l.motivoEstorno ?? ''
              }
            : null
    })
    const comItem = (i: (typeof linhasEntrada)[number]['item'], quantidade: string): ItemMovimentado => ({
        ...i,
        quantidade: paraNumero(quantidade),
        saldo: paraNumero(i.saldo ?? '0')
    })

    const porId = new Map<string, Movimentacao>()
    for (const { lancamento: l, item: i } of linhasEntrada) {
        porId.set(l.id, { ...comum(l), tipo: 'entrada', itens: [comItem(i, l.quantidade)] })
    }
    for (const { lancamento: l, item: i } of linhasDescarte) {
        porId.set(l.id, {
            ...comum(l),
            tipo: 'descarte',
            motivoDescarte: l.motivo,
            itens: [comItem(i, l.quantidade)]
        })
    }
    for (const { lancamento: l, item: i, quantidade } of linhasSaida) {
        const existente = porId.get(l.id)
        if (existente) existente.itens.push(comItem(i, quantidade))
        else {
            porId.set(l.id, {
                ...comum(l),
                tipo: 'saida',
                tipoSaida: l.tipo,
                destino: l.destino,
                itens: [comItem(i, quantidade)]
            })
        }
    }

    return pagina.flatMap(({ id }) => porId.get(id) ?? [])
}
