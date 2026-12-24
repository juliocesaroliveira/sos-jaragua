import { describe, expect, it } from 'vitest'
import { lerFiltrosHistorico } from './filtros-historico'

describe('lerFiltrosHistorico', () => {
    it('aceita os valores conhecidos', () => {
        expect(lerFiltrosHistorico({ tipo: 'estoque_critico', situacao: 'nao-lidas' })).toEqual({
            tipo: 'estoque_critico',
            situacao: 'nao-lidas'
        })
    })

    it.each([undefined, null, 'texto', { tipo: 'outro', situacao: 'lidas' }, { tipo: ['estoque_critico'] }])(
        'ignora o que não reconhece: %j',
        (entrada) => {
            expect(lerFiltrosHistorico(entrada)).toEqual({ tipo: undefined, situacao: undefined })
        }
    )
})
