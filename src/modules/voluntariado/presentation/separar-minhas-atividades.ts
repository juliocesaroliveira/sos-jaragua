/**
 * Separa os turnos da pessoa em próximos (do mais perto ao mais distante) e
 * histórico (do mais recente ao mais antigo). Turno em andamento ainda é
 * "próximo": é justamente o que ela precisa achar primeiro.
 */
export function separarMinhasAtividades<T extends { inicio: string; fim: string }>(
    turnos: T[],
    agora: Date
): { proximos: T[]; historico: T[] } {
    const terminou = (t: T) => new Date(t.fim).getTime() <= agora.getTime()
    return {
        proximos: turnos.filter((t) => !terminou(t)).sort((a, b) => a.inicio.localeCompare(b.inicio)),
        historico: turnos.filter(terminou).sort((a, b) => b.inicio.localeCompare(a.inicio))
    }
}
