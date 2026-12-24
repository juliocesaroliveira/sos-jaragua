import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { NotificacaoService } from '@/src/modules/notificacoes/application/ports/notificacao-service'
import type { UsuarioRepository } from '@/src/modules/identidade/application/ports/usuario-repository'
import type { DadosAtualizaveis } from '../../domain/candidatura'
import type { Atividade, AtividadeRepository } from '../ports/atividade-repository'
import type { CadastroDoTitular, VoluntarioRepository } from '../ports/voluntario-repository'
import { AtualizarCadastroUseCase } from './atualizar-cadastro'
import { EditarAtividadeUseCase } from './gerir-atividade'

const auditorias: unknown[] = []
vi.mock('@/src/modules/auditoria', () => ({
    withAudit: async <T>(opcoes: { extrair: (r: T) => unknown }, fn: () => Promise<T>) => {
        const resultado = await fn()
        auditorias.push(opcoes.extrair(resultado))
        return resultado
    }
}))

beforeEach(() => {
    auditorias.length = 0
})

const DADOS: DadosAtualizaveis = {
    telefone: '4733334444',
    cep: '89250000',
    bairro: 'Centro',
    profissao: 'Enfermeira',
    restricoesSaude: null,
    veiculoProprio: true,
    tipoVeiculo: 'carro',
    disponibilidade: ['manha', 'noite'],
    habilidadeIds: ['h1', 'h2']
}

describe('AtualizarCadastroUseCase', () => {
    function montar(cadastro: Partial<CadastroDoTitular> | null = {}, gravou = true) {
        const atualizarCadastro = vi.fn<VoluntarioRepository['atualizarCadastro']>(async () => gravou)
        const voluntarios = {
            buscarCadastro: async () =>
                cadastro && { perfilId: 'p1', status: 'aprovado', anonimizado: false, dados: DADOS, ...cadastro },
            atualizarCadastro
        } as unknown as VoluntarioRepository
        const caso = new AtualizarCadastroUseCase({
            executar: (fn) => fn({ voluntarios, usuarios: {} as UsuarioRepository })
        })
        return { atualizarCadastro, executar: (dados = DADOS) => caso.executar({ userId: 'u1', dados }) }
    }

    it.each(['aprovado', 'pendente'] as const)('grava normalizado com a candidatura %s', async (status) => {
        const { executar, atualizarCadastro } = montar({ status })
        const r = await executar({ ...DADOS, telefone: '(47) 99999-8888', cep: '89251-100', veiculoProprio: false })

        expect(r).toEqual({ ok: true, valor: { alterado: true } })
        expect(atualizarCadastro).toHaveBeenCalledExactlyOnceWith({
            perfilId: 'p1',
            dados: { ...DADOS, telefone: '47999998888', cep: '89251100', veiculoProprio: false, tipoVeiculo: null }
        })
    })

    it('a trilha guarda os nomes dos campos, nunca os valores', async () => {
        await montar().executar({ ...DADOS, telefone: '47999998888', restricoesSaude: 'Asma' })
        expect(auditorias).toEqual([
            { entidadeId: 'p1', dadosNovos: { camposAlterados: ['telefone', 'restricoesSaude'] } }
        ])
    })

    it('mesmas opções em outra ordem não são mudança', async () => {
        const { executar, atualizarCadastro } = montar()
        const r = await executar({ ...DADOS, disponibilidade: ['noite', 'manha'], habilidadeIds: ['h2', 'h1'] })
        expect(r).toEqual({ ok: true, valor: { alterado: false } })
        expect(atualizarCadastro).not.toHaveBeenCalled()
    })

    it('recusa valores inválidos por campo', async () => {
        const r = await montar().executar({ ...DADOS, telefone: '123', cep: '1', disponibilidade: [] })
        expect(r.ok).toBe(false)
        if (!r.ok) {
            expect(Object.keys(r.erro.detalhes?.campos as object).sort()).toEqual([
                'cep',
                'disponibilidade',
                'telefone'
            ])
        }
    })

    it.each([
        ['rejeitada', { status: 'rejeitado' as const }, 'cadastro_fora_de_edicao'],
        ['com dados eliminados', { anonimizado: true }, 'nao_encontrado'],
        ['inexistente', null, 'nao_encontrado']
    ])('recusa candidatura %s', async (_nome, cadastro, codigo) => {
        const { executar, atualizarCadastro } = montar(cadastro)
        const r = await executar({ ...DADOS, bairro: 'Amizade' })
        expect(!r.ok && r.erro.codigo).toBe(codigo)
        expect(atualizarCadastro).not.toHaveBeenCalled()
    })

    it('rejeição concorrente vira recusa, sem auditoria', async () => {
        const r = await montar({ status: 'pendente' }, false).executar({ ...DADOS, bairro: 'Amizade' })
        expect(!r.ok && r.erro.codigo).toBe('cadastro_fora_de_edicao')
        expect(auditorias).toEqual([])
    })
})

describe('EditarAtividadeUseCase', () => {
    const ATUAL: Atividade = {
        id: 'a1',
        titulo: 'Triagem de roupas',
        categoriaId: 'c1',
        local: 'Arena',
        status: 'aberta',
        criadoPor: 'u9'
    }

    function montar(status: Atividade['status'] = 'aberta') {
        const atualizar = vi.fn<AtividadeRepository['atualizar']>(async (d) => ({ ...ATUAL, ...d, status }))
        const destinatariosDaAtividade = vi.fn(async () => [{ userId: 'u1', nome: 'Ana' }])
        const enviarEmLote = vi.fn()
        const caso = new EditarAtividadeUseCase(
            {
                buscarPorId: async () => ({ ...ATUAL, status }),
                atualizar,
                destinatariosDaAtividade
            } as unknown as AtividadeRepository,
            { enviarEmLote } as unknown as NotificacaoService
        )
        const base = { id: 'a1', titulo: ATUAL.titulo, categoriaId: 'c1', local: ATUAL.local }
        return {
            atualizar,
            destinatariosDaAtividade,
            enviarEmLote,
            executar: (mudanca: Partial<typeof base>) => caso.executar({ ...base, ...mudanca })
        }
    }

    it('avisa o que mudou a quem tem turno não terminado', async () => {
        const { executar, enviarEmLote, destinatariosDaAtividade } = montar()
        await executar({ local: ' Escola Centro ' })

        expect(destinatariosDaAtividade).toHaveBeenCalledWith('a1', { terminaDepoisDe: expect.any(Date) })
        expect(enviarEmLote).toHaveBeenCalledExactlyOnceWith([
            expect.objectContaining({
                destinatarioUserId: 'u1',
                mensagem:
                    'A atividade "Triagem de roupas" mudou: o local agora é "Escola Centro". Sua escala continua confirmada.'
            })
        ])
    })

    it('salvar sem mudar nada não grava nem avisa', async () => {
        const { executar, atualizar, enviarEmLote } = montar()
        expect((await executar({ titulo: 'Triagem de roupas ' })).ok).toBe(true)
        expect(atualizar).not.toHaveBeenCalled()
        expect(enviarEmLote).not.toHaveBeenCalled()
    })

    it.each(['encerrada', 'cancelada'] as const)('corrige atividade %s sem avisar', async (status) => {
        const { executar, atualizar, enviarEmLote } = montar(status)
        await executar({ titulo: 'Triagem' })
        expect(atualizar).toHaveBeenCalledOnce()
        expect(enviarEmLote).not.toHaveBeenCalled()
    })
})
