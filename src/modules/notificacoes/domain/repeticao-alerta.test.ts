import { describe, expect, it } from 'vitest'
import { kitsAcimaDoLimiar, mensagemDeficit } from './mensagem-deficit'
import { aindaNaoAlertados } from './repeticao-alerta'

describe('aindaNaoAlertados', () => {
    const arroz = { id: 'arroz' }
    const agua = { id: 'agua' }

    it('o alerta do arroz não cala o da água', () => {
        expect(aindaNaoAlertados([arroz, agua], [{ itens: [{ id: 'arroz' }] }], 'itens')).toEqual([agua])
    })

    it('soma os alertas da janela e se cala quando nada é novo', () => {
        const contextos = [{ itens: [{ id: 'arroz' }] }, { itens: [{ id: 'agua' }] }]
        expect(aindaNaoAlertados([arroz, agua], contextos, 'itens')).toEqual([])
    })

    it('contexto vazio, sem id ou de outra lista não silencia nada', () => {
        const contextos = [null, {}, { itens: 'x' }, { itens: [null, { nome: 'Arroz' }] }, { kits: [{ id: 'arroz' }] }]
        expect(aindaNaoAlertados([arroz], contextos, 'itens')).toEqual([arroz])
    })
})

describe('alerta de déficit por kit', () => {
    const kit = (id: string, necessarios: number, possiveis: number) => ({
        id,
        nome: `Kit ${id}`,
        necessarios,
        possiveis
    })

    it('a sobra de um kit não esconde a falta de outro', () => {
        const emDeficit = kitsAcimaDoLimiar([kit('A', 100, 500), kit('B', 100, 10)], 80)
        expect(emDeficit).toEqual([{ ...kit('B', 100, 10), deficitPercentual: 90 }])
    })

    it('cita o pior e resume os demais', () => {
        const kits = [kit('A', 100, 15), kit('B', 100, 0), kit('C', 100, 50)]
        expect(mensagemDeficit(kitsAcimaDoLimiar(kits, 80))?.mensagem).toBe(
            'A capacidade de montagem de Kit B está 100% abaixo da demanda de vítimas. Kit A também está em déficit.'
        )
        expect(mensagemDeficit(kitsAcimaDoLimiar(kits, 50))?.mensagem).toContain('Outros 2 kits também')
    })

    it('sem demanda ou sem déficit, não há alerta', () => {
        expect(mensagemDeficit(kitsAcimaDoLimiar([kit('A', 0, 0), kit('B', 5, 5)], 0))).toBeNull()
    })
})
