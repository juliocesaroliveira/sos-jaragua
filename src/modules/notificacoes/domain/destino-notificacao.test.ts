import { describe, expect, it } from 'vitest'
import { destinoDaNotificacao } from './destino-notificacao'

const ID = '11111111-1111-4111-8111-111111111111'

describe('destinoDaNotificacao', () => {
    it.each([
        ['cadastros_acumulados', 'coordenador', '/cadastros-pendentes'],
        ['estoque_critico', 'coordenador', '/estoque?situacao=abaixo'],
        ['deficit_atendimento', 'membro_defesa_civil', '/dashboard'],
        ['lembrete_turno', 'voluntario', '/voluntariado/minhas-atividades'],
        ['triagem_concluida', 'voluntario', '/voluntariado/minhas-atividades'],
        ['triagem_concluida', 'usuario', '/voluntariado/candidatura']
    ] as const)('%s para %s', (evento, role, esperado) => {
        expect(destinoDaNotificacao(evento, null, role)).toBe(esperado)
    })

    it('inscrição abre a escala da atividade', () => {
        expect(destinoDaNotificacao('inscricao_turno', { atividadeId: ID }, 'coordenador')).toBe(`/atividades/${ID}`)
    })

    it.each([null, {}, { atividadeId: 7 }, { atividadeId: '../admin' }])('contexto %j cai na lista', (contexto) => {
        expect(destinoDaNotificacao('inscricao_turno', contexto, 'coordenador')).toBe('/atividades')
    })

    it('quem perdeu o acesso não recebe link', () => {
        expect(destinoDaNotificacao('estoque_critico', null, 'voluntario')).toBeNull()
        expect(destinoDaNotificacao('atividade_atribuida', null, 'usuario')).toBeNull()
    })
})
