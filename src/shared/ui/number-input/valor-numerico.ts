import { NumberParser } from '@internationalized/number'

/**
 * Fronteira entre o texto que a pessoa vê (pt-BR: `1.500`, `2,5`) e o valor que
 * os formulários recebem (canônico: `1500`, `2.5`, sempre legível por
 * `Number()`).
 *
 * Sem ela, o texto formatado chegava ao formulário e `Number('1.500')` virava
 * 1,5: errado em silêncio, porque continua sendo um número válido.
 */
const LOCALE = 'pt-BR'

const LEITOR = new NumberParser(LOCALE, { maximumFractionDigits: 20 })

/** Texto exibido → canônico. Vazio ou ilegível → `''`, que os esquemas tratam como não preenchido. */
export function paraCanonico(texto: string): string {
    if (texto.trim() === '') return ''
    const numero = LEITOR.parse(texto)
    return Number.isFinite(numero) ? String(numero) : ''
}

/** Canônico → texto exibido. */
export function paraExibicao(canonico: string | undefined, casasDecimais: number): string {
    if (canonico === undefined || canonico.trim() === '') return ''
    const numero = Number(canonico)
    if (!Number.isFinite(numero)) return ''
    return new Intl.NumberFormat(LOCALE, { maximumFractionDigits: casasDecimais }).format(numero)
}
