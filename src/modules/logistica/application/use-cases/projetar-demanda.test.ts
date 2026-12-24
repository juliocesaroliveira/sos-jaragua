import { describe, expect, it } from 'vitest'
import type { VariaveisCrise } from '../../domain/projecao'
import type { KitParaProjecao, MetricaKitConfigurada } from '../ports/logistica-repository'
import { ProjetarDemandaUseCase } from './projetar-demanda'

const CRISE: VariaveisCrise = { totalFamiliasAfetadas: 100, totalPessoasAfetadas: 400, totalPessoasDesabrigadas: 50 }

const kit = (kitId: string, itens: string[], ativo = true): KitParaProjecao => ({
    kitId,
    nome: `Kit ${kitId}`,
    ativo,
    componentes: itens.map((i) => ({ itemId: i, nome: i, quantidadePorKit: 1 }))
})
const metrica = (
    kitId: string,
    baseDemanda: MetricaKitConfigurada['baseDemanda'] = 'por_familia'
): MetricaKitConfigurada => ({ id: kitId, kitId, baseDemanda, proporcao: 1 })

function projetar(
    kits: KitParaProjecao[],
    metricas: MetricaKitConfigurada[],
    saldos: Record<string, number>,
    crise: VariaveisCrise | null = CRISE
) {
    return new ProjetarDemandaUseCase(
        {
            vigente: async () => crise && { ...crise, id: 'c', atualizadoEm: '2026-10-05T12:00:00Z' },
            registrar: async () => {
                throw new Error('não usado')
            },
            historico: async () => []
        },
        {
            listar: async () => metricas,
            definir: async () => {
                throw new Error('não usado')
            },
            remover: async () => {}
        },
        { kitsComReceita: async () => kits, saldoPorItem: async () => new Map(Object.entries(saldos)) }
    ).executar()
}

describe('ProjetarDemandaUseCase', () => {
    it('a sobra de um kit não esconde a falta de outro', async () => {
        const p = await projetar(
            [kit('cesta', ['arroz']), kit('higiene', ['sabao']), kit('limpeza', ['balde'])],
            [metrica('cesta'), metrica('higiene'), metrica('limpeza')],
            { arroz: 1000, sabao: 5, balde: 60 }
        )
        expect(p.kitsEmDeficit).toBe(2)
        expect(p.piorKit).toMatchObject({ kitId: 'higiene', possiveis: 5, necessarios: 100, gargalo: 'sabao' })
    })

    it('kit inativo ou sem métrica não conta como em falta', async () => {
        const p = await projetar([kit('a', ['x'], false), kit('b', ['y'])], [metrica('a')], {})
        expect(p).toMatchObject({ kitsEmDeficit: 0, piorKit: null })
    })

    it('por pessoa desabrigada usa o número de desabrigados, inclusive zero', async () => {
        const kits = [kit('abrigo', ['colchao'])]
        const metricas = [metrica('abrigo', 'por_pessoa_desabrigada')]

        const informado = await projetar(kits, metricas, {})
        expect(informado.kits[0].necessarios).toBe(50)
        expect(informado.faltaDesabrigados).toBe(false)

        const zero = await projetar(kits, metricas, {}, { ...CRISE, totalPessoasDesabrigadas: 0 })
        expect(zero.kits[0].necessarios).toBe(0)
        expect(zero.faltaDesabrigados).toBe(false)
    })

    it('sem o número, usa as pessoas afetadas e sinaliza', async () => {
        const semNumero = { ...CRISE, totalPessoasDesabrigadas: null }
        const p = await projetar(
            [kit('abrigo', ['colchao'])],
            [metrica('abrigo', 'por_pessoa_desabrigada')],
            {},
            semNumero
        )
        expect(p.kits[0].necessarios).toBe(400)
        expect(p.faltaDesabrigados).toBe(true)

        const soFamilia = await projetar([kit('cesta', ['arroz'])], [metrica('cesta')], {}, semNumero)
        expect(soFamilia.faltaDesabrigados).toBe(false)
    })

    it('lista uma vez cada item disputado por kits ativos', async () => {
        const p = await projetar(
            [kit('a', ['arroz', 'sal']), kit('b', ['arroz']), kit('c', ['arroz']), kit('d', ['sal'], false)],
            [],
            {}
        )
        expect(p.itensDisputados).toEqual(['arroz'])
    })
})
