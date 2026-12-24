import type { Metadata } from 'next'
import { Suspense } from 'react'
import { SkeletonLista } from '@/src/shared/ui/skeleton/skeleton'
import { MolduraAcesso } from '../moldura-acesso'
import { RedefinirSenhaForm } from './redefinir-senha-form'

export const metadata: Metadata = {
    title: 'Criar nova senha — SOS Jaraguá',
    // O endereço carrega o token: não pode seguir para outro site.
    referrer: 'no-referrer'
}

/** Destino do link enviado por e-mail (`?token=`). */
export default function RedefinirSenhaPage() {
    return (
        <MolduraAcesso>
            {/* `useSearchParams` no formulário exige um limite de Suspense. */}
            <Suspense fallback={<SkeletonLista linhas={3} />}>
                <RedefinirSenhaForm />
            </Suspense>
        </MolduraAcesso>
    )
}
