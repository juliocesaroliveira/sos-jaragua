import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { Suspense } from 'react'
import { obterSessao } from '@/src/shared/auth/sessao'
import { AREA_PADRAO } from '@/src/shared/auth/rotas'
import { provedoresSociaisConfigurados } from '@/src/shared/auth/provedores-sociais'
import { SkeletonLista } from '@/src/shared/ui/skeleton/skeleton'
import { LoginForm } from './login-form'
import { MolduraAcesso } from './moldura-acesso'

export const metadata: Metadata = {
    title: 'Entrar — SOS Jaraguá'
}

/**
 * Checa sessão a cada requisição para redirecionar quem já está autenticado
 * (FR-003) — dado derivado de sessão, não prerenderizável (DESIGN.md §7).
 */
export const instant = false

/**
 * Tela de login (014-redesign-tela-login).
 *
 * Composição em três camadas (`contracts/tela-login.md`):
 *
 * 1. Fundo decorativo, fora do fluxo — `FundoLogin`
 * 2. Scrim de contraste, dentro do mesmo componente
 * 3. Conteúdo, no fluxo: painel institucional e cartão de acesso
 *
 * Duas composições distintas, separadas em `lg`:
 *
 * - **Base**: coluna única. Marca compacta acima, cartão abaixo. Sem
 *   translucidez e **sem desfoque** — não há fotografia atrás no celular, e
 *   `backdrop-filter` é caro em Android de baixo custo (research.md D1).
 * - **`lg`+**: duas zonas lado a lado, cartão translúcido sobre a fotografia.
 *
 * `min-h-dvh` e não `h-dvh`: em celular na horizontal (~360×400) o conteúdo não
 * cabe, e precisa rolar em vez de ser cortado.
 */
export default async function LoginPage() {
    // Usuário já autenticado não deve ver o formulário de login (FR-003).
    const ator = await obterSessao()
    if (ator) redirect(AREA_PADRAO)

    return (
        <MolduraAcesso>
            {/* `useSearchParams` no formulário exige um limite de Suspense. */}
            <Suspense fallback={<SkeletonLista linhas={4} />}>
                {/*
                  Só os provedores com credencial completa: a lista
                  é calculada aqui, no servidor, porque as variáveis
                  não chegam ao cliente (specs/020, FR-010).
                */}
                <LoginForm provedores={provedoresSociaisConfigurados()} />
            </Suspense>
        </MolduraAcesso>
    )
}
