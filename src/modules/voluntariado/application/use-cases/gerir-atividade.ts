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
import { validarTurno, type DadosTurno } from '../../domain/turno'
import type { Atividade, AtividadeRepository, StatusAtividade } from '../ports/atividade-repository'

export type EntradaCriarAtividade = {
    titulo: string
    categoriaId: string
    local: string
    criadoPor: string
    turnos: DadosTurno[]
}

/**
 * BRD §3.3 + BR-VOL-04 — criação de atividade já fragmentada em turnos de 4h.
 *
 * A duração de cada turno é validada aqui, no domínio (`validarTurno`), e não
 * por um `CHECK` de banco: é o que permite a mensagem específica exigida pela
 * spec e flexibilizar a regra sem migration (DESIGN.md §10.2).
 */
export class CriarAtividadeUseCase implements UseCase<EntradaCriarAtividade, Atividade> {
    constructor(private readonly atividades: AtividadeRepository) {}

    async executar(entrada: EntradaCriarAtividade): Promise<Result<Atividade, DomainError>> {
        const base = validarCamposAtividade(entrada)
        if (base) return falha(base)

        if (entrada.turnos.length === 0) {
            return falha(
                new ValidacaoError('Informe ao menos um turno.', {
                    campos: { turnos: 'A atividade precisa de pelo menos um turno de 4 horas.' }
                })
            )
        }

        for (const [indice, t] of entrada.turnos.entries()) {
            const validacao = validarTurno(t)
            if (!validacao.ok) {
                return falha(
                    new ValidacaoError(`Turno ${indice + 1}: ${mensagemDoPrimeiroCampo(validacao.erro)}`, {
                        campos: { turnos: mensagemDoPrimeiroCampo(validacao.erro) },
                        indiceTurno: indice
                    })
                )
            }
        }

        const criada = await withAudit(
            {
                entidade: 'Atividade',
                acao: 'create',
                tabela: 'atividade',
                extrair: (atividade) => ({
                    entidadeId: atividade.id,
                    dadosNovos: { ...atividade, turnos: entrada.turnos.length }
                })
            },
            () => this.atividades.criar(entrada)
        )

        return ok(criada)
    }
}

export type EntradaEditarAtividade = {
    id: string
    titulo: string
    categoriaId: string
    local: string
}

/**
 * Edição de atividade. Avisa quem está em turno que ainda não terminou (BRD §6 —
 * "Alteração de Atividade"), dizendo o que mudou, depois da escrita. Salvar sem
 * mudar nada não grava nem avisa; atividade encerrada ou cancelada aceita a
 * correção em silêncio, porque ninguém mais vai comparecer.
 */
export class EditarAtividadeUseCase implements UseCase<EntradaEditarAtividade, Atividade> {
    constructor(
        private readonly atividades: AtividadeRepository,
        private readonly notificacoes: NotificacaoService
    ) {}

    async executar(entrada: EntradaEditarAtividade): Promise<Result<Atividade, DomainError>> {
        const base = validarCamposAtividade(entrada)
        if (base) return falha(base)

        const anterior = await this.atividades.buscarPorId(entrada.id)
        if (!anterior) return falha(new NaoEncontradoError('Atividade não encontrada.'))

        const dados = { ...entrada, titulo: entrada.titulo.trim(), local: entrada.local.trim() }
        const mudancas = descreverMudancas(anterior, dados)
        if (mudancas.length === 0) return ok(anterior)

        const atualizada = await withAudit(
            {
                entidade: 'Atividade',
                acao: 'update',
                tabela: 'atividade',
                dadosAnteriores: async () => ({ ...anterior }),
                extrair: (resultado) => ({
                    entidadeId: entrada.id,
                    dadosNovos: resultado ? { ...resultado } : null
                })
            },
            () => this.atividades.atualizar(dados)
        )

        if (!atualizada) return falha(new NaoEncontradoError('Atividade não encontrada.'))

        if (atualizada.status === 'aberta') await this.avisarAlocados(anterior, mudancas)
        return ok(atualizada)
    }

    /** Usa o título **anterior**: é por ele que a pessoa conhece a atividade. */
    private async avisarAlocados(anterior: Atividade, mudancas: string[]) {
        const destinatarios = await this.atividades.destinatariosDaAtividade(anterior.id, {
            terminaDepoisDe: new Date()
        })
        if (destinatarios.length === 0) return

        await this.notificacoes.enviarEmLote(
            destinatarios.map((d) => ({
                evento: 'alteracao_atividade' as const,
                destinatarioUserId: d.userId,
                titulo: 'Atividade alterada',
                mensagem: `A atividade "${anterior.titulo}" mudou: ${mudancas.join('; ')}. Sua escala continua confirmada.`,
                contexto: { atividadeId: anterior.id }
            }))
        )
    }
}

