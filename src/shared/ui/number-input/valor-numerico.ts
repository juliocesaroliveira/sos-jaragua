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

/** Um único ponto com dígitos em volta: `2.5`, `0.125`, `1500.75`. */
const COM_UM_PONTO = /^(-?\d*)\.(\d+)$/
/** `1.500`: em pt-BR é mil e quinhentos, não um e meio. */
const MILHAR = /^-?[1-9]\d{0,2}\.\d{3}$/

/**
 * Troca por vírgula o ponto que só pode ser decimal (`2.5` → `2,5`). O leitor
 * pt-BR ignora todo ponto, e quem digita `2.5` no teclado numérico gravaria 25.
 */
export function pontoDecimalParaVirgula(texto: string): string {
    const limpo = texto.trim()
    return MILHAR.test(limpo) ? texto : limpo.replace(COM_UM_PONTO, '$1,$2')
}

/** Texto exibido → canônico. Vazio ou ilegível → `''`, que os esquemas tratam como não preenchido. */
export function paraCanonico(texto: string): string {
    if (texto.trim() === '') return ''
    const numero = LEITOR.parse(pontoDecimalParaVirgula(texto))
    return Number.isFinite(numero) ? String(numero) : ''
}

/** Canônico → texto exibido. */
export function paraExibicao(canonico: string | undefined, casasDecimais: number): string {
    if (canonico === undefined || canonico.trim() === '') return ''
    const numero = Number(canonico)
    if (!Number.isFinite(numero)) return ''
    return new Intl.NumberFormat(LOCALE, { maximumFractionDigits: casasDecimais }).format(numero)
}
