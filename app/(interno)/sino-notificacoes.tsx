'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Bell, CheckSquare } from 'lucide-react'
import { Button } from '@/src/shared/ui/button/button'
import { Drawer } from '@/src/shared/ui/drawer/drawer'
import { IconButton } from '@/src/shared/ui/icon-button/icon-button'
import { Tooltip } from '@/src/shared/ui/tooltip/tooltip'
import { ANEL_FOCO, cn } from '@/src/shared/ui/cn'
import { plural } from '@/src/shared/texto/plural'
import type { EstadoNotificacoes } from '@/src/modules/notificacoes/presentation/queries/notificacoes'
import { useNotificacoes } from '@/src/modules/notificacoes/presentation/client/use-notificacoes'
import { CartaoAviso } from './cartao-aviso'

/**
 * Sino de notificações in-app (NOT-09).
 *
 * A lista abre em `Drawer` e não em `Popover`: em campo, no celular, um painel
 * lateral é mais fácil de ler e fechar do que um balão flutuante.
 *
 * As props são a **semente** resolvida pelo Server Component
 * (012-notificacoes-tempo-real): o estado exibido a partir daí vem do hook, que
 * reconsulta sozinho a cada 30s com a aba visível e imediatamente ao recuperar
 * o foco.
 */
export function SinoNotificacoes(semente: EstadoNotificacoes) {
    const [aberto, setAberto] = useState(false)
    const {
        notificacoes: lista,
        naoLidas: totalNaoLidas,
        marcarUma,
        marcarTodas,
        processando
    } = useNotificacoes(semente)

    function abrirEMarcar(id: string, lida: boolean) {
        if (lida) return
        marcarUma(id)
    }

    // Um rótulo só para o nome acessível e para a dica (C-04.3). A contagem
    // entra nos dois: quem aponta o sino vê quantas há sem precisar abri-lo.
    const rotuloSino =
        totalNaoLidas > 0 ? `Notificações (${plural(totalNaoLidas, 'não lida', 'não lidas')})` : 'Notificações'

    return (
        <>
            <div className="relative">
                <Tooltip conteudo={rotuloSino} posicao="bottom">
                    <IconButton
                        aria-label={rotuloSino}
                        icone={<Bell aria-hidden className="size-5" />}
                        onClick={() => setAberto(true)}
                    />
                </Tooltip>
                {totalNaoLidas > 0 && (
                    <span
                        aria-hidden
                        className="pointer-events-none absolute -top-0.5 -right-0.5 inline-flex min-w-5 items-center justify-center rounded-full bg-danger-600 px-1 text-xs font-semibold text-white"
                    >
                        {totalNaoLidas > 99 ? '99+' : totalNaoLidas}
                    </span>
                )}
            </div>

            <Drawer
                open={aberto}
                onOpenChange={setAberto}
                lado="right"
                titulo="Notificações"
                descricao={totalNaoLidas > 0 ? plural(totalNaoLidas, 'não lida', 'não lidas') : 'Tudo em dia'}
                acoes={
                    lista.length > 0 && (
                        <>
                            <Link
                                href="/notificacoes"
                                prefetch={false}
                                onClick={() => setAberto(false)}
                                className={cn(
                                    'inline-flex h-11 items-center justify-center rounded-lg px-4 text-base font-medium text-foreground hover:bg-surface-muted',
                                    ANEL_FOCO
                                )}
                            >
                                Ver todas
                            </Link>
                            {totalNaoLidas > 0 && (
                                <Button
                                    variant="secondary"
                                    iconeInicio={<CheckSquare className="size-4" />}
                                    loading={processando}
                                    onClick={marcarTodas}
                                >
                                    Marcar todas como lidas
                                </Button>
                            )}
                        </>
                    )
                }
            >
                {lista.length === 0 ? (
                    <p className="text-base text-neutral-500 dark:text-neutral-400">
                        Você ainda não recebeu notificações.
                    </p>
                ) : (
                    <ul className="flex flex-col gap-2">
                        {lista.map((n) => (
                            <li key={n.id}>
                                <CartaoAviso
                                    aviso={n}
                                    onClick={() => {
                                        abrirEMarcar(n.id, n.lida)
                                        if (n.destino) setAberto(false)
                                    }}
                                />
                            </li>
                        ))}
                    </ul>
                )}
            </Drawer>
        </>
    )
}
