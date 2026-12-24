import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { HORA_UTC_DO_LEMBRETE, avisoSemLembrete } from './lembrete'

/** Horários em UTC; o envio diário é às 12:00 (9h em Brasília). */
const aviso = (inicio: string, agora: string) => avisoSemLembrete(new Date(inicio), new Date(agora)) !== ''

describe('avisoSemLembrete', () => {
    it.each([
        ['depois do envio, para o mesmo dia', '2026-10-05T17:00Z', '2026-10-05T13:00Z', true],
        ['depois do envio, para o dia seguinte cedo', '2026-10-06T10:00Z', '2026-10-05T13:00Z', true],
        ['depois do envio, para o dia seguinte à tarde', '2026-10-06T17:00Z', '2026-10-05T13:00Z', false],
        ['antes do envio, para a tarde do mesmo dia', '2026-10-05T17:00Z', '2026-10-05T09:00Z', false],
        ['o envio pode atrasar até uma hora', '2026-10-05T12:30Z', '2026-10-05T09:00Z', true],
        ['na virada do mês', '2026-11-01T17:00Z', '2026-10-31T13:00Z', false],
        ['turno que já começou não tem o que lembrar', '2026-10-05T12:30Z', '2026-10-05T13:00Z', false]
    ])('%s', (_caso, inicio, agora, esperado) => expect(aviso(inicio, agora)).toBe(esperado))

    it('usa o mesmo horário agendado na Vercel', () => {
        const { crons } = JSON.parse(readFileSync('vercel.json', 'utf8'))
        expect(crons).toContainEqual({
            path: '/api/cron/lembrete-turno',
            schedule: `0 ${HORA_UTC_DO_LEMBRETE} * * *`
        })
    })
})