function descreverMudancas(antes: Atividade, depois: EntradaEditarAtividade): string[] {
    const mudancas: string[] = []
    if (antes.local !== depois.local) mudancas.push(`o local agora é "${depois.local}"`)
    if (antes.titulo !== depois.titulo) mudancas.push(`o título agora é "${depois.titulo}"`)
    if (antes.categoriaId !== depois.categoriaId) mudancas.push('a categoria foi corrigida')
    return mudancas
}

export type EntradaAlterarStatusAtividade = {
    id: string
    status: StatusAtividade
}

/**
 * Encerramento, cancelamento e reabertura de atividade (BRD §3.3).
 *
 * Cancelar não remove as alocações. Por isso reabrir **depois de um
 * cancelamento** também avisa: a pessoa segue escalada, mas a última notícia
 * que teve foi "você não precisa comparecer". Encerrar não avisa ninguém, então
 * reabrir uma encerrada também não.
 */
export class AlterarStatusAtividadeUseCase implements UseCase<EntradaAlterarStatusAtividade, { id: string }> {
    constructor(
        private readonly atividades: AtividadeRepository,
        private readonly notificacoes: NotificacaoService
    ) {}

    async executar({ id, status }: EntradaAlterarStatusAtividade): Promise<Result<{ id: string }, DomainError>> {
        const atividade = await this.atividades.buscarPorId(id)
        if (!atividade) return falha(new NaoEncontradoError('Atividade não encontrada.'))

        const aviso = avisoDaMudanca(atividade, status)
        // Lista os destinatários **antes** de mudar o status: cancelar não
        // remove alocações, mas manter a ordem deixa a intenção explícita.
        // Quem só tem turno já terminado não tem o que mudar na agenda.
        const destinatarios = aviso
            ? await this.atividades.destinatariosDaAtividade(id, { terminaDepoisDe: new Date() })
            : []

        await withAudit(
            {
                entidade: 'Atividade',
                acao: 'update',
                tabela: 'atividade',
                dadosAnteriores: async () => ({ ...atividade }),
                extrair: () => ({ entidadeId: id, dadosNovos: { ...atividade, status } })
            },
            () => this.atividades.alterarStatus({ id, status })
        )

        if (aviso && destinatarios.length > 0) {
            await this.notificacoes.enviarEmLote(
                destinatarios.map((d) => ({
                    evento: 'alteracao_atividade' as const,
                    destinatarioUserId: d.userId,
                    ...aviso,
                    contexto: { atividadeId: id }
                }))
            )
        }

        return ok({ id })
    }
}

function avisoDaMudanca(atividade: Atividade, novo: StatusAtividade): { titulo: string; mensagem: string } | null {
    if (novo === 'cancelada' && atividade.status !== 'cancelada') {
        return {
            titulo: 'Atividade cancelada',
            mensagem: `A atividade "${atividade.titulo}" foi cancelada. Você não precisa comparecer.`
        }
    }
    if (novo === 'aberta' && atividade.status === 'cancelada') {
        return {
            titulo: 'Atividade reaberta',
            mensagem: `A atividade "${atividade.titulo}" foi reaberta e sua escala continua confirmada. Confira o horário em "Minhas atividades". Se não puder ir, desista do turno em "Atividades abertas".`
        }
    }
    return null
}

function validarCamposAtividade(entrada: {
    titulo: string
    categoriaId: string
    local: string
}): ValidacaoError | null {
    const campos: Record<string, string> = {}
    if (!entrada.titulo.trim()) campos.titulo = 'Informe o título da atividade.'
    if (!entrada.categoriaId) campos.categoriaId = 'Selecione a categoria.'
    if (!entrada.local.trim()) campos.local = 'Informe o local.'
    return Object.keys(campos).length > 0 ? new ValidacaoError('Revise os campos destacados.', { campos }) : null
}

function mensagemDoPrimeiroCampo(erro: DomainError): string {
    const campos = erro.detalhes?.campos as Record<string, string> | undefined
    return campos ? (Object.values(campos)[0] ?? erro.message) : erro.message
}
