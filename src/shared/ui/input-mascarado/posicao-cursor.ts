/**
 * Onde deixar o cursor depois de reaplicar a máscara: logo após o mesmo dígito
 * que o antecedia. Sem isso, corrigir um número no meio joga o cursor para o fim
 * a cada tecla.
 */
export function posicaoDoCursor(digitado: string, cursor: number, mascarado: string): number {
    // No fim do campo, continua no fim — inclusive depois de um separador novo.
    if (cursor >= digitado.length) return mascarado.length

    let restantes = digitado.slice(0, cursor).replace(/\D/g, '').length
    if (restantes === 0) return 0
    for (let i = 0; i < mascarado.length; i++) {
        if (/\d/.test(mascarado[i]) && --restantes === 0) return i + 1
    }
    return mascarado.length
}
