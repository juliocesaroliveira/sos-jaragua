import { describe, expect, it, vi } from 'vitest'
import type { Role } from '@/src/shared/auth/roles'
import type { UsuarioRepository } from '@/src/modules/identidade/application/ports/usuario-repository'
import type { NotificacaoService } from '@/src/modules/notificacoes/application/ports/notificacao-service'
import type { AtividadeRepository } from '../ports/atividade-repository'
import type { StatusVoluntario, UnidadeDeTrabalho, VoluntarioRepository } from '../ports/voluntario-repository'
import { AlocarVoluntarioUseCase } from './alocar-voluntario'
import { AprovarCandidaturaUseCase } from './aprovar-candidatura'
import { RejeitarCandidaturaUseCase } from './rejeitar-candidatura'

const auditoria = vi.hoisted(() => ({ registros: 0 }))

vi.mock('@/src/modules/auditoria', () => ({
    withAudit: async <T>(_opcoes: unknown, fn: () => Promise<T>) => {
        const resultado = await fn()
        auditoria.registros++
        return resultado
    }
}))

const h = (hora: number) => new Date(`2026-12-28T${String(hora).padStart(2, '0')}:00:00-03:00`)

type Estado = {
    /** `null`: a conta não tem cadastro de voluntário. */
    status?: StatusVoluntario | null
    decisaoValeu?: boolean
    conflitos?: unknown[]
    conta?: { role?: Role; ativo?: boolean } | null
}

function montar({ status = 'pendente', decisaoValeu = true, conflitos = [], conta = {} }: Estado = {}) {
    auditoria.registros = 0
    const enviar = vi.fn(async () => {})
    const notificacoes = { enviar } as unknown as NotificacaoService
    const perfil = status && { id: 'p1', userId: 'u1', nomeCompleto: 'Ana Souza', cpf: '', status }
    const voluntarios = {
        buscarPorId: vi.fn(async () => perfil),
        buscarPorUserId: vi.fn(async () => perfil),
        aprovar: vi.fn(async () => decisaoValeu),
        rejeitar: vi.fn(async () => decisaoValeu)
    } as unknown as VoluntarioRepository
    const usuarios = {
        buscarRole: vi.fn(async () => 'usuario'),
        buscarSituacao: vi.fn(
            async () =>
                conta && { nome: 'Ana (conta)', email: 'ana@exemplo.test', role: 'voluntario', ativo: true, ...conta }
        ),
        atualizarRole: vi.fn(async () => {})
    } as unknown as UsuarioRepository
    const uow: UnidadeDeTrabalho = { executar: (fn) => fn({ voluntarios, usuarios }) }
    const alocar = vi.fn(async () => ({ alocacaoId: 'al1' }))
    const atividades = {
        buscarTurno: vi.fn(async () => ({ id: 't1', atividadeId: 'a1', inicio: h(8), fim: h(12), vagas: 5 })),
        buscarPorId: vi.fn(async () => ({ id: 'a1', titulo: 'Limpeza', local: 'Centro', status: 'aberta' })),
        turnosSobrepostos: vi.fn(async () => conflitos),
        alocar
    } as unknown as AtividadeRepository
    return { enviar, notificacoes, voluntarios, usuarios, uow, atividades, alocar }
}

type Montagem = ReturnType<typeof montar>

describe('decisão de candidatura', () => {
    const decidir = {
        aprovar: (m: Montagem) =>
            new AprovarCandidaturaUseCase(m.uow, m.notificacoes).executar({ perfilId: 'p1', aprovadoPor: 'c1' }),
        rejeitar: (m: Montagem) =>
            new RejeitarCandidaturaUseCase(m.voluntarios, m.notificacoes).executar({
                perfilId: 'p1',
                aprovadoPor: 'c1',
                motivo: 'Dados incorretos'
            })
    }

    it('aprova a pendente, promove o papel e avisa', async () => {
        const m = montar()
        expect((await decidir.aprovar(m)).ok).toBe(true)
        expect(m.usuarios.atualizarRole).toHaveBeenCalledWith('u1', 'voluntario')
        expect(m.enviar).toHaveBeenCalledOnce()
        expect(auditoria.registros).toBe(1)
    })

    it.each<['aprovar' | 'rejeitar', string, Estado]>([
        ['aprovar', 'já decidida ao abrir', { status: 'rejeitado' }],
        ['aprovar', 'decidida durante o envio', { decisaoValeu: false }],
        ['rejeitar', 'já decidida ao abrir', { status: 'aprovado' }],
        ['rejeitar', 'decidida durante o envio', { decisaoValeu: false }]
    ])('%s: recusa a %s, sem aviso, papel nem auditoria', async (acao, _caso, estado) => {
        const m = montar(estado)
        const resultado = await decidir[acao](m)
        expect(resultado.ok ? null : resultado.erro.codigo).toBe('candidatura_ja_decidida')
        expect(m.usuarios.atualizarRole).not.toHaveBeenCalled()
        expect(m.enviar).not.toHaveBeenCalled()
        expect(auditoria.registros).toBe(0)
    })

    it('outra falha do banco continua subindo', async () => {
        const m = montar()
        vi.mocked(m.voluntarios.aprovar).mockRejectedValueOnce(new Error('fora do ar'))
        await expect(decidir.aprovar(m)).rejects.toThrow('fora do ar')
    })
})

