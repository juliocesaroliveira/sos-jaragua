'use client'

import { useMutation, useQueryClient } from '@tanstack/react-query'
import { CheckSquare, RotateCcw } from 'lucide-react'
import { chaveHistoricoNotificacoes, chaveNotificacoes, useListagemPaginada } from '@/src/shared/query'
import { Alert } from '@/src/shared/ui/alert/alert'
import { Button } from '@/src/shared/ui/button/button'
import { cn } from '@/src/shared/ui/cn'
import { Select } from '@/src/shared/ui/select/select'
import { SkeletonLista } from '@/src/shared/ui/skeleton/skeleton'
import { TableFooter } from '@/src/shared/ui/table/table-footer'
import { avisar } from '@/src/shared/ui/toast/toast'
import type { EventoNotificacao } from '@/src/modules/notificacoes/application/ports/notificacao-service'
import type { FiltrosHistorico } from '@/src/modules/notificacoes/domain/filtros-historico'
import { listarHistoricoAction } from '@/src/modules/notificacoes/presentation/actions/historico'
import { marcarComoLida, marcarTodasComoLidas } from '@/src/modules/notificacoes/presentation/actions/notificacoes'
import type { PaginaHistorico } from '@/src/modules/notificacoes/presentation/queries/historico'
import type { NotificacaoInApp } from '@/src/modules/notificacoes/presentation/queries/notificacoes'
import { CartaoAviso, ROTULO_POR_EVENTO } from '../cartao-aviso'

const NAO_MARCADA = 'Não foi possível marcar como lida. Tente de novo.'

export function ListaNotificacoes({ filtros, tipos }: { filtros: FiltrosHistorico; tipos: EventoNotificacao[] }) {
    const queryClient = useQueryClient()
    const { pagina, rows, carregando, atualizando, erro, refetch, paginacao, navegar } = useListagemPaginada<
        NotificacaoInApp,
        FiltrosHistorico,
        PaginaHistorico
    >({ chave: chaveHistoricoNotificacoes, buscar: listarHistoricoAction, filtros })

    // `undefined` marca todas. A chave do sino é prefixo da do histórico: uma
    // invalidação só atualiza a lista e o contador do topo.
    const marcar = useMutation({
        mutationFn: async (id: string | undefined) => {
            const resultado = id ? await marcarComoLida({ id }) : await marcarTodasComoLidas()
            if (!resultado.ok) throw new Error(resultado.erro.mensagem)
        },
        onError: () => avisar.erro(NAO_MARCADA),
        onSettled: () => queryClient.invalidateQueries({ queryKey: chaveNotificacoes() })
    })

    const filtrado = Boolean(filtros.tipo || filtros.situacao)

    return (
        <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2">
                <Select
                    id="filtroSituacao"
                    label="Situação"
                    placeholder="Todas"
                    opcoes={[{ value: 'nao-lidas', label: 'Não lidas' }]}
                    value={filtros.situacao ? [filtros.situacao] : []}
                    onValueChange={(v) => navegar({ situacao: v[0], page: undefined })}
                />
                <Select
                    id="filtroTipo"
                    label="Assunto"
                    placeholder="Todos"
                    opcoes={tipos.map((t) => ({ value: t, label: ROTULO_POR_EVENTO[t] }))}
                    value={filtros.tipo ? [filtros.tipo] : []}
                    onValueChange={(v) => navegar({ tipo: v[0], page: undefined })}
                />
            </div>

            {(pagina?.naoLidas ?? 0) > 0 && (
                <div>
                    <Button
                        variant="secondary"
                        iconeInicio={<CheckSquare aria-hidden className="size-4" />}
                        loading={marcar.isPending && marcar.variables === undefined}
                        onClick={() => marcar.mutate(undefined)}
                    >
                        Marcar todas como lidas
                    </Button>
                </div>
            )}

            {erro ? (
                <Alert tom="danger" titulo="Não foi possível carregar as notificações">
                    <div className="flex flex-col items-start gap-3">
                        <p>{erro.message}</p>
                        <Button
                            variant="secondary"
                            iconeInicio={<RotateCcw aria-hidden className="size-4" />}
                            onClick={() => void refetch()}
                        >
                            Tentar novamente
                        </Button>
                    </div>
                </Alert>
            ) : carregando ? (
                <SkeletonLista linhas={6} altura="h-24" />
            ) : (
                <div className="rounded-xl border border-border bg-surface">
                    {rows.length === 0 ? (
                        <p className="p-8 text-center text-base text-neutral-500 dark:text-neutral-400">
                            {filtrado
                                ? 'Nenhuma notificação com estes filtros.'
                                : 'Você ainda não recebeu notificações.'}
                        </p>
                    ) : (
                        <ul
                            aria-label="Notificações"
                            aria-busy={atualizando || undefined}
                            className={cn('flex flex-col gap-2 p-3', atualizando && 'opacity-60 transition-opacity')}
                        >
                            {rows.map((aviso) => (
                                <li key={aviso.id}>
                                    <CartaoAviso
                                        aviso={aviso}
                                        onClick={() => {
                                            if (!aviso.lida) marcar.mutate(aviso.id)
                                        }}
                                    />
                                </li>
                            ))}
                        </ul>
                    )}
                    <TableFooter {...paginacao} />
                </div>
            )}
        </div>
    )
}
