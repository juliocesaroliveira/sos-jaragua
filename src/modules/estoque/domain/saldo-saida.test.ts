import { describe, expect, it } from 'vitest'
import { linhasAcimaDoSaldo } from './saldo-saida'

const SALDOS = new Map([
    ['agua', 10],
    ['arroz', 0.3]
])

describe('linhasAcimaDoSaldo', () => {
    it('aceita até o saldo exato e aponta a linha que passa', () => {
        expect(linhasAcimaDoSaldo([{ itemId: 'agua', quantidade: 10 }], SALDOS)).toEqual([])
        expect(linhasAcimaDoSaldo([{ itemId: 'agua', quantidade: 10.001 }], SALDOS)).toEqual([0])
    })

    it('soma linhas repetidas do mesmo item', () => {
        const linha = { itemId: 'agua', quantidade: 6 }
        expect(linhasAcimaDoSaldo([linha, { itemId: 'arroz', quantidade: 0.1 }, linha], SALDOS)).toEqual([2])
    })

    it('não acusa excesso por erro de arredondamento binário', () => {
        const linhas = [0.1, 0.2].map((quantidade) => ({ itemId: 'arroz', quantidade }))
        expect(linhasAcimaDoSaldo(linhas, SALDOS)).toEqual([])
    })

    it('ignora item desconhecido e quantidade ainda inválida', () => {
        expect(
            linhasAcimaDoSaldo(
                [
                    { itemId: 'outro', quantidade: 99 },
                    { itemId: 'agua', quantidade: Number.NaN }
                ],
                SALDOS
            )
        ).toEqual([])
    })
})
