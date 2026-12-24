export const TAMANHO_MAXIMO_TERMO = 100

/**
 * Termo de busca vindo da URL ou do cliente, saneado. Vazio vira `undefined`, para
 * a página do servidor e o cliente montarem a mesma `queryKey`.
 */
export function termoDeBusca(valor: unknown): string | undefined {
    if (typeof valor !== 'string') return undefined
    return valor.trim().slice(0, TAMANHO_MAXIMO_TERMO).trim() || undefined
}

/** Compara sem acento e sem caixa, para filtros feitos na própria tela. */
export function contemTermo(texto: string, termo: string): boolean {
    return semAcento(texto).includes(semAcento(termo.trim()))
}

function semAcento(texto: string): string {
    return texto
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase()
}
