import type { Metadata } from 'next'
import { Suspense } from 'react'
import { limiarEstoqueMinimoGlobal } from '@/src/shared/config/limiares-alerta'
import { buscarItemComSaldo } from '@/src/modules/estoque/presentation/queries/estoque'
import { SkeletonLista } from '@/src/shared/ui/skeleton/skeleton'
import { z } from '@/src/shared/validacao/zod-ptbr'
import { EntradaForm } from './entrada-form'

export const metadata: Metadata = {
    title: 'Entrada de doações — SOS Jaraguá'
}

/**
 * BR-EST-01 / DESIGN.md §9.1 — recebimento de materiais (EST-04).
 *
 * Item e kit de destinação são escolhidos por Lookup (021), que busca sob
 * demanda. A única leitura no servidor é a do `?item=`: o atalho do painel de
 * crise abre a tela com o item em falta já escolhido.
 */
type Props = { searchParams: Promise<{ item?: string | string[] }> }

export default function EntradaPage({ searchParams }: Props) {
    return (
        <div className="flex flex-col gap-6">
            <header className="flex flex-col gap-1">
                <h1 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">Entrada de doações</h1>
                <p className="text-base text-neutral-500 dark:text-neutral-400">
                    Registre os materiais recebidos no centro de distribuição.
                </p>
            </header>

            <Suspense fallback={<SkeletonLista linhas={6} />}>
                <Formulario searchParams={searchParams} />
            </Suspense>
        </div>
    )
}

async function Formulario({ searchParams }: Props) {
    // Id malformado ou de item apagado abre o formulário vazio: é um atalho.
    const id = z
        .string()
        .uuid()
        .safeParse((await searchParams).item)
    const itemInicial = id.success ? await buscarItemComSaldo(id.data) : null

    return (
        <EntradaForm
            // Outro item na URL é outro formulário.
            key={itemInicial?.id ?? 'vazio'}
            // Para o texto de apoio do mínimo do item novo (feature 020).
            limiarGlobal={limiarEstoqueMinimoGlobal()}
            itemInicial={itemInicial}
        />
    )
}