describe('escala manual', () => {
    const CONFLITO = { titulo: 'Triagem', inicio: h(10), fim: h(14) }
    const alocar = (m: Montagem, extra: { agora?: Date; aceitarConflito?: boolean } = {}) =>
        new AlocarVoluntarioUseCase(m.atividades, m.voluntarios, m.usuarios, m.notificacoes).executar({
            turnoId: 't1',
            participanteUserId: 'u1',
            alocadoPor: 'c1',
            agora: h(7),
            ...extra
        })

    it('avisa do conflito sem escalar, e escala quando a equipe aceita', async () => {
        const m = montar({ status: 'aprovado', conflitos: [CONFLITO] })
        const recusa = await alocar(m)
        expect(recusa.ok ? null : recusa.erro).toMatchObject({
            codigo: 'conflito_horario',
            message: 'Ana Souza já está em "Triagem", das 10:00 às 14:00 de 28/12/2026.'
        })
        expect(m.alocar).not.toHaveBeenCalled()

        expect((await alocar(m, { aceitarConflito: true })).ok).toBe(true)
        expect(m.alocar).toHaveBeenCalledOnce()
    })

    it('permite turno em andamento e recusa a partir do fim, mesmo aceitando conflito', async () => {
        const m = montar({ status: 'aprovado' })
        expect((await alocar(m, { agora: h(11) })).ok).toBe(true)
        expect((await alocar(m, { agora: h(12), aceitarConflito: true })).ok).toBe(false)
        expect(m.alocar).toHaveBeenCalledOnce()
    })

    it('escala a equipe interna sem cadastro aprovado, pelo nome da conta e sem perfil', async () => {
        for (const status of [null, 'pendente'] as const) {
            const m = montar({ status, conta: { role: 'coordenador' }, conflitos: [CONFLITO] })
            const recusa = await alocar(m)
            expect(recusa.ok ? null : recusa.erro.message).toContain('Ana (conta) já está em')

            expect((await alocar(m, { aceitarConflito: true })).ok).toBe(true)
            expect(m.alocar).toHaveBeenCalledWith(
                expect.objectContaining({ participanteUserId: 'u1', voluntarioPerfilId: null, origem: 'gestao' })
            )
            expect(m.enviar).toHaveBeenCalledWith(expect.objectContaining({ destinatarioUserId: 'u1' }))
        }
    })

    it('quem tem cadastro aprovado entra com o perfil, mesmo sendo da equipe', async () => {
        const m = montar({ status: 'aprovado', conta: { role: 'administrador' } })
        expect((await alocar(m)).ok).toBe(true)
        expect(m.alocar).toHaveBeenCalledWith(expect.objectContaining({ voluntarioPerfilId: 'p1' }))
    })

    it.each<[string, Estado]>([
        ['conta comum sem cadastro', { status: null, conta: { role: 'usuario' } }],
        ['candidatura pendente fora da equipe', { status: 'pendente', conta: { role: 'usuario' } }],
        ['conta desativada', { status: 'aprovado', conta: { role: 'coordenador', ativo: false } }],
        ['conta inexistente', { status: null, conta: null }]
    ])('recusa %s, sem gravar nem avisar', async (_caso, estado) => {
        const m = montar(estado)
        expect((await alocar(m)).ok).toBe(false)
        expect(m.alocar).not.toHaveBeenCalled()
        expect(m.enviar).not.toHaveBeenCalled()
    })
})
