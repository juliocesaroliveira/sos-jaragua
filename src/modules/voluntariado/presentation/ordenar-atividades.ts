import type { LinhaAtividade } from './queries/atividades'

/**
 * Ordem da tela de gestão: o que ainda vai acontecer primeiro, da data mais
 * próxima à mais distante; depois o que já passou, do mais recente ao mais antigo.
 * Sem turnos fica no fim.
 */
export function ordenarAtividades<T extends Pick<LinhaAtividade, 'inicio' | 'fim'>>(
    atividades: readonly T[],
    agora: Date
): T[] {
    const chave = (a: T) => {
        if (!a.inicio || !a.fim) return { grupo: 2, ordem: 0 }
        const inicio = new Date(a.inicio).getTime()
        return new Date(a.fim).getTime() > agora.getTime() ? { grupo: 0, ordem: inicio } : { grupo: 1, ordem: -inicio }
    }
    return atividades
        .map((atividade) => ({ atividade, ...chave(atividade) }))
        .sort((a, b) => a.grupo - b.grupo || a.ordem - b.ordem)
        .map(({ atividade }) => atividade)
}
