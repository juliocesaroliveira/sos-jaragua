import { describe, expect, it } from 'vitest'
import { ordenarAtividades } from './ordenar-atividades'

const AGORA = new Date('2026-12-24T12:00:00Z')
const a = (id: string, inicio: string | null, fim: string | null) => ({ id, inicio, fim })

describe('ordenarAtividades', () => {
    it('próximas primeiro, depois as passadas da mais recente à mais antiga, e sem turnos no fim', () => {
        const lista = [
            a('sem turnos', null, null),
            a('passada antiga', '2026-10-01T12:00:00Z', '2026-10-01T16:00:00Z'),
            a('distante', '2027-01-10T12:00:00Z', '2027-01-10T16:00:00Z'),
            a('passada recente', '2026-12-20T12:00:00Z', '2026-12-20T16:00:00Z'),
            a('próxima', '2026-12-25T12:00:00Z', '2026-12-25T16:00:00Z'),
            a('em andamento', '2026-12-24T10:00:00Z', '2026-12-24T14:00:00Z')
        ]
        expect(ordenarAtividades(lista, AGORA).map((x) => x.id)).toEqual([
            'em andamento',
            'próxima',
            'distante',
            'passada recente',
            'passada antiga',
            'sem turnos'
        ])
        expect(lista[0].id).toBe('sem turnos')
    })
})
