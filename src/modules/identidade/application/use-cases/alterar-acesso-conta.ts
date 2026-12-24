import { DomainError, NaoEncontradoError, falha, ok, type Result, type UseCase } from '@/src/shared/kernel'
import { withAudit } from '@/src/modules/auditoria'
import type { AutenticacaoService } from '../ports/autenticacao-service'
import type { TransacaoUsuarios, UsuarioRepository } from '../ports/usuario-repository'
import { garantirOutroAdministrador, recusaSeUltimoAdministrador } from '../ultimo-administrador'

export type EntradaAlterarAcessoConta = {
    id: string
    ativo: boolean
    /** Quem executa: ninguém desativa a própria conta. */
    atorUserId: string
}

export type SaidaAlterarAcessoConta = { id: string }

/**
 * Desativa ou reativa o acesso de uma conta, sem apagar nada do histórico.
 *
 * Desativar também encerra as sessões abertas. O login de conta desativada é
 * recusado em `src/shared/auth/auth.ts`, e a leitura da sessão a recusa de novo.
 */
export class AlterarAcessoContaUseCase implements UseCase<
    EntradaAlterarAcessoConta,
    SaidaAlterarAcessoConta,
    DomainError
> {
    constructor(
        private readonly usuarios: UsuarioRepository,
        private readonly transacao: TransacaoUsuarios,
        private readonly autenticacao: AutenticacaoService
    ) {}

    async executar({
        id,
        ativo,
        atorUserId
    }: EntradaAlterarAcessoConta): Promise<Result<SaidaAlterarAcessoConta, DomainError>> {
        const conta = await this.usuarios.buscarSituacao(id)
        if (!conta) return falha(new NaoEncontradoError('Conta não encontrada.'))

        if (!ativo && id === atorUserId) {
            return falha(
                new DomainError('propria_conta', 'Você não pode desativar a própria conta. Peça a outro administrador.')
            )
        }
        if (conta.anonimizada) {
            return falha(
                new DomainError(
                    'conta_anonimizada',
                    'Os dados desta conta foram eliminados a pedido do titular, e ela não pode ser reativada.'
                )
            )
        }

        // Outra aba já fez: o estado pedido é o atual, e não há o que auditar.
        if (conta.ativo !== ativo) {
            const recusa = await withAudit(
                {
                    entidade: 'Usuario',
                    acao: 'update',
                    tabela: 'user',
                    dadosAnteriores: async () => ({ ativo: conta.ativo }),
                    extrair: () => ({ entidadeId: id, dadosNovos: { ativo } })
                },
                () =>
                    this.transacao.executar(async (usuarios) => {
                        if (!ativo) await garantirOutroAdministrador(usuarios, id)
                        await usuarios.definirAtivo(id, ativo)
                        return null
                    })
            ).catch(recusaSeUltimoAdministrador)
            if (recusa) return falha(recusa)
        }

        if (!ativo) {
            // A conta já está bloqueada: uma falha aqui só adia a saída de quem
            // está com a tela aberta, e não pode virar "não foi possível".
            try {
                await this.autenticacao.encerrarSessoes(id)
            } catch (erro) {
                console.error('[identidade] falha ao encerrar sessões da conta desativada', { id, erro })
            }
        }

        return ok({ id })
    }
}
