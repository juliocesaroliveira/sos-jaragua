import { HydrationBoundary } from '@tanstack/react-query'
import type { Metadata } from 'next'
import { Suspense } from 'react'
import { obterSessao } from '@/src/shared/auth/sessao'
import { SkeletonLista } from '@/src/shared/ui/skeleton/skeleton'
import { termoDeBusca } from '@/src/shared/busca/termo-busca'
import { normalizarPaginacao } from '@/src/shared/paginacao/esquema'
import { chaveEstoque } from '@/src/shared/query'
import { estadoHidratado } from '@/src/shared/query/hidratacao'
import { CATEGORIAS_ITEM, type CategoriaItem } from '@/src/modules/estoque/domain/item'
import { listarEstoque } from '@/src/modules/estoque/presentation/queries/estoque'
import { limiarEstoqueMinimoGlobal } from '@/src/shared/config/limiares-alerta'
import { TabelaEstoque } from './tabela-estoque'

export const metadata: Metadata = {
    title: 'Estoque — SOS Jaraguá'
}

type Props = {
    searchParams: Promise<{ page?: string; pageSize?: string; categoria?: string; situacao?: string; q?: string }>
}

/** EST-12 — inventário atual, servido pelo saldo materializado (NFR §4.1). */
export default function EstoquePage({ searchParams }: Props) {
    return (
        <div className="flex flex-col gap-6">
            <header className="flex flex-col gap-1">
                <h1 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">Estoque</h1>
                <p className="text-base text-neutral-500 dark:text-neutral-400">
                    Saldo atual por item, atualizado a cada entrada, saída ou descarte.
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
    const categoria = CATEGORIAS_ITEM.includes(params.categoria as CategoriaItem)
        ? (params.categoria as CategoriaItem)
        : undefined

    const filtros = {
        categoria,
        situacao: params.situacao === 'abaixo' ? ('abaixo' as const) : undefined,
        busca: termoDeBusca(params.q)
    }
    const consulta = { ...normalizarPaginacao(params), ...filtros }
    const [pagina, ator] = await Promise.all([listarEstoque(consulta), obterSessao()])
    // Só decide o que aparece; a autorização real está na action.
    const podeEditarItem = ator?.role === 'coordenador' || ator?.role === 'administrador'

    return (
        <HydrationBoundary state={estadoHidratado([{ chave: chaveEstoque(consulta), dados: pagina }])}>
            {/* Para exibir "Padrão (N)" no mínimo dos itens que herdam o global (feature 020). */}
            <TabelaEstoque
                filtros={filtros}
                limiarGlobal={limiarEstoqueMinimoGlobal()}
                podeEditarItem={podeEditarItem}
            />
        </HydrationBoundary>
    )
}
