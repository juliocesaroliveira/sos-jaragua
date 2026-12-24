/**
 * Alerta `deficit_atendimento` (BRD §6: "A capacidade de montagem de kits está X%
 * abaixo da demanda de vítimas"), **por kit**. Somar kits de tipos diferentes
 * deixava a sobra de um esconder a falta de outro.
 */
export type KitComDemanda = { id: string; nome: string; necessarios: number; possiveis: number }

export type KitEmDeficit = KitComDemanda & { deficitPercentual: number }

/** Kits cujo déficit alcança o limiar, do pior para o menos grave. */
export function kitsAcimaDoLimiar(kits: KitComDemanda[], limiarPercentual: number): KitEmDeficit[] {
    return (
        kits
            .filter((k) => k.necessarios > 0 && k.possiveis < k.necessarios)
            // Campo a campo: o resultado vai para o contexto da notificação.
            .map(({ id, nome, necessarios, possiveis }) => ({
                id,
                nome,
                necessarios,
                possiveis,
                deficitPercentual: Math.round(((necessarios - possiveis) / necessarios) * 100)
            }))
            .filter((k) => k.deficitPercentual >= limiarPercentual)
            .sort((a, b) => b.deficitPercentual - a.deficitPercentual)
    )
}

/** Cita o pior; os demais entram como contagem. Espera a lista já ordenada. */
export function mensagemDeficit(kits: KitEmDeficit[]) {
    const [pior, ...outros] = kits
    if (!pior) return null

    const resto =
        outros.length === 0
            ? ''
            : outros.length === 1
              ? ` ${outros[0].nome} também está em déficit.`
              : ` Outros ${outros.length} kits também estão em déficit.`

    return {
        titulo: 'Déficit de atendimento',
        mensagem: `A capacidade de montagem de ${pior.nome} está ${pior.deficitPercentual}% abaixo da demanda de vítimas.${resto}`,
        contexto: { kits }
    }
}
