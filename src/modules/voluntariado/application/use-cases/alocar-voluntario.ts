import {
    DomainError,
    NaoEncontradoError,
    ValidacaoError,
    falha,
    ok,
    type Result,
    type UseCase
} from '@/src/shared/kernel'
import { ROLES_STAFF } from '@/src/shared/auth/roles'
import { withAudit } from '@/src/modules/auditoria'
import type { UsuarioRepository } from '@/src/modules/identidade/application/ports/usuario-repository'
import type { NotificacaoService } from '@/src/modules/notificacoes/application/ports/notificacao-service'
import { podeSeInscrever } from '../../domain/inscricao'
import { avisoSemLembrete } from '../../domain/lembrete'
import type { AtividadeRepository } from '../ports/atividade-repository'
import type { VoluntarioRepository } from '../ports/voluntario-repository'

export type EntradaAlocarVoluntario = {
    turnoId: string
    participanteUserId: string
    alocadoPor: string
    agora: Date
    /** A equipe viu o conflito de horário e decidiu escalar mesmo assim. */
    aceitarConflito?: boolean
}

/**
 * BR-VOL-05 — alocação de uma pessoa em um turno.
 *
 * Quem pode ser escalado é quem poderia se inscrever sozinho: voluntário
 * aprovado ou equipe interna, mesmo sem cadastro de voluntário — e com a conta
 * ativa, porque conta desativada não entra para ver a escala.
 *
 * A unicidade `(turnoId, participanteUserId)` é garantida pelo índice do banco,
 * não por uma leitura prévia: duas alocações simultâneas da mesma pessoa
 * passariam por qualquer checagem feita em memória.
 *
 * Vagas excedentes **não** bloqueiam: `turno.vagas` é a meta que o Kanban usa
 * para sinalizar déficit (DESIGN.md §10.2), e o Coordenador precisa poder
 * escalar alguém a mais em campo sem que o sistema o impeça.
 *
 * Turno já terminado é recusado. Conflito de horário **avisa**: volta como
 * `conflito_horario`, e a equipe pode repetir com `aceitarConflito`.
 */
export class AlocarVoluntarioUseCase implements UseCase<EntradaAlocarVoluntario, { alocacaoId: string }> {
    constructor(
        private readonly atividades: AtividadeRepository,
        private readonly voluntarios: VoluntarioRepository,
        private readonly usuarios: Pick<UsuarioRepository, 'buscarSituacao'>,
        private readonly notificacoes: NotificacaoService
    ) {}

