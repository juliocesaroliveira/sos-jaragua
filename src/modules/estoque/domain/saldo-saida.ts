import { arredondar } from './quantidade'

/**
 * Índices das linhas em que a quantidade pedida passa do saldo do item.
 *
 * Soma as linhas do mesmo item: duas de 6 com saldo 10 passam, embora nenhuma
 * passe sozinha. Item sem saldo conhecido é ignorado — quem decide é sempre o
 * servidor, com o saldo travado.
 */
export function linhasAcimaDoSaldo(
    linhas: { itemId: string; quantidade: number }[],
    saldos: ReadonlyMap<string, number>
): number[] {
    const pedido = new Map<string, number>()
    return linhas.flatMap(({ itemId, quantidade }, indice) => {
        const saldo = saldos.get(itemId)
        if (saldo === undefined || !Number.isFinite(quantidade)) return []
        const total = arredondar((pedido.get(itemId) ?? 0) + quantidade)
        pedido.set(itemId, total)
        return total > saldo ? [indice] : []
    })
}
