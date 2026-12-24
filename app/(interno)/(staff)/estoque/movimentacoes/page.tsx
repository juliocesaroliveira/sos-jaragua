import { HydrationBoundary } from '@tanstack/react-query'
import type { Metadata } from 'next'
import { Suspense } from 'react'
import { obterSessao } from '@/src/shared/auth/sessao'
import { termoDeBusca } from '@/src/shared/busca/termo-busca'
import { normalizarPaginacao } from '@/src/shared/paginacao/esquema'
import { chaveMovimentacoes } from '@/src/shared/query'
import { estadoHidratado } from '@/src/shared/query/hidratacao'
import { SkeletonLista } from '@/src/shared/ui/skeleton/skeleton'
import { TIPOS_MOVIMENTO, podeEstornar } from '@/src/modules/estoque/domain/estorno'
import { listarMovimentacoes } from '@/src/modules/estoque/presentation/queries/movimentacoes'
import { TabelaMovimentacoes } from './tabela-movimentacoes'

export const metadata: Metadata = {
    title: 'Movimentações — SOS Jaraguá'
}

type Props = {
    searchParams: Promise<{ page?: string; pageSize?: string; tipo?: string; situacao?: string; q?: string }>
}

/** Histórico de lançamentos e estorno (specs/027-estorno-estoque). */
export default function MovimentacoesPage({ searchParams }: Props) {
    return (
        <div className="flex flex-col gap-6">
            <header className="flex flex-col gap-1">
                <h1 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">Movimentações</h1>
                <p className="text-base text-neutral-500 dark:text-neutral-400">
                    Entradas, saídas e descartes lançados. Um lançamento errado pode ser estornado aqui.
                </p>
            </header>

            <Suspense fallback={<SkeletonLista linhas={6} />}>
                <Conteudo searchParams={searchParams} />
            </Suspense>
        </div>
    )
}

async function Conteudo({ searchParams }: Props) {
    const params = await searchParams
    const filtros = {
        tipo: TIPOS_MOVIMENTO.find((t) => t === params.tipo),
        situacao: (['validos', 'estornados'] as const).find((s) => s === params.situacao),
        busca: termoDeBusca(params.q)
    }
    const consulta = { ...normalizarPaginacao(params), ...filtros }
    const [pagina, ator] = await Promise.all([listarMovimentacoes(consulta), obterSessao()])

    return (
        <HydrationBoundary state={estadoHidratado([{ chave: chaveMovimentacoes(consulta), dados: pagina }])}>
            <TabelaMovimentacoes
                filtros={filtros}
                // Só decide o que aparece; a autorização real está na action.
                tiposEstornaveis={TIPOS_MOVIMENTO.filter((t) => ator && podeEstornar(t, ator.role))}
            />
        </HydrationBoundary>
    )
}
