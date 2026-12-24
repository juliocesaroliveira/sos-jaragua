import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { obterSessao } from '@/src/shared/auth/sessao'
import { Alert } from '@/src/shared/ui/alert/alert'
import { SkeletonLista } from '@/src/shared/ui/skeleton/skeleton'
import { listarHabilidades } from '@/src/modules/voluntariado/presentation/queries/lookups'
import { buscarMinhaCandidatura } from '@/src/modules/voluntariado/presentation/queries/atividades'
import { dadosDaConta, meuCadastro } from '@/src/modules/voluntariado/presentation/queries/conta'
import { CandidaturaForm } from './candidatura-form'

export const metadata: Metadata = {
    title: 'Quero ser voluntário — SOS Jaraguá'
}

/**
 * Formulário de candidatura (VOL-02, BRD §3.1).
 *
 * O envio exige conta: `voluntario_perfil` é uma extensão 1:1 de `user`
 * (DB_SCHEMA.md §4.2), e é o `user.id` que a triagem promove a `voluntario`.
 * O caminho de visitante deslogado permanece como defesa, mas hoje não é
 * alcançável: a rota está sob `(interno)`, e o `proxy.ts` já a protegia pelo
 * modelo deny-by-default.
 *
 * Topbar e navegação vêm do `(interno)/layout.tsx` — a página é só conteúdo.
 */
export default function CandidaturaPage() {
    return (
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 py-4">
            <div className="flex flex-col gap-2">
                <h1 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">Quero ser voluntário</h1>
                <p className="text-base text-neutral-600 dark:text-neutral-300">
                    Preencha seus dados. A Defesa Civil de Jaraguá do Sul faz a triagem e entra em contato pelo e-mail
                    cadastrado.
                </p>
            </div>

            <Suspense fallback={<SkeletonLista linhas={6} altura="h-16" />}>
                <ConteudoCandidatura />
            </Suspense>
        </div>
    )
}

async function ConteudoCandidatura() {
    const ator = await obterSessao()

    if (!ator) {
        return (
            <Alert tom="info" titulo="Entre na sua conta para continuar">
                <p className="mb-3">
                    A candidatura fica vinculada à sua conta — é por ela que avisamos o resultado da triagem e as
                    atividades atribuídas.
                </p>
                {/*
                  Só "Entrar". A tela `/cadastro` foi removida da aplicação, e
                  com ela o botão "Criar conta" que ficava ao lado: quem não tem
                  conta a cria entrando por Google ou Facebook, que é o
                  auto-cadastro de `011-auto-cadastro-provedor` — e esse caminho
                  parte da própria tela de login.
                */}
                <Link
                    href="/login?redirecionar=%2Fvoluntariado%2Fcandidatura"
                    className="inline-flex h-11 items-center justify-center rounded-lg bg-primary-600 px-4 font-medium text-primary-foreground dark:bg-primary-500"
                >
                    Entrar
                </Link>
            </Alert>
        )
    }

    const [habilidades, candidatura] = await Promise.all([listarHabilidades(), buscarMinhaCandidatura(ator.userId)])

    // Só quem reenvia recebe os dados de volta: nos outros estados o formulário
    // nem aparece, e não há por que mandar o CPF ao navegador.
    const cadastroAnterior = candidatura?.status === 'rejeitado' ? await dadosDoReenvio(ator.userId) : null

    return (
        <CandidaturaForm
            habilidades={habilidades}
            statusAtual={candidatura?.status}
            motivoRejeicao={candidatura?.motivoRejeicao}
            email={ator.email}
            /*
             * No reenvio, o nome já confirmado na candidatura anterior vence o
             * rótulo social da conta (011-auto-cadastro-provedor, data-model.md
             * R3): quem corrigiu "Ju Oliveira" para o nome civil uma vez não
             * pode ver a correção desfeita ao revisar o formulário.
             */
            cadastroAnterior={cadastroAnterior}
            nomeInicial={candidatura?.nomeCompleto ?? ator.nome}
            dataNascimentoDaConta={ator.dataNascimento}
        />
    )
}

/**
 * Dados do próprio titular, sem passar por cache. `null` quando foram eliminados
 * ou não podem ser lidos: o formulário abre em branco, como no primeiro envio.
 */
async function dadosDoReenvio(userId: string) {
    const [cadastro, conta] = await Promise.all([meuCadastro(userId), dadosDaConta(userId)])
    if (!cadastro || cadastro === 'ilegivel' || cadastro.anonimizado) return null
    return { ...cadastro.dados, cpf: conta?.cpf ?? '' }
}
