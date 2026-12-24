import { describe, expect, it } from 'vitest'
import { separarMinhasAtividades } from './separar-minhas-atividades'

const turno = (id: string, inicio: string, fim: string) => ({ id, inicio, fim })
const AGORA = new Date('2026-12-24T15:00:00.000Z')

describe('separarMinhasAtividades', () => {
    it('põe o próximo turno primeiro e o histórico do mais recente ao mais antigo', () => {
        const { proximos, historico } = separarMinhasAtividades(
            [
                turno('antigo', '2026-10-01T11:00:00.000Z', '2026-10-01T15:00:00.000Z'),
                turno('distante', '2027-01-10T11:00:00.000Z', '2027-01-10T15:00:00.000Z'),
                turno('recente', '2026-12-20T11:00:00.000Z', '2026-12-20T15:00:00.000Z'),
                turno('amanha', '2026-12-25T11:00:00.000Z', '2026-12-25T15:00:00.000Z')
            ],
            AGORA
        )
        expect(proximos.map((t) => t.id)).toEqual(['amanha', 'distante'])
        expect(historico.map((t) => t.id)).toEqual(['recente', 'antigo'])
    })

    it('turno em andamento é próximo; no instante do fim vira histórico', () => {
        const { proximos, historico } = separarMinhasAtividades(
            [
                turno('andamento', '2026-12-24T13:00:00.000Z', '2026-12-24T17:00:00.000Z'),
                turno('acabou', '2026-12-24T11:00:00.000Z', '2026-12-24T15:00:00.000Z')
            ],
            AGORA
        )
        expect(proximos.map((t) => t.id)).toEqual(['andamento'])
        expect(historico.map((t) => t.id)).toEqual(['acabou'])
    })
})
