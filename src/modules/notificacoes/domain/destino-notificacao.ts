import { podeAcessar } from '@/src/shared/auth/rotas'
import type { Role } from '@/src/shared/auth/roles'
import type { EventoNotificacao } from '../application/ports/notificacao-service'

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/**
 * Tela onde o assunto do aviso é resolvido, ou `null` quando não há uma ou o papel
 * atual não a acessa — um link que termina em "sem permissão" é pior que nenhum.
 */
export function destinoDaNotificacao(
    evento: EventoNotificacao,
    contexto: Record<string, unknown> | null,
    role: Role
): string | null {
    const destino = tela(evento, contexto, role)
    if (!destino) return null
    return podeAcessar(destino.split('?')[0], role) ? destino : null
}

function tela(evento: EventoNotificacao, contexto: Record<string, unknown> | null, role: Role): string | null {
    switch (evento) {
        case 'triagem_concluida':
            // Só quem foi aprovado acessa os turnos; quem não foi volta ao cadastro.
            return podeAcessar('/voluntariado/minhas-atividades', role)
                ? '/voluntariado/minhas-atividades'
                : '/voluntariado/candidatura'
        case 'atividade_atribuida':
        case 'alteracao_atividade':
        case 'lembrete_turno':
            return '/voluntariado/minhas-atividades'
        case 'broadcast_urgencia':
            return '/voluntariado/atividades-abertas'
        case 'inscricao_turno': {
            const id = contexto?.atividadeId
            return typeof id === 'string' && UUID.test(id) ? `/atividades/${id}` : '/atividades'
        }
        case 'cadastros_acumulados':
            return '/cadastros-pendentes'
        case 'estoque_critico':
            return '/estoque?situacao=abaixo'
        case 'deficit_atendimento':
            return '/dashboard'
        default:
            return null
    }
}
