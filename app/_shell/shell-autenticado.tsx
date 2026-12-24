import 'server-only'
import type { ReactNode } from 'react'
import { itensDeNavegacao } from '@/src/shared/auth/navegacao'
import { ROTULO_ROLE } from '@/src/shared/auth/roles'
import type { SessaoAtor } from '@/src/shared/auth/sessao'
import { QueryProvider } from '@/src/shared/query'
import { AppShell } from '@/src/shared/ui/shell/app-shell'
import { lerEstadoNotificacoes } from '@/src/modules/notificacoes/presentation/queries/notificacoes'
import { SinoNotificacoes } from '../(interno)/sino-notificacoes'

/**
 * Montagem do shell autenticado a partir de um ator já resolvido.
 *
 * Extraído de `(interno)/layout.tsx` porque **dois** lugares precisam dele em
 * posições diferentes da árvore: o layout da área autenticada e a página de
 * endereço não encontrado da raiz, que não tem layout de área aplicável
 * (specs/003-not-found-page/research.md D1).
 *
 * **Recebe `ator` por prop em vez de buscá-lo** (contrato S-01): os dois
 * chamadores obtêm a sessão de formas incompatíveis — o layout usa
 * `exigirSessao()`, que redireciona quem não tem; a página de erro usa
 * `obterSessao()`, que aceita `null` e muda a apresentação. Uma página de erro
 * que redireciona seria defeito, não proteção.
 *
 * **Traz o `QueryProvider` consigo**: o sino depende dele, e um chamador que o
 * esquecesse derrubaria a página inteira, como acontecia no 404.
 *
 * Fica em `app/_shell/` e não no barrel do design system porque é `server-only`
 * e consulta o módulo de notificações — `src/shared/ui/index.ts` é importado
 * livremente por Client Components.
 */
export async function ShellAutenticado({ ator, children }: { ator: SessaoAtor; children: ReactNode }) {
    // Notificações são por-usuário e nunca cacheadas (DESIGN.md §7). Valem para
    // todos os perfis, não só staff (feature 002, research D5).
    //
    // A partir de 012-notificacoes-tempo-real estes dois valores são a
    // **semente** do cache do cliente, não mais a única fonte: o sino passa a se
    // reconsultar sozinho a cada 30s com a aba visível. Resolvê-los aqui
    // continua valendo a pena — é o que evita abrir o sino vazio e só então
    // disparar a primeira consulta. Lista, contador e versão saem de uma
    // consulta só.
    const estado = await lerEstadoNotificacoes(ator.userId, ator.role)

    return (
        <QueryProvider>
            <AppShell
                nome={ator.nome}
                // Filtrado no servidor: o cliente recebe só o que já pode ver.
                itens={itensDeNavegacao(ator.role)}
                rotuloRole={ROTULO_ROLE[ator.role]}
                notificacoes={<SinoNotificacoes {...estado} />}
            >
                {children}
            </AppShell>
        </QueryProvider>
    )
}
