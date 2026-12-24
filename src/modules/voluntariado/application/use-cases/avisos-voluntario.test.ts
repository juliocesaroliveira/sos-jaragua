import { describe, expect, it, vi } from 'vitest'
import type { NotificacaoService } from '@/src/modules/notificacoes/application/ports/notificacao-service'
import type { AtividadeRepository, StatusAtividade } from '../ports/atividade-repository'
import type { VoluntarioRepository } from '../ports/voluntario-repository'
import { CancelarAlocacaoUseCase } from './alocar-voluntario'
import { AlterarStatusAtividadeUseCase } from './gerir-atividade'
import { RejeitarCandidaturaUseCase } from './rejeitar-candidatura'

vi.mock('@/src/modules/auditoria', () => ({
    withAudit: async <T>(_opcoes: unknown, fn: () => Promise<T>) => fn()
}))

/** O que a tela promete avisar precisa sair, para a pessoa certa e com o conteúdo certo. */

function servico() {
    const enviar = vi.fn(async () => {})
    const enviarEmLote = vi.fn(async () => {})
    return { enviar, enviarEmLote, porta: { enviar, enviarEmLote } as unknown as NotificacaoService }
}

describe('RejeitarCandidaturaUseCase', () => {
    function montar(status: 'pendente' | 'aprovado' | 'rejeitado' = 'pendente') {
        const rejeitar = vi.fn(async () => true)
        const voluntarios = {
            buscarPorId: vi.fn(async () => ({ id: 'p1', userId: 'u1', nomeCompleto: 'Ana Souza', cpf: '', status })),
            rejeitar
        } as unknown as VoluntarioRepository
        const s = servico()
        return { ...s, rejeitar, caso: new RejeitarCandidaturaUseCase(voluntarios, s.porta) }
    }

    it('avisa o candidato com o motivo escrito pela equipe', async () => {
        const { caso, enviar } = montar()
        const resultado = await caso.executar({ perfilId: 'p1', aprovadoPor: 'c1', motivo: ' Telefone inválido ' })

        expect(resultado.ok).toBe(true)
        expect(enviar).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({
                evento: 'triagem_concluida',
                destinatarioUserId: 'u1',
                mensagem: expect.stringContaining('Motivo: Telefone inválido. Você pode corrigir')
            })
        )
    })

    it('não avisa quando o motivo é recusado', async () => {
        const { caso, enviar, rejeitar } = montar()
        expect((await caso.executar({ perfilId: 'p1', aprovadoPor: 'c1', motivo: 'não' })).ok).toBe(false)
        expect(rejeitar).not.toHaveBeenCalled()
        expect(enviar).not.toHaveBeenCalled()
    })

    it.each(['aprovado', 'rejeitado'] as const)(
        'recusa candidatura já decidida (%s), sem novo aviso',
        async (status) => {
            const { caso, enviar, rejeitar } = montar(status)
            expect((await caso.executar({ perfilId: 'p1', aprovadoPor: 'c1', motivo: 'Dados incorretos' })).ok).toBe(
                false
            )
            expect(rejeitar).not.toHaveBeenCalled()
            expect(enviar).not.toHaveBeenCalled()
        }
    )
})

describe('AlterarStatusAtividadeUseCase', () => {
    function montar(statusAtual: StatusAtividade, destinatarios = [{ userId: 'u1', nome: 'Ana' }]) {
        const destinatariosDaAtividade = vi.fn(async () => destinatarios)
        const atividades = {
            buscarPorId: vi.fn(async () => ({ id: 'a1', titulo: 'Triagem de roupas', status: statusAtual })),
            alterarStatus: vi.fn(async () => {}),
            destinatariosDaAtividade
        } as unknown as AtividadeRepository
        const s = servico()
        return { ...s, destinatariosDaAtividade, caso: new AlterarStatusAtividadeUseCase(atividades, s.porta) }
    }

    it('reabrir uma atividade cancelada avisa que a escala continua valendo', async () => {
        const { caso, enviarEmLote } = montar('cancelada')
        await caso.executar({ id: 'a1', status: 'aberta' })
        expect(enviarEmLote).toHaveBeenCalledExactlyOnceWith([
            expect.objectContaining({
                destinatarioUserId: 'u1',
                titulo: 'Atividade reaberta',
                mensagem: expect.stringContaining('sua escala continua confirmada')
            })
        ])
    })

    it('cancelar avisa que não é preciso comparecer', async () => {
        const { caso, enviarEmLote } = montar('aberta')
        await caso.executar({ id: 'a1', status: 'cancelada' })
        expect(enviarEmLote).toHaveBeenCalledExactlyOnceWith([
            expect.objectContaining({ titulo: 'Atividade cancelada' })
        ])
    })

    it('só considera quem tem turno que ainda não terminou', async () => {
        const { caso, destinatariosDaAtividade, enviarEmLote } = montar('cancelada', [])
        await caso.executar({ id: 'a1', status: 'aberta' })
        expect(destinatariosDaAtividade).toHaveBeenCalledWith('a1', { terminaDepoisDe: expect.any(Date) })
        expect(enviarEmLote).not.toHaveBeenCalled()
    })

    it.each([
        ['encerrada', 'aberta'],
        ['aberta', 'encerrada'],
        ['cancelada', 'cancelada']
    ] as const)('%s → %s não avisa ninguém', async (de, para) => {
        const { caso, enviarEmLote } = montar(de)
        await caso.executar({ id: 'a1', status: para })
        expect(enviarEmLote).not.toHaveBeenCalled()
    })
})

describe('CancelarAlocacaoUseCase', () => {
    it('diz qual atividade, dia e horário foram cancelados', async () => {
        const atividades = {
            destinatarioDaAlocacao: vi.fn(async () => ({
                userId: 'u1',
                nome: 'Ana',
                atividadeId: 'a1',
                atividadeTitulo: 'Triagem de roupas',
                inicio: new Date('2026-12-28T11:00:00.000Z'),
                fim: new Date('2026-12-28T15:00:00.000Z')
            })),
            cancelarAlocacao: vi.fn(async () => {})
        } as unknown as AtividadeRepository
        const { porta, enviar } = servico()
        await new CancelarAlocacaoUseCase(atividades, porta).executar({ alocacaoId: 'al1' })
        expect(enviar).toHaveBeenCalledExactlyOnceWith(
            expect.objectContaining({
                mensagem:
                    'Sua escala em "Triagem de roupas", das 08:00 às 12:00 de 28/12/2026, foi cancelada. Você não precisa comparecer a este turno.'
            })
        )
    })
})
