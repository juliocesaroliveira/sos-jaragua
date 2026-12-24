import { describe, expect, it } from 'vitest'
import { paraCanonico, paraExibicao, pontoDecimalParaVirgula } from './valor-numerico'

describe('paraCanonico', () => {
    it.each([
        ['50', 50],
        ['1500', 1500],
        ['1.000', 1000],
        ['1.500', 1500],
        ['12.000', 12000],
        ['1.000.000', 1000000],
        ['2,5', 2.5],
        ['0,25', 0.25],
        ['1.500,75', 1500.75],
        ['2.5', 2.5],
        ['0.125', 0.125],
        ['1500.75', 1500.75],
        ['1.5000', 1.5],
        ['0', 0]
    ])('%j vale %d para Number()', (texto, esperado) => {
        expect(Number(paraCanonico(texto))).toBe(esperado)
    })

    it('decimal ainda incompleto vale a parte já digitada', () => {
        expect(paraCanonico('2,')).toBe('2')
    })

    it.each(['', '  ', 'abc', '-'])('%j conta como não preenchido', (texto) => {
        expect(paraCanonico(texto)).toBe('')
    })
})

describe('pontoDecimalParaVirgula', () => {
    it.each([
        ['2.5', '2,5'],
        ['0.125', '0,125'],
        ['1.500', '1.500'],
        ['999.999', '999.999'],
        ['1.000.000', '1.000.000'],
        ['1.500,75', '1.500,75'],
        ['2,5', '2,5'],
        ['2.', '2.'],
        ['', '']
    ])('%j vira %j', (digitado, esperado) => {
        expect(pontoDecimalParaVirgula(digitado)).toBe(esperado)
    })
})

describe('paraExibicao', () => {
    it.each([
        ['1500', '1.500'],
        ['2.5', '2,5'],
        ['1500.75', '1.500,75'],
        ['', ''],
        [undefined, '']
    ])('%j aparece como %j', (canonico, esperado) => {
        expect(paraExibicao(canonico, 3)).toBe(esperado)
    })

    it.each(['1', '1000', '1500.75', '0.125'])('%s sobrevive à ida e volta', (canonico) => {
        expect(paraCanonico(paraExibicao(canonico, 3))).toBe(canonico)
    })
})
