'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { Check } from 'lucide-react'
import { authClient } from '@/src/shared/auth/client'
import { MENSAGEM_MUITAS_TENTATIVAS, MENSAGEM_SEM_RESPOSTA } from '@/src/shared/auth/mensagens-login'
import { ROTA_PUBLICA, ROTA_RECUPERAR_SENHA } from '@/src/shared/auth/rotas'
import { senha, useFormulario } from '@/src/shared/formulario'
import { z } from '@/src/shared/validacao/zod-ptbr'
import { Alert } from '@/src/shared/ui/alert/alert'
import { Button } from '@/src/shared/ui/button/button'
import { Formulario } from '@/src/shared/ui/formulario/formulario'
import { Password } from '@/src/shared/ui/password/password'

const esquema = z.object({ novaSenha: senha() })

type DadosFormulario = z.infer<typeof esquema>

export function RedefinirSenhaForm() {
    const router = useRouter()
    const token = useSearchParams().get('token')
    const [linkInvalido, setLinkInvalido] = useState(!token)
    const [erro, setErro] = useState<string | null>(null)
    const {
        register,
        handleSubmit,
        formState: { errors, isSubmitting }
    } = useFormulario(esquema)

    async function salvar(dados: DadosFormulario) {
        setErro(null)
        try {
            const { error } = await authClient.resetPassword({ newPassword: dados.novaSenha, token: token! })
            if (!error) {
                // `replace`: o link já foi gasto, e "voltar" não deve trazê-lo.
                router.replace(`${ROTA_PUBLICA}?motivo=senha-redefinida`)
                return
            }
            if (error.code === 'INVALID_TOKEN') setLinkInvalido(true)
            else if (error.code === 'PASSWORD_TOO_LONG') setErro('A senha deve ter no máximo 128 caracteres.')
            else setErro(error.status === 429 ? MENSAGEM_MUITAS_TENTATIVAS : MENSAGEM_SEM_RESPOSTA)
        } catch {
            setErro(MENSAGEM_SEM_RESPOSTA)
        }
    }

    return (
        <div className="flex flex-col gap-6">
            <h2 className="text-xl font-semibold text-foreground">Criar nova senha</h2>

            {linkInvalido ? (
                <>
                    <Alert tom="warning" titulo="Este link não vale mais">
                        Ele expira em 1 hora e só pode ser usado uma vez. Peça outro para continuar.
                    </Alert>
                    <Link
                        href={ROTA_RECUPERAR_SENHA}
                        className="inline-flex min-h-11 items-center self-start text-sm font-medium text-foreground underline underline-offset-4"
                    >
                        Pedir outro link
                    </Link>
                </>
            ) : (
                <>
                    {erro && <Alert tom="danger" titulo={erro} />}
                    <Formulario onSubmit={handleSubmit(salvar)} className="flex flex-col gap-4">
                        <Password
                            id="novaSenha"
                            label="Nova senha"
                            autoComplete="new-password"
                            obrigatorio
                            apoio="Mínimo de 8 caracteres. Você sairá de todos os aparelhos em que estiver conectado."
                            erro={errors.novaSenha?.message}
                            {...register('novaSenha')}
                        />
                        <Button
                            type="submit"
                            iconeInicio={<Check className="size-4" />}
                            size="lg"
                            fullWidth
                            loading={isSubmitting}
                        >
                            Salvar nova senha
                        </Button>
                    </Formulario>
                </>
            )}
        </div>
    )
}
