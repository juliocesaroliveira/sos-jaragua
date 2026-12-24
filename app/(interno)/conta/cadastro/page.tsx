import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { exigirSessao } from '@/src/shared/auth/sessao'
import { Alert } from '@/src/shared/ui/alert/alert'
import { SkeletonLista } from '@/src/shared/ui/skeleton/skeleton'
import { meuCadastro } from '@/src/modules/voluntariado/presentation/queries/conta'
import { listarHabilidades } from '@/src/modules/voluntariado/presentation/queries/lookups'
import { CadastroForm } from './cadastro-form'

export const metadata: Metadata = {
    title: 'Atualizar meu cadastro — SOS Jaraguá'
}

/** Mesma razão de `/conta`: depende da sessão e mostra dados completos ao titular. */
export const instant = false

const CLASSE_LINK = 'font-medium text-primary-700 underline dark:text-primary-300'

/** O voluntário mantém contato, disponibilidade e habilidades em dia, sem nova triagem. */
export default function AtualizarCadastroPage() {
    return (
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
            <header className="flex flex-col gap-1">
                <h1 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">
                    Atualizar meu cadastro
                </h1>
                <p className="text-base text-neutral-500 dark:text-neutral-400">
                    As mudanças valem na hora, sem nova triagem. Para corrigir nome, CPF ou data de nascimento, fale com
                    a coordenação.
                </p>
            </header>

            <Suspense fallback={<SkeletonLista linhas={6} altura="h-16" />}>
                <Conteudo />
            </Suspense>
        </div>
    )
}

async function Conteudo() {
    const ator = await exigirSessao('/conta/cadastro')
    const [cadastro, habilidades] = await Promise.all([meuCadastro(ator.userId), listarHabilidades()])

    if (cadastro === 'ilegivel') {
        return (
            <Alert tom="warning" titulo="Seus dados não puderam ser lidos">
                Isso indica um problema de configuração do sistema. Avise a coordenação antes de alterar o cadastro.
            </Alert>
        )
    }

    if (!cadastro || cadastro.anonimizado) {
        return (
            <Alert tom="info" titulo="Você ainda não tem cadastro de voluntário">
                <Link href="/voluntariado/candidatura" className={CLASSE_LINK}>
                    Quero ser voluntário
                </Link>
            </Alert>
        )
    }

    if (cadastro.status === 'rejeitado') {
        return (
            <Alert tom="warning" titulo="Sua candidatura não foi aprovada">
                <p className="mb-3">Corrija os dados no próprio formulário de candidatura e envie de novo.</p>
                <Link href="/voluntariado/candidatura" className={CLASSE_LINK}>
                    Revisar e reenviar
                </Link>
            </Alert>
        )
    }

    return <CadastroForm dados={cadastro.dados} habilidades={habilidades} />
}
