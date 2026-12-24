import {
    DomainError,
    NaoEncontradoError,
    ValidacaoError,
    falha,
    ok,
    type Result,
    type UseCase
} from '@/src/shared/kernel'
import { withAudit } from '@/src/modules/auditoria'
import type { NotificacaoService } from '@/src/modules/notificacoes/application/ports/notificacao-service'
import {
    CandidaturaJaDecididaError,
    recusaSeJaDecidida,
    type VoluntarioRepository
} from '../ports/voluntario-repository'

export type EntradaRejeitarCandidatura = {
    perfilId: string
    aprovadoPor: string
    motivo: string
}

/**
 * BR-VOL-02 — rejeição de candidatura.
 *
 * O motivo é obrigatório: é o que o candidato precisa para corrigir e reenviar
 * (o reenvio é permitido e reaproveita a mesma linha, BR-VOL-01). Por isso o
 * texto da equipe vai inteiro na notificação, enviada depois da escrita.
 */
export class RejeitarCandidaturaUseCase implements UseCase<EntradaRejeitarCandidatura, { perfilId: string }> {
    constructor(
        private readonly voluntarios: VoluntarioRepository,
        private readonly notificacoes: NotificacaoService
    ) {}

    async executar({
        perfilId,
        aprovadoPor,
        motivo
    }: EntradaRejeitarCandidatura): Promise<Result<{ perfilId: string }, DomainError>> {
        const motivoLimpo = motivo.trim()
        if (motivoLimpo.length < 5) {
            return falha(
                new ValidacaoError('Descreva o motivo da rejeição.', {
                    campos: { motivo: 'Informe ao menos 5 caracteres.' }
                })
            )
        }

        const perfil = await this.voluntarios.buscarPorId(perfilId)
        if (!perfil) return falha(new NaoEncontradoError('Candidatura não encontrada.'))
        if (perfil.status !== 'pendente') return falha(new CandidaturaJaDecididaError())

        const resultado = await withAudit(
            {
                entidade: 'Voluntario',
                acao: 'update',
                tabela: 'voluntario_perfil',
                dadosAnteriores: async () => ({ ...perfil }),
                extrair: () => ({
                    entidadeId: perfilId,
                    dadosNovos: { ...perfil, status: 'rejeitado', aprovadoPor, motivoRejeicao: motivoLimpo }
                })
            },
            async () => {
                // Lançar evita auditar uma decisão que não aconteceu.
                if (!(await this.voluntarios.rejeitar({ perfilId, aprovadoPor, motivo: motivoLimpo }))) {
                    throw new CandidaturaJaDecididaError()
                }
                return ok(perfilId)
            }
        ).catch(recusaSeJaDecidida)
        if (!resultado.ok) return resultado

        const motivoPontuado = /[.!?…]$/.test(motivoLimpo) ? motivoLimpo : `${motivoLimpo}.`
        await this.notificacoes.enviar({
            evento: 'triagem_concluida',
            destinatarioUserId: perfil.userId,
            titulo: 'Seu cadastro não foi aprovado',
            mensagem: `Olá, ${perfil.nomeCompleto}. Seu cadastro de voluntário não foi aprovado. Motivo: ${motivoPontuado} Você pode corrigir os dados e enviar de novo em "Quero ser voluntário".`,
            contexto: { voluntarioPerfilId: perfilId }
        })

        return ok({ perfilId })
    }
}
