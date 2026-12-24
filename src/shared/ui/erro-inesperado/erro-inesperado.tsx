'use client'

import { TriangleAlert } from 'lucide-react'
import { useEffect } from 'react'
import { Button } from '../button/button'

/**
 * Conteúdo das fronteiras de erro (`error.tsx` e `global-error.tsx`). Sem elas,
 * o Next mostra a própria tela, em inglês e sem saída para o menu.
 *
 * Exibe só o `digest`, que localiza o erro nos logs do servidor; a mensagem
 * original pode conter detalhe interno.
 */
export function ErroInesperado({ error, retry }: { error: unknown; retry: () => void }) {
    useEffect(() => {
        console.error(error)
    }, [error])

    const digest = error instanceof Error && 'digest' in error ? String(error.digest ?? '') : ''

    return (
        <div
            role="alert"
            className="mx-auto flex w-full max-w-md flex-col items-center justify-center gap-4 px-4 py-16 text-center"
        >
            <TriangleAlert aria-hidden className="size-12 text-neutral-400 dark:text-neutral-500" />
            <h1 className="text-3xl font-bold tracking-tight text-foreground">Não foi possível abrir esta página</h1>
            <p className="text-base text-neutral-500 dark:text-neutral-400">
                Ocorreu um erro inesperado. Tente de novo; se continuar, avise a coordenação.
            </p>
            {digest && <p className="text-sm text-neutral-500 dark:text-neutral-400">Código do erro: {digest}</p>}
            <Button onClick={() => retry()}>Tentar de novo</Button>
        </div>
    )
}
