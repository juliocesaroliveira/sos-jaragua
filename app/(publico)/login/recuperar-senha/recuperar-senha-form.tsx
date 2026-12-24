'use client'

import Link from 'next/link'
import { useState } from 'react'
import { ArrowLeft, Mail } from 'lucide-react'
import { authClient } from '@/src/shared/auth/client'
import { MENSAGEM_MUITAS_TENTATIVAS, MENSAGEM_SEM_RESPOSTA } from '@/src/shared/auth/mensagens-login'
import { ROTA_PUBLICA } from '@/src/shared/auth/rotas'
import { email, useFormulario } from '@/src/shared/formulario'
import { z } from '@/src/shared/validacao/zod-ptbr'
import { Alert } from '@/src/shared/ui/alert/alert'
import { Button } from '@/src/shared/ui/button/button'
import { Formulario } from '@/src/shared/ui/formulario/formulario'
import { Input } from '@/src/shared/ui/input/input'

const esquema = z.object({ email: email() })

type DadosFormulario = z.infer<typeof esquema>

export function RecuperarSenhaForm({ emailDisponivel }: { emailDisponivel: boolean }) {
    const [enviado, setEnviado] = useState(false)
    const [erro, setErro] = useState<string | null>(null)
    const {
        register,
        handleSubmit,
        formState: { errors, isSubmitting }
    } = useFormulario(esquema)

    async function pedir(dados: DadosFormulario) {
        setErro(null)
        try {
            const { error } = await authClient.requestPasswordReset({ email: dados.email })
            if (error) {
                setErro(error.status === 429 ? MENSAGEM_MUITAS_TENTATIVAS : MENSAGEM_SEM_RESPOSTA)
                return
            }
            setEnviado(true)
        } catch {
            setErro(MENSAGEM_SEM_RESPOSTA)
        }
    }

    return (
        <div className="flex flex-col gap-6">
            <h2 className="text-xl font-semibold text-foreground">Recuperar senha</h2>

            {erro && <Alert tom="danger" titulo={erro} />}

            {!emailDisponivel ? (
                <Alert tom="info" titulo="Peça uma nova senha a um administrador">
                    A recuperação por e-mail ainda não está disponível. Um administrador da Defesa Civil pode definir
                    uma nova senha para você.
                </Alert>
            ) : enviado ? (
                // A mesma resposta exista ou não a conta: a tela não pode
                // revelar quais e-mails estão cadastrados.
                <Alert tom="success" titulo="Confira seu e-mail">
                    Se houver uma conta ativa com esse endereço, você receberá uma mensagem em alguns minutos. Olhe
                    também a caixa de spam. O link vale por 1 hora.
                </Alert>
            ) : (
                <Formulario onSubmit={handleSubmit(pedir)} className="flex flex-col gap-4">
                    <Input
                        id="email"
                        label="E-mail"
                        type="email"
                        autoComplete="email"
                        inputMode="email"
                        obrigatorio
                        apoio="Enviaremos um link para você criar uma nova senha."
                        erro={errors.email?.message}
                        {...register('email')}
                    />
                    <Button
                        type="submit"
                        iconeInicio={<Mail className="size-4" />}
                        size="lg"
                        fullWidth
                        loading={isSubmitting}
                    >
                        Enviar link
                    </Button>
                </Formulario>
            )}

            <Link
                href={ROTA_PUBLICA}
                className="inline-flex min-h-11 items-center gap-2 self-start text-sm font-medium text-foreground underline underline-offset-4"
            >
                <ArrowLeft aria-hidden className="size-4" />
                Voltar ao login
            </Link>
        </div>
    )
}
