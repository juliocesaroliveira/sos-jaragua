import type { UnidadeMedida } from '@/src/modules/estoque/domain/item'
import {
    CRISE_ZERADA,
    componenteGargalo,
    faltasParaDemanda,
    kitsNecessarios,
    kitsPossiveis,
    percentualAtendido,
    temDeficit,
    type BaseDemanda,
    type VariaveisCrise
} from '../../domain/projecao'
import type {
    CriseRepository,
    EstoqueQueryPort,
    KitParaProjecao,
    MetricaKitRepository
} from '../ports/logistica-repository'

export type FaltaDeItem = { itemId: string; nome: string; unidadeMedida: UnidadeMedida; falta: number }

export type ProjecaoKit = {
    kitId: string
    nome: string
    ativo: boolean
    /** `null` quando o kit não tem métrica de demanda configurada (BR-INT-01). */
    baseDemanda: BaseDemanda | null
    proporcao: number | null
    necessarios: number
    possiveis: number
    percentualAtendido: number | null
    deficit: boolean
    /** Nome do componente que limita a capacidade, quando há receita. */
    gargalo: string | null
    /** O que repor para cobrir a demanda, do mais ao menos crítico. Vazio sem déficit ou em kit inativo. */
    faltas: FaltaDeItem[]
    temReceita: boolean
}

export type Projecao = {
    crise: VariaveisCrise
    criseAtualizadaEm: string | null
    kits: ProjecaoKit[]
    /** Kits com métrica configurada cuja capacidade não cobre a demanda. */
    kitsEmDeficit: number
    /** O kit em déficit com a menor cobertura; `null` quando nenhum está. */
    piorKit: ProjecaoKit | null
    /**
     * Itens usados por mais de um kit ativo. A capacidade de cada kit é calculada
     * como se ele usasse o estoque sozinho, então esses saldos não se somam.
     */
    itensDisputados: string[]
    /** Algum kit usa a base de desabrigados e o número ainda não foi informado. */
    faltaDesabrigados: boolean
}

/**
 * Kits que contam para a demanda: ativos e com métrica. Não há total entre eles:
 * a sobra de um tipo de kit não cobre a falta de outro.
 */
export function comDemanda(kits: ProjecaoKit[]): ProjecaoKit[] {
    return kits.filter((k) => k.ativo && k.baseDemanda !== null)
}

/**
 * BR-INT-01 + BR-INT-02 — projeção de demanda × capacidade (DESIGN.md §11).
 *
 * Lê Estoque apenas pelo `EstoqueQueryPort`, preservando o isolamento entre os
 * bounded contexts mesmo com as tabelas no mesmo banco (DESIGN.md §3).
 */
export class ProjetarDemandaUseCase {
    constructor(
        private readonly crises: CriseRepository,
        private readonly metricas: MetricaKitRepository,
        private readonly estoque: EstoqueQueryPort
    ) {}

    async executar(): Promise<Projecao> {
        const [vigente, metricas, kits, saldos] = await Promise.all([
            this.crises.vigente(),
            this.metricas.listar(),
            this.estoque.kitsComReceita(),
            this.estoque.saldoPorItem()
        ])

        const crise: VariaveisCrise = vigente
            ? {
                  totalFamiliasAfetadas: vigente.totalFamiliasAfetadas,
                  totalPessoasAfetadas: vigente.totalPessoasAfetadas,
                  totalPessoasDesabrigadas: vigente.totalPessoasDesabrigadas
              }
            : CRISE_ZERADA

        const metricaPorKit = new Map(metricas.map((m) => [m.kitId, m]))
        const nomePorItem = new Map(kits.flatMap((k) => k.componentes.map((c) => [c.itemId, c.nome] as const)))

        const projecoes: ProjecaoKit[] = kits.map((kit) => {
            const metrica = metricaPorKit.get(kit.kitId) ?? null
            const possiveis = kitsPossiveis(kit.componentes, saldos)
            const necessarios = metrica ? kitsNecessarios(metrica, crise) : 0
            const deficit = temDeficit(necessarios, possiveis)
            const idGargalo = componenteGargalo(kit.componentes, saldos)

            return {
                kitId: kit.kitId,
                nome: kit.nome,
                ativo: kit.ativo,
                baseDemanda: metrica?.baseDemanda ?? null,
                proporcao: metrica?.proporcao ?? null,
                necessarios,
                possiveis,
                percentualAtendido: percentualAtendido(necessarios, possiveis),
                deficit,
                gargalo: idGargalo ? (nomePorItem.get(idGargalo) ?? null) : null,
                faltas:
                    deficit && kit.ativo
                        ? faltasParaDemanda(kit.componentes, saldos, necessarios).map(
                              ({ itemId, nome, unidadeMedida, falta }) => ({ itemId, nome, unidadeMedida, falta })
                          )
                        : [],
                temReceita: kit.componentes.length > 0
            }
        })

        const contam = comDemanda(projecoes)
        const emDeficit = contam
            .filter((p) => p.deficit)
            .sort(
                (a, b) =>
                    a.possiveis / a.necessarios - b.possiveis / b.necessarios ||
                    b.necessarios - b.possiveis - (a.necessarios - a.possiveis)
            )

        return {
            crise,
            criseAtualizadaEm: vigente?.atualizadoEm ?? null,
            kits: projecoes,
            kitsEmDeficit: emDeficit.length,
            piorKit: emDeficit[0] ?? null,
            itensDisputados: itensEmMaisDeUmKit(kits.filter((k) => k.ativo)),
            faltaDesabrigados:
                vigente !== null &&
                crise.totalPessoasDesabrigadas === null &&
                contam.some((p) => p.baseDemanda === 'por_pessoa_desabrigada')
        }
    }
}

function itensEmMaisDeUmKit(kits: KitParaProjecao[]): string[] {
    const vistos = new Set<string>()
    const disputados = new Map<string, string>()
    for (const { itemId, nome } of kits.flatMap((k) => k.componentes)) {
        if (vistos.has(itemId)) disputados.set(itemId, nome)
        vistos.add(itemId)
    }
    return [...disputados.values()]
}
