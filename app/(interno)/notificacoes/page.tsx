import { HydrationBoundary } from '@tanstack/react-query'
import type { Metadata } from 'next'
import { Suspense } from 'react'
import { exigirSessao } from '@/src/shared/auth/sessao'
import { normalizarPaginacao } from '@/src/shared/paginacao/esquema'
import { chaveHistoricoNotificacoes } from '@/src/shared/query'
import { estadoHidratado } from '@/src/shared/query/hidratacao'
import { SkeletonLista } from '@/src/shared/ui/skeleton/skeleton'
import { lerFiltrosHistorico } from '@/src/modules/notificacoes/domain/filtros-historico'
import { listarHistorico, tiposRecebidos } from '@/src/modules/notificacoes/presentation/queries/historico'
import { ListaNotificacoes } from './lista-notificacoes'

export const metadata: Metadata = {
    title: 'Notificações — SOS Jaraguá'
}

/** Depende de quem está logado: não prerenderizável. */
export const instant = false

type Props = {
    searchParams: Promise<{ page?: string; pageSize?: string; tipo?: string; situacao?: string }>
}

/** Todas as notificações da pessoa logada; o sino mostra só as 30 mais recentes. */
export default function NotificacoesPage({ searchParams }: Props) {
    return (
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
            <header className="flex flex-col gap-1">
                <h1 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">Notificações</h1>
                <p className="text-base text-neutral-500 dark:text-neutral-400">
                    Todos os avisos que você recebeu, do mais recente ao mais antigo.
                </p>
            </header>

            <Suspense fallback={<SkeletonLista linhas={6} altura="h-24" />}>
                <Conteudo searchParams={searchParams} />
            </Suspense>
        </div>
    )
}

async function Conteudo({ searchParams }: Props) {
    const [ator, params] = await Promise.all([exigirSessao('/notificacoes'), searchParams])
    const filtros = lerFiltrosHistorico(params)
    const consulta = { ...normalizarPaginacao(params), ...filtros }
    const [pagina, tipos] = await Promise.all([
        listarHistorico(ator.userId, ator.role, consulta),
        tiposRecebidos(ator.userId)
    ])

    return (
        <HydrationBoundary state={estadoHidratado([{ chave: chaveHistoricoNotificacoes(consulta), dados: pagina }])}>
            <ListaNotificacoes filtros={filtros} tipos={tipos} />
        </HydrationBoundary>
    )
}
