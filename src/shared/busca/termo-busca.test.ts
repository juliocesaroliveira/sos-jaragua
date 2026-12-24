import { describe, expect, it } from 'vitest'
import { plural } from '../texto/plural'
import { contemTermo, termoDeBusca } from './termo-busca'

describe('termoDeBusca', () => {
    it.each([
        ['  arroz ', 'arroz'],
        ['   ', undefined],
        ['', undefined],
        [undefined, undefined],
        [['a', 'b'], undefined],
        ['x'.repeat(150), 'x'.repeat(100)]
    ])('saneia %j', (entrada, esperado) => expect(termoDeBusca(entrada)).toBe(esperado))
})

describe('contemTermo', () => {
    it('ignora acento e caixa', () => {
        expect(contemTermo('João da Conceição', 'conceicao')).toBe(true)
        expect(contemTermo('Joao', ' JOÃO ')).toBe(true)
        expect(contemTermo('Maria', 'joão')).toBe(false)
    })
})

describe('plural', () => {
    it.each([
        [0, '0 turnos'],
        [1, '1 turno'],
        [1500, '1.500 turnos']
    ])('%i', (n, esperado) => expect(plural(n, 'turno', 'turnos')).toBe(esperado))
})
