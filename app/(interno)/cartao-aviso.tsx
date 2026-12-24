import Link from 'next/link'
import { Badge, type CorBadge } from '@/src/shared/ui/badge/badge'
import { ANEL_FOCO, cn } from '@/src/shared/ui/cn'
import type { EventoNotificacao } from '@/src/modules/notificacoes/application/ports/notificacao-service'
import type { NotificacaoInApp } from '@/src/modules/notificacoes/presentation/queries/notificacoes'

const COR_POR_EVENTO: Record<EventoNotificacao, CorBadge> = {
    triagem_concluida: 'success',
    atividade_atribuida: 'info',
    alteracao_atividade: 'warning',
    lembrete_turno: 'info',
    broadcast_urgencia: 'danger',
    cadastros_acumulados: 'info',
    estoque_critico: 'warning',
    deficit_atendimento: 'danger',
    inscricao_turno: 'info'
}

export const ROTULO_POR_EVENTO: Record<EventoNotificacao, string> = {
    triagem_concluida: 'Triagem',
    atividade_atribuida: 'Atividade',
    alteracao_atividade: 'Alteração',
    lembrete_turno: 'Lembrete',
    broadcast_urgencia: 'Urgência',
    cadastros_acumulados: 'Cadastros',
    estoque_critico: 'Estoque',
    deficit_atendimento: 'Déficit',
    inscricao_turno: 'Inscrição'
}

const DATA_HORA = new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo'
})

/**
 * Um aviso, igual no sino e no histórico. Link quando há uma tela a abrir; botão
 * quando só pode ser marcado como lido.
 */
export function CartaoAviso({ aviso, onClick }: { aviso: NotificacaoInApp; onClick: () => void }) {
    const classes = cn(
        'flex w-full flex-col gap-1 rounded-xl border p-3 text-left',
        ANEL_FOCO,
        aviso.lida
            ? 'border-border bg-surface'
            : 'border-primary-300 bg-primary-50 dark:border-primary-800 dark:bg-primary-950'
    )
    const conteudo = (
        <>
            <div className="flex flex-wrap items-center gap-2">
                <Badge cor={COR_POR_EVENTO[aviso.tipo] ?? 'neutral'}>{ROTULO_POR_EVENTO[aviso.tipo] ?? 'Aviso'}</Badge>
                <span className="text-base font-semibold text-foreground">{aviso.titulo}</span>
                {/* A cor de fundo sozinha não chega ao leitor de tela. */}
                {!aviso.lida && <span className="sr-only">Não lida</span>}
            </div>
            <p className="text-sm text-neutral-600 dark:text-neutral-300">{aviso.mensagem}</p>
            <span className="text-xs text-neutral-500">{DATA_HORA.format(new Date(aviso.criadoEm))}</span>
        </>
    )

    return aviso.destino ? (
        <Link href={aviso.destino} prefetch={false} onClick={onClick} className={cn(classes, 'hover:bg-surface-muted')}>
            {conteudo}
        </Link>
    ) : (
        <button type="button" onClick={onClick} className={classes}>
            {conteudo}
        </button>
    )
}
