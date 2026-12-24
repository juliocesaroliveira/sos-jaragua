import { describe, expect, it, vi } from 'vitest'
import type { Item, ItemRepository } from '../ports/estoque-repository'
import { EditarItemUseCase, type EntradaEditarItem } from './editar-item'

vi.mock('@/src/modules/auditoria', () => ({
    withAudit: <T>(_opcoes: unknown, fn: () => Promise<T>) => fn()
}))

const FEIJAO: Item = {
    id: 'i1',
    nome: 'Feijao 5kg',
    categoria: 'outros',
    unidadeMedida: 'kg',
    estoqueMinimo: null,
    aguardandoPrimeiraEntrada: false
}

function montar(resultado: Awaited<ReturnType<ItemRepository['editar']>> = 'ok', item: Item | null = FEIJAO) {
    const editar = vi.fn<ItemRepository['editar']>(async () => resultado)
    const caso = new EditarItemUseCase({ buscarPorId: async () => item, editar } as unknown as ItemRepository)
    const base = { itemId: 'i1', nome: FEIJAO.nome, categoria: FEIJAO.categoria, unidadeMedida: FEIJAO.unidadeMedida }
    return { editar, executar: (mudanca: Partial<EntradaEditarItem>) => caso.executar({ ...base, ...mudanca }) }
}

describe('EditarItemUseCase', () => {
    it('acertar só o acento não verifica duplicidade', async () => {
        const { executar, editar } = montar()
        expect((await executar({ nome: ' Feijão 5kg ', categoria: 'alimentacao' })).ok).toBe(true)
        expect(editar).toHaveBeenCalledExactlyOnceWith(
            'i1',
            { nome: 'Feijão 5kg', categoria: 'alimentacao', unidadeMedida: 'kg' },
            false
        )
    })

    it('nome de outro item volta como erro do campo', async () => {
        const { executar, editar } = montar('nome_em_uso')
        const r = await executar({ nome: 'Arroz' })
        expect(editar.mock.calls[0][2]).toBe(true)
        expect(!r.ok && r.erro.detalhes?.campos).toEqual({ nome: 'Já existe outro item com este nome.' })
    })

    it('trocar a unidade exige confirmação', async () => {
        const { executar, editar } = montar()
        const r = await executar({ unidadeMedida: 'unidade' })
        expect(!r.ok && r.erro.codigo).toBe('confirmar_unidade')
        expect(editar).not.toHaveBeenCalled()

        expect((await executar({ unidadeMedida: 'unidade', confirmaUnidade: true })).ok).toBe(true)
        expect(editar).toHaveBeenCalledOnce()
    })

    it('sem mudança não grava', async () => {
        const { executar, editar } = montar()
        expect((await executar({})).ok).toBe(true)
        expect(editar).not.toHaveBeenCalled()
    })

    it('recusa nome vazio e item inexistente', async () => {
        const vazio = await montar().executar({ nome: '  ' })
        expect(!vazio.ok && vazio.erro.codigo).toBe('validacao')
        const ausente = await montar('ok', null).executar({ nome: 'X' })
        expect(!ausente.ok && ausente.erro.codigo).toBe('nao_encontrado')
    })
})
