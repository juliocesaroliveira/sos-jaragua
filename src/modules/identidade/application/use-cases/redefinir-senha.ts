import { withAudit } from '@/src/modules/auditoria'
import type { Role } from '@/src/shared/auth/roles'
import type { EmailConta } from '../ports/email-conta'
import type { UsuarioRepository } from '../ports/usuario-repository'

/**
 * "Esqueci minha senha": decide o que a conta recebe por e-mail.
 *
 * Quem pede vê sempre a mesma resposta na tela, exista ou não a conta. A
 * diferença só aparece na caixa de entrada do dono do e-mail:
 *
 * - conta com senha própria: link para criar outra;
 * - conta que entra por Google/Facebook: explicação, **sem link** — o
 *   better-auth criaria uma senha para ela, o que o projeto não permite
 *   (008-admin-password-reset, FR-013);
 * - conta desativada: nada. A senha nova não liberaria o acesso.
 */
export class EnviarRedefinicaoSenhaUseCase {
    constructor(
        private readonly usuarios: Pick<UsuarioRepository, 'buscarSituacao' | 'possuiSenhaPropria'>,
        private readonly email: EmailConta
    ) {}

    async executar({ userId, token }: { userId: string; token: string }): Promise<void> {
        const conta = await this.usuarios.buscarSituacao(userId)
        if (!conta?.ativo) return

        const para = { nome: conta.nome, email: conta.email }
        if (await this.usuarios.possuiSenhaPropria(userId)) {
            await this.email.enviarLinkRedefinicao(para, token)
        } else {
            await this.email.avisarContaSemSenha(para)
        }
    }
}

/**
 * Trilha da troca feita pelo próprio dono. Ator explícito: não há sessão neste
 * momento, e o registro cairia em `sistema`. O valor da senha nunca entra.
 */
export async function auditarSenhaRedefinida(conta: { userId: string; role: Role }): Promise<void> {
    await withAudit(
        {
            entidade: 'Usuario',
            acao: 'update',
            tabela: 'user',
            ator: conta,
            extrair: () => ({
                entidadeId: conta.userId,
                dadosNovos: { senhaRedefinida: true, origem: 'esqueci_minha_senha' }
            })
        },
        async () => undefined
    )
}
