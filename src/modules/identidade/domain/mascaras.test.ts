import { describe, expect, it } from 'vitest'
import { posicaoDoCursor } from '@/src/shared/ui/input-mascarado/posicao-cursor'
import { mascararCep, mascararCpf, mascararTelefone } from './mascaras'

describe('máscaras de digitação', () => {
    it.each([
        ['', ''],
        ['111', '111'],
        ['1114', '111.4'],
        ['1114447', '111.444.7'],
        ['11144477735', '111.444.777-35'],
        ['111.444.777-3599', '111.444.777-35']
    ])('CPF %s vira %s', (entrada, esperado) => expect(mascararCpf(entrada)).toBe(esperado))

    it.each([
        ['89250', '89250'],
        ['892500', '89250-0'],
        ['89250-0001', '89250-000']
    ])('CEP %s vira %s', (entrada, esperado) => expect(mascararCep(entrada)).toBe(esperado))

    it.each([
        ['', ''],
        ['47', '(47'],
        ['479', '(47) 9'],
        ['4733334444', '(47) 3333-4444'],
        ['47999998888', '(47) 99999-8888'],
        ['+55 47 99999-8888', '(47) 99999-8888'],
        ['5547999998888', '(47) 99999-8888'],
        ['+55 47 3333-4444', '(47) 3333-4444']
    ])('telefone %s vira %s', (entrada, esperado) => expect(mascararTelefone(entrada)).toBe(esperado))

    it('um dígito a mais não faz o DDD 55 sumir', () => {
        expect(mascararTelefone('(55) 99999-88881')).toBe('(55) 99999-8888')
    })

    it.each([mascararCpf, mascararCep, mascararTelefone])('reaplicar não muda o resultado', (mascara) => {
        for (let n = 0; n <= 11; n++) {
            const uma = mascara('47999998888'.slice(0, n))
            expect(mascara(uma)).toBe(uma)
        }
    })

    it('apagar do fim sempre avança até esvaziar', () => {
        for (const mascara of [mascararCpf, mascararCep, mascararTelefone]) {
            let valor = mascara('47999998888')
            for (let i = 0; i < 20 && valor; i++) {
                const depois = mascara(valor.slice(0, -1))
                expect(depois.length).toBeLessThan(valor.length)
                valor = depois
            }
            expect(valor).toBe('')
        }
    })
})

describe('posicaoDoCursor', () => {
    it('digitando no fim, continua no fim depois do separador', () => {
        expect(posicaoDoCursor('1114', 4, '111.4')).toBe(5)
    })

    it('corrigindo no meio, fica após o dígito digitado', () => {
        // "(47) 9|9999-8888" com um 1 inserido depois do primeiro 9.
        expect(posicaoDoCursor('(47) 919999-8888', 7, '(47) 91999-9888')).toBe(7)
    })

    it('no início do campo, permanece no início', () => {
        expect(posicaoDoCursor('9250-000', 0, '92500-00')).toBe(0)
    })
})
