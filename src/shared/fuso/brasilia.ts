/**
 * Conversão de horário de Brasília para instante.
 *
 * O servidor roda em UTC (Vercel), então `new Date('2026-12-28T08:00')` lê o
 * texto como 08:00 **UTC** e a tela mostra 05:00. Errar o fuso não dá erro
 * nenhum, só desloca o horário em silêncio; por isso a conversão mora aqui, num
 * lugar só.
 *
 * O deslocamento vem do `Intl`, não de uma constante `-03:00`: se o horário de
 * verão voltar, o cálculo continua certo sem mudança de código.
 */
export const FUSO_BRASILIA = 'America/Sao_Paulo'

/** `sv-SE` formata como `AAAA-MM-DD`. */
const DIA = new Intl.DateTimeFormat('sv-SE', { timeZone: FUSO_BRASILIA })

/** Dia do calendário em Brasília naquele instante (`AAAA-MM-DD`). */
export function diaEmBrasilia(instante: Date): string {
    return DIA.format(instante)
}

const DATA_HORA_LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?$/

const DESLOCAMENTO = new Intl.DateTimeFormat('en-US', { timeZone: FUSO_BRASILIA, timeZoneName: 'longOffset' })

/** Minutos a somar ao UTC para obter a hora de Brasília naquele instante (ex.: -180). */
function deslocamentoMinutos(instante: Date): number {
    const nome = DESLOCAMENTO.formatToParts(instante).find((p) => p.type === 'timeZoneName')?.value ?? 'GMT'
    const casou = /GMT([+-])(\d{2}):(\d{2})/.exec(nome)
    if (!casou) return 0
    const minutos = Number(casou[2]) * 60 + Number(casou[3])
    return casou[1] === '-' ? -minutos : minutos
}

/**
 * Instante de um horário de Brasília no formato do `datetime-local`
 * (`AAAA-MM-DDTHH:mm`, segundos opcionais). `null` quando o texto não tem esse
 * formato ou a data não existe.
 */
export function instanteDeBrasilia(local: string): Date | null {
    const casou = DATA_HORA_LOCAL.exec(local)
    if (!casou) return null
    const [ano, mes, dia, hora, minuto, segundo] = casou.slice(1).map((parte) => Number(parte ?? 0))

    const comoUtc = Date.UTC(ano, mes - 1, dia, hora, minuto, segundo)
    // `Date.UTC` normaliza 30/02 para 02/03 e 25:00 para o dia seguinte; a volta denuncia.
    if (new Date(comoUtc).toISOString().slice(0, 16) !== local.slice(0, 16) || segundo > 59) return null

    const palpite = new Date(comoUtc - deslocamentoMinutos(new Date(comoUtc)) * 60_000)
    // Segunda passada: se o palpite caiu do outro lado de uma troca de horário,
    // o deslocamento certo é o do próprio palpite.
    return new Date(comoUtc - deslocamentoMinutos(palpite) * 60_000)
}
