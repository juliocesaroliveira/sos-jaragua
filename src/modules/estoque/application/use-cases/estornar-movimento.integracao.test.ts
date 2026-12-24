import { randomUUID } from 'node:crypto'
import { eq, inArray } from 'drizzle-orm'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { db } from '@/src/shared/db/postgres'
import { user } from '@/db/schema/identidade'
import { descarte, entrada, item, saida, saldoEstoque } from '@/db/schema/estoque'
import { recalcularSaldosDeItens } from '@/src/modules/manutencao/infrastructure/drizzle/executor-conjuntos'
import {
    descarteRepository,
    entradaRepository,
    estornoRepository,
    saidaRepository
} from '../../infrastructure/drizzle/estoque-repository'
import { listarMovimentacoes } from '../../presentation/queries/movimentacoes'
import {
    descartesNoPeriodo,
    entradasNoPeriodo,
    entregasPorDestinoRelatorio,
    movimentacaoRelatorio,
    saidasNoPeriodo,
    validadesRelatorio
} from '../../presentation/queries/relatorios'

/** Estorno contra o Postgres (specs/027-estorno-estoque, SC-001 a SC-003). */
vi.mock('next/cache', () => ({ cacheLife() {}, cacheTag() {} }))

const MARCA = randomUUID().slice(0, 8)
const operador = `estorno-${MARCA}`
const itens: string[] = []
const saidas: string[] = []

beforeAll(async () => {
    await db.insert(user).values({
        id: operador,
        name: 'Operador estorno',
        email: `${operador}@exemplo.test`,
        role: 'coordenador'
    })
})

afterAll(async () => {
    if (saidas.length > 0) await db.delete(saida).where(inArray(saida.id, saidas))
    if (itens.length > 0) {
        await db.delete(descarte).where(inArray(descarte.itemId, itens))
        await db.delete(entrada).where(inArray(entrada.itemId, itens))
        await db.delete(item).where(inArray(item.id, itens))
    }
    await db.delete(user).where(eq(user.id, operador))
})

async function entrar(quantidade: number, itemId?: string) {
    const r = await entradaRepository.registrar({
        itemId,
        novoItem: itemId
            ? null
            : { nome: `Item ${MARCA} ${itens.length}`, categoria: 'outros', unidadeMedida: 'unidade' },
        quantidade,
        condicao: 'novo',
        perecivel: true,
        dataValidade: '2099-01-01',
        registradoPor: operador
    })
    if (!itemId) itens.push(r.itemId)
    return r
}

async function sair(linhas: { itemId: string; quantidade: number }[]) {
    const r = await saidaRepository.registrar({
        tipo: 'kit',
        destino: `Abrigo ${MARCA}`,
        responsavelTransporte: 'Teste',
        registradoPor: operador,
        itens: linhas
    })
    if (!('saidaId' in r)) throw new Error('saída bloqueada')
    saidas.push(r.saidaId)
    return r.saidaId
}

const estornar = (tipo: 'entrada' | 'saida' | 'descarte', id: string) =>
    estornoRepository.estornar({ tipo, id, motivo: 'teste de estorno', estornadoPor: operador })

async function saldoDe(itemId: string) {
    const [l] = await db.select().from(saldoEstoque).where(eq(saldoEstoque.itemId, itemId))
    return Number(l.quantidadeAtual)
}

/** SC-001: o saldo gravado é o que o recálculo da Danger Zone encontraria. */
async function conferirSaldo(itemId: string, esperado: number) {
    expect(await saldoDe(itemId)).toBe(esperado)
    const [recalculado] = await recalcularSaldosDeItens(db, [itemId])
    expect(recalculado.resultante).toBe(esperado)
}

