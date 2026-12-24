/**
 * Máscaras **progressivas** de digitação: formatam o que já foi digitado, sem
 * esperar o valor completo. O separador só aparece quando há dígito depois dele,
 * para o backspace no fim do campo nunca ficar preso num traço ou parêntese.
 *
 * São conveniência de tela. O domínio continua normalizando e validando.
 */

const digitos = (valor: string) => valor.replace(/\D/g, '')

/** `000.000.000-00` */
export function mascararCpf(valor: string): string {
    const d = digitos(valor).slice(0, 11)
    return juntar([d.slice(0, 3), '.', d.slice(3, 6), '.', d.slice(6, 9), '-', d.slice(9)])
}

/** `00000-000` */
export function mascararCep(valor: string): string {
    const d = digitos(valor).slice(0, 8)
    return juntar([d.slice(0, 5), '-', d.slice(5)])
}

/** `(00) 0000-0000` até 10 dígitos; `(00) 00000-0000` com 11. */
export function mascararTelefone(valor: string): string {
    const d = semCodigoDoPais(valor).slice(0, 11)
    if (d.length <= 2) return d.length > 0 ? `(${d}` : ''
    const corte = d.length > 10 ? 7 : 6
    return juntar([`(${d.slice(0, 2)}) ${d.slice(2, corte)}`, '-', d.slice(corte)])
}

/**
 * Número colado ou preenchido pelo navegador costuma vir com `+55`. Cortar em 11
 * dígitos sem tirar o código trocaria o DDD e perderia o fim do número. Só tira
 * quando é inequívoco: 55 também é DDD (Santa Maria/RS).
 */
function semCodigoDoPais(valor: string): string {
    const d = digitos(valor)
    const temCodigo = d.startsWith('55') && (d.length === 13 || (d.length === 12 && valor.trim().startsWith('+')))
    return temCodigo ? d.slice(2) : d
}

/** Alterna trecho e separador; para no primeiro trecho vazio. */
function juntar([primeiro, ...resto]: string[]): string {
    let saida = primeiro
    for (let i = 0; i < resto.length; i += 2) {
        if (!resto[i + 1]) break
        saida += resto[i] + resto[i + 1]
    }
    return saida
}
