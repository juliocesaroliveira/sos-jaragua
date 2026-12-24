'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useState } from 'react'
import { ArrowLeft, LogIn, LockOpen } from 'lucide-react'
import { z } from '@/src/shared/validacao/zod-ptbr'
import { email, senha, useFormulario } from '@/src/shared/formulario'
import { signIn } from '@/src/shared/auth/client'
import type { ProvedorSocial } from '@/src/shared/auth/provedores-sociais'
import {
    CODIGO_CONTA_DESATIVADA,
    MENSAGEM_CONTA_DESATIVADA,
    MENSAGEM_SEM_RESPOSTA,
    mensagemErroLogin
} from '@/src/shared/auth/mensagens-login'
import { ROTA_PUBLICA, ROTA_RECUPERAR_SENHA, destinoPosLogin } from '@/src/shared/auth/rotas'
import { Alert } from '@/src/shared/ui/alert/alert'
import { Button } from '@/src/shared/ui/button/button'
import { cn } from '@/src/shared/ui/cn'
import { Formulario } from '@/src/shared/ui/formulario/formulario'
import { Input } from '@/src/shared/ui/input/input'
import { Password } from '@/src/shared/ui/password/password'
import { IconeFacebook, IconeGoogle } from './icones-provedor'

const esquema = z.object({
    email: email(),
    senha: senha()
})

type DadosFormulario = z.infer<typeof esquema>

/**
 * Dois estados de exibição, sem navegação entre eles (FR-011): `'opcoes'` é o
 * estado inicial (provedores sociais configurados + usuário e senha);
 * `'credenciais'` é o formulário de e-mail/senha com Voltar/Acessar.
 *
 * Sem nenhum provedor social configurado, `'opcoes'` teria um único botão
 * levando a outra tela: a página abre direto em `'credenciais'`, sem "Voltar"
 * (specs/020-resolver-pendencias, contracts/entrada-publica.md C-02).
 */
type ModoLogin = 'opcoes' | 'credenciais'

const NOME_PROVEDOR: Record<ProvedorSocial, string> = {
    google: 'Google',
    facebook: 'Facebook'
}

/**
 * Recusas do login social traduzidas (011-auto-cadastro-provedor, FR-005a e
 * FR-007). O better-auth aborta o callback OAuth redirecionando para
 * `errorCallbackURL` com `?error=<código>`; sem este mapa o candidato via um
 * erro cru em inglês, ou nada, e não tinha como saber o que fazer.
 *
 * `account_not_linked` é o caso mais provável na prática: o e-mail já tem conta
 * criada com senha, e a vinculação automática exige e-mail verificado
 * localmente — verificação que o projeto ainda não faz. Manter esse gate é
 * decisão de segurança deliberada (research.md D4), então o caminho de saída
 * precisa ser explicado, não escondido.
 */
const MENSAGEM_POR_ERRO_SOCIAL: Record<string, string> = {
    [CODIGO_CONTA_DESATIVADA]: MENSAGEM_CONTA_DESATIVADA,
    account_not_linked:
        'Este e-mail já tem conta no sistema, criada com senha. Entre com e-mail e senha para continuar.',
    email_not_found:
        'O provedor não informou seu e-mail, que é necessário para criar sua conta. Use outra forma de acesso ou libere o e-mail nas permissões do provedor.',
    unable_to_link_account:
        'Não foi possível vincular esta conta ao seu acesso. Entre com e-mail e senha para continuar.'
}

const ERRO_SOCIAL_GENERICO = 'Não foi possível concluir o acesso pelo provedor. Tente novamente ou use e-mail e senha.'

/**
 * `provedores` vem do servidor (`page.tsx`): só os provedores com credencial
 * completa no ambiente. Um botão sem credencial falharia no clique
 * (specs/020-resolver-pendencias, FR-010).
 */