describe('estorno', () => {
    it('saída devolve todos os itens, uma vez só, mesmo com tentativas simultâneas', async () => {
        const a = await entrar(40)
        const b = await entrar(30)
        const id = await sair([
            { itemId: a.itemId, quantidade: 20 },
            { itemId: b.itemId, quantidade: 10.5 }
        ])
        await conferirSaldo(b.itemId, 19.5)

        const resultados = await Promise.all([estornar('saida', id), estornar('saida', id), estornar('saida', id)])
        expect(resultados.filter((r) => 'itens' in r)).toHaveLength(1)
        expect(resultados.filter((r) => 'recusa' in r && r.recusa === 'ja_estornado')).toHaveLength(2)
        await conferirSaldo(a.itemId, 40)
        await conferirSaldo(b.itemId, 30)
    })

    it('entrada com parte já entregue é recusada sem gravar nada; depois da saída estornada, passa', async () => {
        const { entradaId, itemId } = await entrar(50)
        const id = await sair([{ itemId, quantidade: 30 }])

        expect(await estornar('entrada', entradaId)).toMatchObject({ deficits: [{ disponivel: 20, necessario: 50 }] })
        const [linha] = await db.select().from(entrada).where(eq(entrada.id, entradaId))
        expect(linha.estornadoEm).toBeNull()
        await conferirSaldo(itemId, 20)

        await estornar('saida', id)
        expect(await estornar('entrada', entradaId)).toHaveProperty('itens')
        await conferirSaldo(itemId, 0)
    })

    it('descarte volta ao saldo; id inexistente é recusado', async () => {
        const { itemId } = await entrar(10)
        const r = await descarteRepository.registrar({ itemId, quantidade: 4, registradoPor: operador })
        if (!('descarteId' in r)) throw new Error('descarte bloqueado')
        await conferirSaldo(itemId, 6)
        await estornar('descarte', r.descarteId)
        await conferirSaldo(itemId, 10)
        expect(await estornar('descarte', randomUUID())).toEqual({ recusa: 'nao_encontrado' })
    })

    it('estorno e saída concorrentes do mesmo item nunca deixam o saldo negativo', async () => {
        const { entradaId, itemId } = await entrar(10)
        await Promise.allSettled([estornar('entrada', entradaId), sair([{ itemId, quantidade: 6 }])])
        const saldo = await saldoDe(itemId)
        expect([0, 4]).toContain(saldo)
        await conferirSaldo(itemId, saldo)
    })
})

describe('relatórios e histórico', () => {
    it('o par estornado + relançado conta como um só, e o histórico mostra os dois', async () => {
        const { itemId, entradaId } = await entrar(100)
        const certa = await entrar(60, itemId)
        await estornar('entrada', entradaId)
        const errada = await sair([{ itemId, quantidade: 30 }])
        await estornar('saida', errada)
        const correta = await sair([{ itemId, quantidade: 3 }])
        const d = await descarteRepository.registrar({ itemId, quantidade: 5, registradoPor: operador })
        if (!('descarteId' in d)) throw new Error('descarte bloqueado')
        await estornar('descarte', d.descarteId)

        const intervalo = { inicio: new Date(Date.now() - 3_600_000), fimExclusivo: new Date(Date.now() + 3_600_000) }
        const janela = { limite: 1000, deslocamento: 0 }
        const [{ nome }] = await db.select({ nome: item.nome }).from(item).where(eq(item.id, itemId))

        const doItem = <T extends { item: string }>(linhas: T[]) => linhas.filter((l) => l.item === nome)
        expect(doItem(await entradasNoPeriodo({ intervalo }, janela)).map((l) => l.id)).toEqual([certa.entradaId])
        expect(doItem(await validadesRelatorio({ limite: '2099-12-31' }, janela)).map((l) => l.id)).toEqual([
            certa.entradaId
        ])
        expect(doItem(await saidasNoPeriodo({ intervalo }, janela)).map((l) => l.saidaId)).toEqual([correta])
        expect(doItem(await descartesNoPeriodo({ intervalo }, janela))).toEqual([])
        const mov = (await movimentacaoRelatorio({ intervalo })).find((l) => l.id === itemId)
        expect(mov).toMatchObject({ saldoAtual: 57, noPeriodo: { entradas: 60, saidas: 3, descartes: 0 } })
        const entregas = (await entregasPorDestinoRelatorio({ intervalo }, janela)).filter((l) =>
            l.destino.includes(MARCA)
        )
        expect(entregas.length).toBeGreaterThan(0)

        const pagina = { page: 1, pageSize: 50, busca: nome.toUpperCase() }
        const todos = await listarMovimentacoes(pagina)
        expect(todos.totalCount).toBe(5)
        expect(todos.rows.map((l) => l.criadoEm)).toEqual(
            todos.rows
                .map((l) => l.criadoEm)
                .sort()
                .reverse()
        )
        const estornados = await listarMovimentacoes({ ...pagina, situacao: 'estornados' })
        expect(estornados.rows.map((l) => l.id).sort()).toEqual([entradaId, errada, d.descarteId].sort())
        expect(estornados.rows[0].estorno).toMatchObject({ motivo: 'teste de estorno', por: 'Operador estorno' })
        const validas = await listarMovimentacoes({ ...pagina, situacao: 'validos', tipo: 'saida' })
        expect(validas.rows).toMatchObject([
            { id: correta, tipoSaida: 'kit', itens: [{ nome, quantidade: 3, saldo: 57 }] }
        ])
        expect((await listarMovimentacoes({ ...pagina, pageSize: 2, page: 3 })).rows).toHaveLength(1)
    })
})
