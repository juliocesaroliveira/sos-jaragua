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
import { normalizarNomeItem } from '../../domain/receita-kit'
import type { DadosItem, ItemRepository } from '../ports/estoque-repository'

export type EntradaEditarItem = DadosItem & {
    itemId: string
    /** Quem edita viu que os números já lançados não são convertidos. */
    confirmaUnidade?: boolean
}

/**
 * Corrige nome, categoria e unidade de um item já cadastrado.
 *
 * Trocar a unidade **não converte nada**: saldo, mínimo, movimentos e receitas de
 * kit guardam só o número, que passa a ser lido na nova unidade. Por isso exige
 * confirmação explícita.
 */
export class EditarItemUseCase implements UseCase<EntradaEditarItem, { itemId: string }> {
    constructor(private readonly itens: ItemRepository) {}

    async executar(entrada: EntradaEditarItem): Promise<Result<{ itemId: string }, DomainError>> {
        const { itemId, categoria, unidadeMedida } = entrada
        const nome = entrada.nome.trim()
        if (!nome) {
            return falha(
                new ValidacaoError('Revise os campos destacados.', { campos: { nome: 'Informe o nome do item.' } })
            )
        }

        const anterior = await this.itens.buscarPorId(itemId)
        if (!anterior) return falha(new NaoEncontradoError('Item não encontrado.'))

        const antes: DadosItem = {
            nome: anterior.nome,
            categoria: anterior.categoria,
            unidadeMedida: anterior.unidadeMedida
        }
        const depois: DadosItem = { nome, categoria, unidadeMedida }

        if (antes.nome === nome && antes.categoria === categoria && antes.unidadeMedida === unidadeMedida) {
            return ok({ itemId })
        }

        if (antes.unidadeMedida !== unidadeMedida && !entrada.confirmaUnidade) {
            return falha(
                new DomainError(
                    'confirmar_unidade',
                    'Confirme a troca de unidade: as quantidades já lançadas não são convertidas.'
                )
            )
        }

        // Acertar acento ou maiúscula continua possível mesmo que já exista uma
        // duplicata antiga: a edição não cria o problema.
        const verificarNome = normalizarNomeItem(antes.nome) !== normalizarNomeItem(nome)

        try {
            await withAudit(
                {
                    entidade: 'Doacao',
                    acao: 'update',
                    tabela: 'item',
                    dadosAnteriores: async () => ({ ...antes }),
                    extrair: () => ({ entidadeId: itemId, dadosNovos: { ...depois } })
                },
                async () => {
                    const resultado = await this.itens.editar(itemId, depois, verificarNome)
                    // Lançar é o que impede a trilha de registrar uma edição que não houve.
                    if (resultado === 'nome_em_uso') throw new NomeEmUso()
                    if (resultado === 'nao_encontrado') throw new NaoEncontradoError('Item não encontrado.')
                }
            )
        } catch (erro) {
            if (erro instanceof NomeEmUso || erro instanceof NaoEncontradoError) return falha(erro)
            throw erro
        }

        return ok({ itemId })
    }
}

class NomeEmUso extends ValidacaoError {
    constructor() {
        super('Revise os campos destacados.', { campos: { nome: 'Já existe outro item com este nome.' } })
    }
}