export function LoginForm({ provedores }: { provedores: ProvedorSocial[] }) {
    const router = useRouter()
    const params = useSearchParams()
    // A home serve a todos os papéis (ela é montada a partir da sessão). Este
    // formulário roda no cliente antes de a sessão existir, então não teria como
    // escolher um destino por papel — fixar `/dashboard` aqui mandava `usuario`
    // e `voluntario` direto para `/sem-permissao`.
    const destino = destinoPosLogin(params.get('redirecionar'))
    const expirouPorInatividade = params.get('motivo') === 'expirado'
    const senhaRedefinida = params.get('motivo') === 'senha-redefinida'

    // Recusa do callback OAuth: chega como `?error=<código>` porque passamos
    // `errorCallbackURL` abaixo. Sem isso o better-auth redirecionaria para a
    // própria página de erro da biblioteca, em inglês e fora do nosso layout.
    const codigoErroSocial = params.get('error')
    const erroSocial = codigoErroSocial ? (MENSAGEM_POR_ERRO_SOCIAL[codigoErroSocial] ?? ERRO_SOCIAL_GENERICO) : null

    const temProvedorSocial = provedores.length > 0
    const [modo, setModo] = useState<ModoLogin>(temProvedorSocial && !senhaRedefinida ? 'opcoes' : 'credenciais')
    const [erroServidor, setErroServidor] = useState<string | null>(null)
    const [carregandoSocial, setCarregandoSocial] = useState<'google' | 'facebook' | null>(null)

    const {
        register,
        handleSubmit,
        reset,
        formState: { errors, isSubmitting }
    } = useFormulario(esquema)

    async function entrar(dados: DadosFormulario) {
        setErroServidor(null)
        const error = await signIn
            .email({ email: dados.email, password: dados.senha })
            .then((r) => r.error)
            // Sem rede o cliente lança em vez de devolver o erro.
            .catch(() => ({ status: 0, code: undefined }))
        if (error) {
            /*
              Erro **geral**, nunca fixado no campo de e-mail — e é uma decisão
              de segurança, não uma limitação (016-formularios-rhf-zod, FR-012).
              Uma mensagem sob o campo de e-mail diria "esta conta existe, a
              senha é que está errada", entregando de graça a metade difícil de
              um ataque de enumeração de contas. Genérica, ela não distingue os
              dois casos.
            */
            setErroServidor(mensagemErroLogin(error))
            return
        }
        router.push(destino)
        router.refresh()
    }

    async function entrarComRedeSocial(provider: 'google' | 'facebook') {
        setErroServidor(null)
        setCarregandoSocial(provider)
        // O destino vai junto na recusa, para o próximo acesso ainda chegar lá.
        const retorno = `${ROTA_PUBLICA}?${new URLSearchParams({ redirecionar: destino })}`
        const error = await signIn
            .social({
                provider,
                callbackURL: destino,
                // Traz a recusa de volta para esta tela, em pt-BR, em vez de largar
                // o usuário na página de erro padrão do better-auth (FR-005a).
                errorCallbackURL: retorno
            })
            .then((r) => r.error)
            .catch(() => ({ status: 0 }))
        if (error) {
            setErroServidor(MENSAGEM_SEM_RESPOSTA)
            setCarregandoSocial(null)
        }
    }

    function usarUsuarioESenha() {
        setErroServidor(null)
        setModo('credenciais')
    }

    /** Retorna ao estado inicial e descarta os campos preenchidos (FR-007). */
    function voltar() {
        setErroServidor(null)
        reset()
        setModo('opcoes')
    }

    return (
        <div className="flex flex-col gap-6">
            {expirouPorInatividade && (
                <Alert tom="warning" titulo="Sessão encerrada por inatividade">
                    Por segurança, sessões da Defesa Civil expiram após um período sem uso. Entre novamente para
                    continuar.
                </Alert>
            )}

            {senhaRedefinida && !erroServidor && (
                <Alert tom="success" titulo="Senha alterada">
                    Entre com a nova senha.
                </Alert>
            )}

            {erroSocial && !erroServidor && <Alert tom="danger" titulo={erroSocial} />}

            {erroServidor && <Alert tom="danger" titulo={erroServidor} />}

            {/*
              Os dois estados ocupam a **mesma célula de grid**, empilhados: a
              altura do bloco passa a ser a do mais alto, sempre, e trocar de
              estado não muda a altura do cartão. É isso que permite a
              `page.tsx` centralizar verticalmente sem o cartão saltar (FR-020).

              Por que não um `min-h` fixo: os dois estados diferem 36px no
              desktop, mas no celular o parágrafo de transparência quebra em
              mais linhas e a diferença cresce. Qualquer número escolhido estaria
              certo em uma largura e errado nas outras; o `grid` mede sozinho, em
              todas.

              O estado inativo continua no DOM para reservar a altura, mas sai de
              cena por completo: `invisible` o tira da ordem de tabulação,
              `inert` o remove de interação e da árvore de acessibilidade. Não é
              conteúdo escondido que ainda responde — é espaço reservado.

              `key={modo}` no formulário é o que preserva a FR-031: como o
              formulário deixou de ser montado e desmontado pela troca de estado,
              sem a `key` o campo de senha manteria a visibilidade revelada ao
              voltar para as opções e retornar. Com ela, React remonta a cada
              troca e a senha volta mascarada.
            */}
            <div className="grid grid-cols-1 *:col-start-1 *:row-start-1">
                {temProvedorSocial && (
                    <div
                        className={cn('flex flex-col gap-3', modo !== 'opcoes' && 'invisible')}
                        inert={modo !== 'opcoes'}
                    >
                        {provedores.includes('google') && (
                            <Button
                                variant="secondary"
                                iconeInicio={<IconeGoogle className="size-5" />}
                                size="lg"
                                fullWidth
                                loading={carregandoSocial === 'google'}
                                onClick={() => entrarComRedeSocial('google')}
                            >
                                Acessar com Google
                            </Button>
                        )}
                        {provedores.includes('facebook') && (
                            <Button
                                variant="secondary"
                                iconeInicio={<IconeFacebook className="size-5" />}
                                size="lg"
                                fullWidth
                                loading={carregandoSocial === 'facebook'}
                                onClick={() => entrarComRedeSocial('facebook')}
                            >
                                Acessar com Facebook
                            </Button>
                        )}
                        {/*
                      Separador entre os dois níveis de acesso
                      (014-redesign-tela-login, FR-004). Antes os três botões
                      eram uma pilha uniforme e nada dizia que o terceiro é de
                      outra natureza — a hierarquia existia só na variante do
                      botão, que é sutil demais para ser lida de relance.

                      `aria-hidden` no conjunto: "ou" é pista visual de
                      agrupamento. Para quem usa leitor de tela, os rótulos dos
                      botões já distinguem as opções, e um "ou" solto entre eles
                      só acrescentaria ruído.
                    */}
                        <div aria-hidden className="flex items-center gap-3 py-1">
                            <span className="h-px flex-1 bg-border" />
                            <span className="text-xs font-medium uppercase tracking-wider text-neutral-500 dark:text-neutral-400">
                                ou
                            </span>
                            <span className="h-px flex-1 bg-border" />
                        </div>

                        <Button
                            variant="primary"
                            iconeInicio={<LockOpen className="size-4" />}
                            size="lg"
                            fullWidth
                            onClick={usarUsuarioESenha}
                        >
                            Usar usuário e senha
                        </Button>

                        {/*
                      FR-010 — transparência antes do redirecionamento: a pessoa
                      precisa saber o que sai da conta dela antes de autorizar,
                      não depois, na tela de consentimento do provedor.

                      Recua para `text-xs` e tom secundário (FR-004): é conteúdo
                      informativo e não pode competir com as ações. O contraste
                      de `neutral-500`/`neutral-400` sobre a superfície do cartão
                      permanece acima de 4.5:1 nos dois temas (§1.6).
                    */}
                        <p className="text-xs text-neutral-500 dark:text-neutral-400">
                            Ao entrar com {provedores.map((p) => NOME_PROVEDOR[p]).join(' ou ')}, recebemos apenas seu
                            nome e e-mail para criar sua conta.
                        </p>
                    </div>
                )}

                <Formulario
                    key={modo}
                    onSubmit={handleSubmit(entrar)}
                    className={cn('flex flex-col gap-4', modo !== 'credenciais' && 'invisible')}
                    inert={modo !== 'credenciais'}
                >
                    <Input
                        id="email"
                        label="E-mail"
                        type="email"
                        autoComplete="email"
                        inputMode="email"
                        obrigatorio
                        erro={errors.email?.message}
                        {...register('email')}
                    />
                    <Password
                        id="senha"
                        label="Senha"
                        autoComplete="current-password"
                        obrigatorio
                        erro={errors.senha?.message}
                        {...register('senha')}
                    />
                    <Link
                        href={ROTA_RECUPERAR_SENHA}
                        className="inline-flex min-h-11 items-center self-start text-sm font-medium text-foreground underline underline-offset-4"
                    >
                        Esqueci minha senha
                    </Link>
                    <div className="flex flex-col gap-2 sm:flex-row">
                        {/* Sem provedor social não há tela de opções para voltar. */}
                        {temProvedorSocial && (
                            <Button
                                type="button"
                                variant="secondary"
                                iconeInicio={<ArrowLeft className="size-4" />}
                                size="lg"
                                fullWidth
                                onClick={voltar}
                            >
                                Voltar
                            </Button>
                        )}
                        <Button
                            type="submit"
                            iconeInicio={<LogIn className="size-4" />}
                            size="lg"
                            fullWidth
                            loading={isSubmitting}
                        >
                            Acessar
                        </Button>
                    </div>
                </Formulario>
            </div>
        </div>
    )
}
