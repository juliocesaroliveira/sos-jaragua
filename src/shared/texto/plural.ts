const NUMERO = new Intl.NumberFormat('pt-BR')

/** "1 turno", "2 turnos" — a tela nunca escreve "turno(s)". */
export function plural(quantidade: number, singular: string, varios: string): string {
    return `${NUMERO.format(quantidade)} ${quantidade === 1 ? singular : varios}`
}
