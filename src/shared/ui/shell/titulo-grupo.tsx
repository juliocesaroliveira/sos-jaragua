import { ChevronDown } from 'lucide-react'
import type { SecaoNavegacao } from '../../auth/navegacao'
import { ANEL_FOCO, cn } from '../cn'
import { podeFechar } from './grupos-fechados'

const TEXTO = 'text-xs font-semibold tracking-wide text-neutral-500 uppercase dark:text-neutral-400'

/** Título de um grupo do menu, com botão de abrir e fechar quando há o que esconder. */
export function TituloGrupo({
    id,
    secao,
    fechado,
    onAlternar
}: {
    id: string
    secao: SecaoNavegacao
    fechado: boolean
    onAlternar: () => void
}) {
    if (!podeFechar(secao)) {
        return (
            <h2 id={id} className={cn(TEXTO, 'px-3 pt-4 pb-1')}>
                {secao.grupo.rotulo}
            </h2>
        )
    }

    return (
        <h2 id={id} className="pt-1">
            <button
                type="button"
                aria-expanded={!fechado}
                onClick={onAlternar}
                className={cn(
                    TEXTO,
                    'flex min-h-11 w-full items-center justify-between gap-2 rounded-lg px-3 hover:cursor-pointer hover:bg-surface-muted lg:min-h-9',
                    ANEL_FOCO
                )}
            >
                {secao.grupo.rotulo}
                <ChevronDown
                    aria-hidden
                    className={cn('size-4 shrink-0 transition-transform', fechado && '-rotate-90')}
                />
            </button>
        </h2>
    )
}
