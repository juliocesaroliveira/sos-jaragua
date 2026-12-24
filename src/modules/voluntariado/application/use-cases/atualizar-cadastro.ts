import { DomainError, NaoEncontradoError, falha, ok, type Result, type UseCase } from '@/src/shared/kernel'
import { withAudit } from '@/src/modules/auditoria'
import { validarAtualizacaoCadastro, type DadosAtualizaveis } from '../../domain/candidatura'
import type { UnidadeDeTrabalho } from '../ports/voluntario-repository'

export type EntradaAtualizarCadastro = {
    userId: string
    dados: DadosAtualizaveis
}

/**
 * O voluntário atualiza o próprio cadastro, **sem nova triagem**.
 *
 * Vale para candidatura aprovada ou em análise. A rejeitada se corrige pelo
 * reenvio, que volta para a fila. Nome, CPF e nascimento não passam por aqui.
 */
export class AtualizarCadastroUseCase implements UseCase<EntradaAtualizarCadastro, { alterado: boolean }> {
    constructor(private readonly uow: UnidadeDeTrabalho) {}

    async executar({ userId, dados }: EntradaAtualizarCadastro): Promise<Result<{ alterado: boolean }, DomainError>> {
        const validacao = validarAtualizacaoCadastro(dados)
        if (!validacao.ok) return validacao
        const novos = validacao.valor

        const atual = await this.uow.executar(({ voluntarios }) => voluntarios.buscarCadastro(userId))
        if (!atual || atual.anonimizado) {
            return falha(new NaoEncontradoError('Você ainda não tem cadastro de voluntário.'))
        }
        if (atual.status === 'rejeitado') return falha(foraDeEdicao())

        const camposAlterados = camposDiferentes(atual.dados, novos)
        if (camposAlterados.length === 0) return ok({ alterado: false })

        try {
            await withAudit(
                {
                    entidade: 'Voluntario',
                    acao: 'update',
                    tabela: 'voluntario_perfil',
                    // Só os nomes dos campos: a trilha é imutável e guardaria
                    // telefone e restrição de saúde depois de o titular pedir a
                    // eliminação dos dados.
                    extrair: () => ({ entidadeId: atual.perfilId, dadosNovos: { camposAlterados } })
                },
                () =>
                    this.uow.executar(async ({ voluntarios }) => {
                        const gravou = await voluntarios.atualizarCadastro({ perfilId: atual.perfilId, dados: novos })
                        if (!gravou) throw foraDeEdicao()
                    })
            )
        } catch (erro) {
            if (erro instanceof DomainError && erro.codigo === CODIGO_FORA_DE_EDICAO) return falha(erro)
            throw erro
        }

        return ok({ alterado: true })
    }
}

const CODIGO_FORA_DE_EDICAO = 'cadastro_fora_de_edicao'

function foraDeEdicao() {
    return new DomainError(
        CODIGO_FORA_DE_EDICAO,
        'Este cadastro não pode ser atualizado por aqui. Corrija os dados e reenvie a candidatura.'
    )
}

function camposDiferentes(antes: DadosAtualizaveis, depois: DadosAtualizaveis): string[] {
    // Listas são conjuntos: marcar as mesmas opções em outra ordem não é mudança.
    const comparavel = (valor: unknown) => JSON.stringify(Array.isArray(valor) ? [...valor].sort() : (valor ?? null))
    return (Object.keys(depois) as (keyof DadosAtualizaveis)[]).filter(
        (campo) => comparavel(antes[campo]) !== comparavel(depois[campo])
    )
}
