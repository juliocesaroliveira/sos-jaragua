import { describe, expect, it } from 'vitest'
import { comUnidade } from './item'

describe('comUnidade', () => {
    it.each([
        [1, 'fardo', '1 fardo'],
        ['1.000', 'caixa', '1 caixa'],
        [3, 'fardo', '3 fardos'],
        [0, 'caixa', '0 caixas'],
        [2.5, 'kg', '2,5 kg'],
        [1, 'unidade', '1 un']
    ] as const)('%s %s aparece como "%s"', (quantidade, unidade, esperado) => {
        expect(comUnidade(quantidade, unidade)).toBe(esperado)
    })
})
