import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { instanteDeBrasilia } from './brasilia'

const iso = (local: string) => instanteDeBrasilia(local)?.toISOString()

describe('instanteDeBrasilia', () => {
    const fusoOriginal = process.env.TZ

    afterEach(() => {
        if (fusoOriginal === undefined) delete process.env.TZ
        else process.env.TZ = fusoOriginal
    })

    describe.each(['UTC', 'America/Sao_Paulo', 'Asia/Tokyo'])('com o servidor em %s', (fuso) => {
        beforeEach(() => {
            process.env.TZ = fuso
        })

        it('08:00 digitado é 08:00 em Brasília', () => {
            expect(iso('2026-12-28T08:00')).toBe('2026-12-28T11:00:00.000Z')
        })

        it('horário da noite cai no dia seguinte em UTC', () => {
            expect(iso('2026-12-31T22:30')).toBe('2027-01-01T01:30:00.000Z')
        })
    })

    it('respeita o horário de verão das datas em que ele valia', () => {
        expect(iso('2018-12-28T08:00')).toBe('2018-12-28T10:00:00.000Z')
    })

    it('aceita segundos', () => {
        expect(iso('2026-12-28T08:00:30')).toBe('2026-12-28T11:00:30.000Z')
    })

    it.each(['', 'amanhã', '2026-12-28', '2026-02-30T08:00', '2026-12-28T25:00', '2026-12-28T08:00Z'])(
        'recusa %j',
        (texto) => {
            expect(instanteDeBrasilia(texto)).toBeNull()
        }
    )
})
