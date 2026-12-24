import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AutenticacaoService } from '../ports/autenticacao-service'
import type { SituacaoConta, UsuarioRepository } from '../ports/usuario-repository'
import { AlterarAcessoContaUseCase } from './alterar-acesso-conta'

const auditorias: unknown[] = []

vi.mock('@/src/modules/auditoria', () => ({
    withAudit: async <T>(opcoes: { extrair: (r: T) => unknown }, fn: () => Promise<T>) => {
        const r = await fn()
        auditorias.push(opcoes.extrair(r))
        return r
    }
}))

const CONTA: SituacaoConta = {
    nome: 'Ana',
    email: 'ana@exemplo.test',
    role: 'coordenador',
    ativo: true,
    anonimizada: false
}

function montar(conta: SituacaoConta | null, administradores = ['admin-1']) {
    const definirAtivo = vi.fn<UsuarioRepository['definirAtivo']>(async () => undefined)
    const encerrarSessoes = vi.fn<AutenticacaoService['encerrarSessoes']>(async () => undefined)
    const usuarios = {
        buscarSituacao: async () => conta,
        definirAtivo,
        travarAdministradoresAtivos: async () => administradores
    } as unknown as UsuarioRepository
    const caso = new AlterarAcessoContaUseCase(
        usuarios,
        { executar: (fn) => fn(usuarios) },
        { criarConta: vi.fn(), definirSenha: vi.fn(), encerrarSessoes }
    )
    return { caso, definirAtivo, encerrarSessoes }
}

async function codigoDaRecusa(m: ReturnType<typeof montar>, entrada: { id: string; ativo: boolean }) {
    const r = await m.caso.executar({ ...entrada, atorUserId: 'admin-1' })
    expect(m.definirAtivo).not.toHaveBeenCalled()
    expect(m.encerrarSessoes).not.toHaveBeenCalled()
    expect(auditorias).toHaveLength(0)
    return r.ok ? null : r.erro.codigo
}

beforeEach(() => {
    auditorias.length = 0
})

describe('AlterarAcessoContaUseCase', () => {
    it('desativa, encerra as sessões e audita', async () => {
        const m = montar(CONTA)
        expect((await m.caso.executar({ id: 'u-1', ativo: false, atorUserId: 'admin-1' })).ok).toBe(true)
        expect(m.definirAtivo).toHaveBeenCalledWith('u-1', false)
        expect(m.encerrarSessoes).toHaveBeenCalledWith('u-1')
        expect(auditorias).toEqual([{ entidadeId: 'u-1', dadosNovos: { ativo: false } }])
    })

    it('reativa sem mexer em sessões', async () => {
        const m = montar({ ...CONTA, ativo: false })
        expect((await m.caso.executar({ id: 'u-1', ativo: true, atorUserId: 'admin-1' })).ok).toBe(true)
        expect(m.definirAtivo).toHaveBeenCalledWith('u-1', true)
        expect(m.encerrarSessoes).not.toHaveBeenCalled()
    })

    it('recusa conta inexistente, a própria conta, conta anonimizada e o último administrador', async () => {
        expect(await codigoDaRecusa(montar(null), { id: 'u-1', ativo: false })).toBe('nao_encontrado')
        expect(await codigoDaRecusa(montar(CONTA), { id: 'admin-1', ativo: false })).toBe('propria_conta')
        expect(
            await codigoDaRecusa(montar({ ...CONTA, ativo: false, anonimizada: true }), { id: 'u-1', ativo: true })
        ).toBe('conta_anonimizada')
        expect(
            await codigoDaRecusa(montar({ ...CONTA, role: 'administrador' }, ['u-1']), { id: 'u-1', ativo: false })
        ).toBe('ultimo_administrador')
    })

    it('repetir o pedido conclui sem gravar nem auditar de novo', async () => {
        const m = montar({ ...CONTA, ativo: false })
        expect((await m.caso.executar({ id: 'u-1', ativo: false, atorUserId: 'admin-1' })).ok).toBe(true)
        expect(m.definirAtivo).not.toHaveBeenCalled()
        expect(auditorias).toHaveLength(0)
    })

    it('falha ao encerrar sessões não desfaz a desativação', async () => {
        const m = montar(CONTA)
        m.encerrarSessoes.mockRejectedValueOnce(new Error('fora do ar'))
        expect((await m.caso.executar({ id: 'u-1', ativo: false, atorUserId: 'admin-1' })).ok).toBe(true)
    })
})