    async executar({
        turnoId,
        participanteUserId,
        alocadoPor,
        agora,
        aceitarConflito = false
    }: EntradaAlocarVoluntario): Promise<Result<{ alocacaoId: string }, DomainError>> {
        const turno = await this.atividades.buscarTurno(turnoId)
        if (!turno) return falha(new NaoEncontradoError('Turno não encontrado.'))

        const atividade = await this.atividades.buscarPorId(turno.atividadeId)
        if (!atividade) return falha(new NaoEncontradoError('Atividade não encontrada.'))
        if (atividade.status !== 'aberta') {
            return falha(
                new ValidacaoError(`Não é possível alocar em uma atividade ${atividade.status}.`, {
                    campos: { turnoId: 'Atividade não está aberta.' }
                })
            )
        }

        if (agora.getTime() >= turno.fim.getTime()) {
            return falha(new ValidacaoError('Este turno já terminou.'))
        }

        const [conta, perfil] = await Promise.all([
            this.usuarios.buscarSituacao(participanteUserId),
            this.voluntarios.buscarPorUserId(participanteUserId)
        ])
        if (!conta) return falha(new NaoEncontradoError('Pessoa não encontrada.'))
        if (!conta.ativo) return falha(new ValidacaoError('Esta conta está desativada.'))
        if (
            !podeSeInscrever({
                equipeInterna: ROLES_STAFF.includes(conta.role),
                statusPerfil: perfil?.status ?? null
            })
        ) {
            return falha(new ValidacaoError('Somente voluntários aprovados e a equipe interna podem ser alocados.'))
        }

        const aprovado = perfil?.status === 'aprovado' ? perfil : null
        const nome = aprovado?.nomeCompleto ?? conta.nome
        const voluntarioPerfilId = aprovado?.id ?? null

        if (!aceitarConflito) {
            const [conflito] = await this.atividades.turnosSobrepostos({ participanteUserId, turno })
            if (conflito) {
                return falha(
                    new DomainError(
                        'conflito_horario',
                        `${nome} já está em "${conflito.titulo}", das ${formatarHora(conflito.inicio)} às ${formatarHora(conflito.fim)} de ${formatarData(conflito.inicio)}.`
                    )
                )
            }
        }

        const alocado = await withAudit(
            {
                entidade: 'Atividade',
                acao: 'create',
                tabela: 'alocacao',
                extrair: (resultado) => ({
                    entidadeId: resultado?.alocacaoId ?? turnoId,
                    dadosNovos: resultado
                        ? {
                              alocacaoId: resultado.alocacaoId,
                              turnoId,
                              participanteUserId,
                              voluntarioPerfilId,
                              alocadoPor,
                              origem: 'gestao'
                          }
                        : null
                })
            },
            () =>
                this.atividades.alocar({
                    turnoId,
                    participanteUserId,
                    voluntarioPerfilId,
                    alocadoPor,
                    origem: 'gestao'
                })
        )

        if (!alocado) {
            return falha(new ValidacaoError('Esta pessoa já está alocada neste turno.'))
        }

        await this.notificacoes.enviar({
            evento: 'atividade_atribuida',
            destinatarioUserId: participanteUserId,
            titulo: 'Nova atividade atribuída',
            mensagem: `Você foi escalado para "${atividade.titulo}" em ${atividade.local}, das ${formatarHora(turno.inicio)} às ${formatarHora(turno.fim)} de ${formatarData(turno.inicio)}.${avisoSemLembrete(turno.inicio, agora)}`,
            contexto: { atividadeId: atividade.id, turnoId, alocacaoId: alocado.alocacaoId }
        })

        return ok(alocado)
    }
}

export type EntradaCancelarAlocacao = { alocacaoId: string }

export class CancelarAlocacaoUseCase implements UseCase<EntradaCancelarAlocacao, { alocacaoId: string }> {
    constructor(
        private readonly atividades: AtividadeRepository,
        private readonly notificacoes: NotificacaoService
    ) {}

    async executar({ alocacaoId }: EntradaCancelarAlocacao): Promise<Result<{ alocacaoId: string }, DomainError>> {
        const destinatario = await this.atividades.destinatarioDaAlocacao(alocacaoId)
        if (!destinatario) return falha(new NaoEncontradoError('Alocação não encontrada.'))

        await withAudit(
            {
                entidade: 'Atividade',
                acao: 'update',
                tabela: 'alocacao',
                dadosAnteriores: async () => ({
                    userId: destinatario.userId,
                    nome: destinatario.nome,
                    status: 'confirmado'
                }),
                extrair: () => ({ entidadeId: alocacaoId, dadosNovos: { status: 'cancelado' } })
            },
            () => this.atividades.cancelarAlocacao(alocacaoId)
        )

        await this.notificacoes.enviar({
            evento: 'alteracao_atividade',
            destinatarioUserId: destinatario.userId,
            titulo: 'Escala cancelada',
            mensagem: `Sua escala em "${destinatario.atividadeTitulo}", das ${formatarHora(destinatario.inicio)} às ${formatarHora(destinatario.fim)} de ${formatarData(destinatario.inicio)}, foi cancelada. Você não precisa comparecer a este turno.`,
            contexto: { atividadeId: destinatario.atividadeId, alocacaoId }
        })

        return ok({ alocacaoId })
    }
}

const HORA = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
const DATA = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Sao_Paulo' })

function formatarHora(data: Date): string {
    return HORA.format(data)
}

function formatarData(data: Date): string {
    return DATA.format(data)
}
