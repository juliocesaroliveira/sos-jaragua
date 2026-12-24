import { EVENTOS_NOTIFICACAO, type EventoNotificacao } from '../application/ports/notificacao-service'

export type FiltrosHistorico = { tipo?: EventoNotificacao; situacao?: 'nao-lidas' }

/** Lê os filtros da URL ou do cliente; valor desconhecido é ignorado, não é erro. */
export function lerFiltrosHistorico(entrada: unknown): FiltrosHistorico {
    const { tipo, situacao } = (entrada ?? {}) as { tipo?: unknown; situacao?: unknown }
    return {
        tipo: EVENTOS_NOTIFICACAO.find((e) => e === tipo),
        situacao: situacao === 'nao-lidas' ? situacao : undefined
    }
}
