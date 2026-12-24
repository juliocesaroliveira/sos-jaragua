'use client'

import { themeInitScript } from '@/src/shared/ui/theme/theme-provider'
import { ErroInesperado } from '@/src/shared/ui/erro-inesperado/erro-inesperado'
import '@/app/globals.css'

/**
 * Última fronteira: cobre falha no próprio layout raiz, que ela substitui. Por
 * isso traz `<html>`, estilos e tema consigo.
 */
export default function ErroGlobal(props: { error: unknown; retry: () => void }) {
    return (
        <html lang="pt-BR" suppressHydrationWarning>
            <head>
                <title>Erro inesperado — SOS Jaraguá</title>
                <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
            </head>
            <body>
                <main>
                    <ErroInesperado {...props} />
                </main>
            </body>
        </html>
    )
}
