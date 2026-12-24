import { after } from 'next/server'
import { betterAuth } from 'better-auth'
import { APIError } from 'better-auth/api'
import { RegistrarAutoCadastroUseCase } from '@/src/modules/identidade/application/use-cases/registrar-auto-cadastro'
import {
    EnviarRedefinicaoSenhaUseCase,
    auditarSenhaRedefinida
} from '@/src/modules/identidade/application/use-cases/redefinir-senha'
import { criarUsuarioRepository } from '@/src/modules/identidade/infrastructure/drizzle/usuario-repository'
import { emailConta } from '@/src/modules/identidade/infrastructure/email/email-conta'
import { CODIGO_CONTA_DESATIVADA, MENSAGEM_CONTA_DESATIVADA } from './mensagens-login'
import { opcoesAuth } from './opcoes'
import { ROLE_PADRAO, ehRole } from './roles'

/**
 * Contexto mínimo que o hook de criação de usuário consome. Declarado
 * localmente em vez de importar o tipo do better-auth porque só precisamos de
 * três campos opcionais — e todos podem faltar (o hook também roda em cadastro
 * por e-mail e senha, onde não há `params.id` de provedor).
 */
type ContextoCriacao = {
    params?: { id?: string }
    headers?: Headers
} | null

/**
 * Adapta o objeto de usuário do better-auth para o caso de uso de auditoria
 * (011-auto-cadastro-provedor, FR-009).
 *
 * O provedor vem de `params.id` da rota `/callback/:id`; na ausência dele o
 * cadastro foi por e-mail e senha, que o better-auth grava como `credential`.
 */
async function registrarAutoCadastro(usuario: Record<string, unknown>, contexto: ContextoCriacao): Promise<void> {
    const role = ehRole(usuario.role) ? usuario.role : ROLE_PADRAO

    await new RegistrarAutoCadastroUseCase().executar({
        id: String(usuario.id),
        nome: String(usuario.name ?? ''),
        email: String(usuario.email ?? ''),
        role,
        provedor: contexto?.params?.id ?? 'credential',
        // `x-forwarded-for` pode trazer a cadeia de proxies; o primeiro é o
        // cliente original — mesma leitura de `comAtorDaSessao`.
        ip: contexto?.headers?.get('x-forwarded-for')?.split(',')[0]?.trim() || undefined,
        userAgent: contexto?.headers?.get('user-agent') ?? undefined
    })
}

/**
 * Instância better-auth completa (DESIGN.md §6.1): a configuração comum de
 * `opcoes.ts` mais o que só interessa a quem **cria** conta e sessão: auditoria
 * do auto-cadastro, recusa de conta desativada e redefinição de senha. Atende
 * `/api/auth/*` e as leituras autoritativas de `sessao.ts`; o `proxy.ts` usa
 * `auth-proxy.ts`, sem o hook.
 */
export const auth = betterAuth({
    ...opcoesAuth,

    emailAndPassword: {
        ...opcoesAuth.emailAndPassword,
        resetPasswordTokenExpiresIn: 60 * 60,
        // Quem troca a senha porque alguém a descobriu precisa tirar esse alguém.
        revokeSessionsOnPasswordReset: true,
        // `after`: o envio acontece depois da resposta. Esperar por ele deixaria
        // o pedido visivelmente mais lento quando a conta existe.
        sendResetPassword: async ({ user, token }) => {
            after(async () => {
                try {
                    await new EnviarRedefinicaoSenhaUseCase(criarUsuarioRepository(), emailConta).executar({
                        userId: user.id,
                        token
                    })
                } catch (erro) {
                    console.error('[identidade] falha ao enviar a redefinição de senha', erro)
                }
            })
        },
        onPasswordReset: async ({ user }) => {
            const { role } = user as { role?: unknown }
            await auditarSenhaRedefinida({ userId: user.id, role: ehRole(role) ? role : ROLE_PADRAO })
        }
    },

    databaseHooks: {
        session: {
            create: {
                // Vale para senha, Google e Facebook: todos passam por aqui. No
                // login social o better-auth devolve o código em `?error=`.
                before: async (sessao) => {
                    const conta = await criarUsuarioRepository().buscarSituacao(sessao.userId)
                    if (conta && !conta.ativo) {
                        throw new APIError('FORBIDDEN', {
                            code: CODIGO_CONTA_DESATIVADA,
                            message: MENSAGEM_CONTA_DESATIVADA
                        })
                    }
                }
            }
        },
        user: {
            create: {
                // Auditoria do auto-cadastro (FR-009). Roda depois da criação,
                // quando já existe `user.id`; nunca no `before`, que auditaria
                // uma conta que ainda pode falhar ao ser gravada.
                after: async (usuarioCriado, contexto) => {
                    await registrarAutoCadastro(usuarioCriado, contexto)
                }
            }
        }
    }
})

export type Sessao = typeof auth.$Infer.Session
