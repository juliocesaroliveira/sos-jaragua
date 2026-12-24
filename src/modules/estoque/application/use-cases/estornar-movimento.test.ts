import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { EstornoRepository } from '../ports/estoque-repository'
import { EstornarMovimentoUseCase } from './estornar-movimento'

const auditoria = vi.hoisted(() => ({ registros: [] as unknown[] }))
vi.mock('@/src/modules/auditoria', () => ({
    withAudit: async <T>(o: { extrair: (r: T) => unknown }, fn: () => Promise<T>) => {
        const r = await fn()
        auditoria.registros.push(o.extrair(r))
        return r
    }
}))
beforeEach(() => void (auditoria.registros.length = 0))

const PEDIDO = { tipo: 'entrada' as const, id: 'e1', motivo: ' quantidade errada ', estornadoPor: 'u1' }

function montar(resultado: Awaited<ReturnType<EstornoRepository['estornar']>>) {
    const estornar = vi.fn<EstornoRepository['estornar']>(async () => resultado)
    return { estornar, caso: new EstornarMovimentoUseCase({ estornar }) }
}

describe('EstornarMovimentoUseCase', () => {
    it('estorna com o motivo limpo e audita itens, motivo e autor', async () => {
        const itens = [{ itemId: 'i1', quantidade: 50 }]
        const { caso, estornar } = montar({ itens })
        expect((await caso.executar(PEDIDO)).ok).toBe(true)
        expect(estornar).toHaveBeenCalledExactlyOnceWith({ ...PEDIDO, motivo: 'quantidade errada' })
        expect(auditoria.registros).toEqual([
            {
                entidadeId: 'e1',
                dadosNovos: { estornado: true, motivo: 'quantidade errada', estornadoPor: 'u1', itens }
            }
        ])
    })

    it('sem motivo, não chega ao banco', async () => {
        const { caso, estornar } = montar({ itens: [] })
        const r = await caso.executar({ ...PEDIDO, motivo: '  ' })
        expect(!r.ok && r.erro.detalhes?.campos).toHaveProperty('motivo')
        expect(estornar).not.toHaveBeenCalled()
    })

    it.each(['ja_estornado', 'nao_encontrado'] as const)('recusa %s', async (recusa) => {
        const r = await montar({ recusa }).caso.executar(PEDIDO)
        expect(!r.ok && r.erro.codigo).toBe(recusa)
    })

    it('saldo insuficiente diz o saldo e o que fazer, e a recusa é auditada', async () => {
        const deficits = [
            { itemId: 'i1', nome: 'Arroz', unidadeMedida: 'kg' as const, disponivel: 20, necessario: 50, faltam: 30 }
        ]
        const r = await montar({ deficits }).caso.executar(PEDIDO)
        expect(!r.ok && r.erro.message).toBe(
            'Entrada de 50 kg, mas o saldo de Arroz é de 20 kg: parte já saiu. Estorne antes a saída ou o descarte correspondente.'
        )
        expect(auditoria.registros[0]).toMatchObject({ dadosNovos: { estornoRecusado: true, deficits } })
    })
})
