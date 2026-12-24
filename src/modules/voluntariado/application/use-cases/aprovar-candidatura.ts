import { DomainError, NaoEncontradoError, falha, ok, type Result, type UseCase } from '@/src/shared/kernel'
import { withAudit } from '@/src/modules/auditoria'
import type { NotificacaoService } from '@/src/modules/notificacoes/application/ports/notificacao-service'
import { CandidaturaJaDecididaError, recusaSeJaDecidida, type UnidadeDeTrabalho } from '../ports/voluntario-repository'

export type EntradaAprovarCandidatura = {
    perfilId: string
    aprovadoPor: string
}

export type SaidaAprovarCandidatura = {
    perfilId: string
    voluntarioUserId: string
    nomeCompleto: string
}

/**
 * BR-VOL-03 — aprovação de candidatura (DESIGN.md §4 trace, §10.1).
 *
 * `voluntario_perfil.status = 'aprovado'` e `user.role = 'voluntario'` mudam na
 * **mesma transação**: um voluntário aprovado sem a role (ou o contrário) seria
 * um estado inconsistente que a UI não sabe representar.
 *
 * A notificação sai **depois** do commit e é best-effort — falhar em avisar não
 * pode desfazer uma aprovação já registrada.
 */
export class AprovarCandidaturaUseCase implements UseCase<
    EntradaAprovarCandidatura,
    SaidaAprovarCandidatura,
    DomainError
> {
    constructor(
        private readonly uow: UnidadeDeTrabalho,
        private readonly notificacoes: NotificacaoService
    ) {}

    async executar({
        perfilId,
        aprovadoPor
    }: EntradaAprovarCandidatura): Promise<Result<SaidaAprovarCandidatura, DomainError>> {
        // BR-AUD-01: transição de status de `voluntario_perfil` é o evento de
        // auditoria mais sensível do módulo — muda a role de alguém.
        const atual = await this.uow.executar(({ voluntarios }) => voluntarios.buscarPorId(perfilId))
        if (!atual) return falha(new NaoEncontradoError('Candidatura não encontrada.'))
        if (atual.status !== 'pendente') return falha(new CandidaturaJaDecididaError())

        const resultado = await withAudit(
            {
                entidade: 'Voluntario',
                acao: 'update',
                tabela: 'voluntario_perfil',
                dadosAnteriores: async () => ({ ...atual }),
                extrair: () => ({
                    entidadeId: perfilId,
                    dadosNovos: { ...atual, status: 'aprovado', aprovadoPor }
                })
            },
            () =>
                this.uow.executar(async ({ voluntarios, usuarios }) => {
                    // Lançar desfaz a transação e evita auditar uma decisão que
                    // não aconteceu.
                    if (!(await voluntarios.aprovar({ perfilId, aprovadoPor }))) throw new CandidaturaJaDecididaError()

                    // Só promove quem ainda é `usuario`: um Coordenador que também é
                    // voluntário não pode ser rebaixado pela aprovação.
                    const roleAtual = await usuarios.buscarRole(atual.userId)
                    if (roleAtual === 'usuario') {
                        await usuarios.atualizarRole(atual.userId, 'voluntario')
                    }
                    return ok(atual)
                })
        ).catch(recusaSeJaDecidida)
        if (!resultado.ok) return resultado

        await this.notificacoes.enviar({
            evento: 'triagem_concluida',
            destinatarioUserId: atual.userId,
            titulo: 'Seu cadastro foi aprovado',
            mensagem: `Olá, ${atual.nomeCompleto}. Seu cadastro foi aprovado — você agora é um voluntário do SOS Jaraguá.`,
            contexto: { voluntarioPerfilId: perfilId }
        })

        return ok({
            perfilId,
            voluntarioUserId: atual.userId,
            nomeCompleto: atual.nomeCompleto
        })
    }
}
