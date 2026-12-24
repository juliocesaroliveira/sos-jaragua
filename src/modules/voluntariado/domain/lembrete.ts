/**
 * Lembrete diário de turno (DESIGN.md §12). O plano da Vercel só permite um envio
 * por dia, então quem entra num turno que começa antes do próximo envio não recebe
 * lembrete — e precisa saber disso na hora.
 */

/** Mesmo horário de `vercel.json`: 12:00 UTC, 9h em Brasília. */
export const HORA_UTC_DO_LEMBRETE = 12

/** No plano Hobby, a execução pode ocorrer a qualquer momento dentro da hora agendada. */
const ATRASO_MAXIMO_MS = 60 * 60 * 1000

function receberaLembrete(inicio: Date, agora: Date): boolean {
    const proximo = new Date(agora)
    proximo.setUTCHours(HORA_UTC_DO_LEMBRETE, 0, 0, 0)
    if (proximo.getTime() <= agora.getTime()) proximo.setUTCDate(proximo.getUTCDate() + 1)
    return inicio.getTime() >= proximo.getTime() + ATRASO_MAXIMO_MS
}

/** Frase a acrescentar à confirmação; vazia quando o lembrete vem ou o turno já começou. */
export function avisoSemLembrete(inicio: Date, agora: Date): string {
    if (inicio.getTime() <= agora.getTime() || receberaLembrete(inicio, agora)) return ''
    return ' Este turno começa antes do próximo lembrete automático: anote o horário.'
}
