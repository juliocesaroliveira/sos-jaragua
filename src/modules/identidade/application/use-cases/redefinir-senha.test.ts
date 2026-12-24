import { describe, expect, it, vi } from 'vitest'
import type { SituacaoConta } from '../ports/usuario-repository'
import { EnviarRedefinicaoSenhaUseCase } from './redefinir-senha'

vi.mock('@/src/modules/auditoria', () => ({ withAudit: vi.fn() }))

const CONTA: SituacaoConta = {
    nome: 'Ana',
    email: 'ana@exemplo.test',
    role: 'voluntario',
    ativo: true,
    anonimizada: false
}

function montar(conta: SituacaoConta | null, temSenha = true) {
    const enviarLinkRedefinicao = vi.fn(async () => undefined)
    const avisarContaSemSenha = vi.fn(async () => undefined)
    const caso = new EnviarRedefinicaoSenhaUseCase(
        { buscarSituacao: async () => conta, possuiSenhaPropria: async () => temSenha },
        { enviarLinkRedefinicao, avisarContaSemSenha }
    )
    return { caso, enviarLinkRedefinicao, avisarContaSemSenha }
}

const PEDIDO = { userId: 'u-1', token: 'tok' }

describe('EnviarRedefinicaoSenhaUseCase', () => {
    it('envia o link a quem tem senha própria', async () => {
        const m = montar(CONTA)
        await m.caso.executar(PEDIDO)
        expect(m.enviarLinkRedefinicao).toHaveBeenCalledWith({ nome: 'Ana', email: 'ana@exemplo.test' }, 'tok')
        expect(m.avisarContaSemSenha).not.toHaveBeenCalled()
    })

    it('explica, sem link, a quem entra pelo Google ou Facebook', async () => {
        const m = montar(CONTA, false)
        await m.caso.executar(PEDIDO)
        expect(m.enviarLinkRedefinicao).not.toHaveBeenCalled()
        expect(m.avisarContaSemSenha).toHaveBeenCalledWith({ nome: 'Ana', email: 'ana@exemplo.test' })
    })

    it('não envia nada a conta desativada ou inexistente', async () => {
        for (const conta of [{ ...CONTA, ativo: false }, null]) {
            const m = montar(conta)
            await m.caso.executar(PEDIDO)
            expect(m.enviarLinkRedefinicao).not.toHaveBeenCalled()
            expect(m.avisarContaSemSenha).not.toHaveBeenCalled()
        }
    })
})
