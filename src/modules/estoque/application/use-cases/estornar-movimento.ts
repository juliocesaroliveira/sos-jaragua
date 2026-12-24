import { DomainError, falha, ok, type Result, type UseCase } from '@/src/shared/kernel'
import { withAudit } from '@/src/modules/auditoria'
import { ROTULO_TIPO_MOVIMENTO, validarMotivoEstorno, type TipoMovimento } from '../../domain/estorno'
import { ABREVIACAO_UNIDADE } from '../../domain/item'
import { formatarQuantidade } from '../../domain/quantidade'
import type { EstornoRepository } from '../ports/estoque-repository'

export type EntradaEstornarMovimento = {
    tipo: TipoMovimento
    id: string
    motivo: string
    estornadoPor: string
}

/**
 * Desfaz um lançamento inteiro (specs/027-estorno-estoque): ele fica marcado, sai
 * das contas e o saldo volta ao que seria sem ele. Nada é apagado.
 */
export class EstornarMovimentoUseCase implements UseCase<EntradaEstornarMovimento, { id: string }> {
    constructor(private readonly estornos: EstornoRepository) {}

    async executar(entrada: EntradaEstornarMovimento): Promise<Result<{ id: string }, DomainError>> {
        const motivo = validarMotivoEstorno(entrada.motivo)
        if (!motivo.ok) return motivo

        const pedido = { ...entrada, motivo: motivo.valor }
        const resultado = await withAudit(
            {
                entidade: 'Doacao',
                acao: 'update',
                tabela: entrada.tipo,
                // A recusa também fica na trilha, como na saída bloqueada.
                extrair: (r) => ({
                    entidadeId: entrada.id,
                    dadosNovos:
                        'itens' in r
                            ? {
                                  estornado: true,
                                  motivo: pedido.motivo,
                                  estornadoPor: pedido.estornadoPor,
                                  itens: r.itens
                              }
                            : { estornoRecusado: true, motivo: pedido.motivo, ...r }
                })
            },
            () => this.estornos.estornar(pedido)
        )

        if ('recusa' in resultado) {
            return falha(
                resultado.recusa === 'ja_estornado'
                    ? new DomainError('ja_estornado', 'Este lançamento já foi estornado.')
                    : new DomainError('nao_encontrado', 'Lançamento não encontrado.')
            )
        }

        if ('deficits' in resultado) {
            const d = resultado.deficits[0]
            const unidade = ABREVIACAO_UNIDADE[d.unidadeMedida]
            return falha(
                new DomainError(
                    'estorno_bloqueado',
                    `${ROTULO_TIPO_MOVIMENTO[entrada.tipo]} de ${formatarQuantidade(d.necessario)} ${unidade}, mas o saldo de ${d.nome} é de ${formatarQuantidade(d.disponivel)} ${unidade}: parte já saiu. Estorne antes a saída ou o descarte correspondente.`,
                    { deficits: resultado.deficits }
                )
            )
        }

        return ok({ id: entrada.id })
    }
}
