/**
 * Repetição de alertas da gestão (BRD §6).
 *
 * A janela de silêncio vale **por item e por kit**, não pelo tipo do alerta:
 * antes, o arroz em falta às 8h calava a falta de água das 9h.
 *
 * `contextos` são os das notificações do mesmo tipo dentro da janela. Vêm de uma
 * coluna `jsonb`, por isso a leitura não confia na forma. Alerta antigo, sem id no
 * contexto, não silencia nada: no pior caso repete um aviso, nunca esconde um.
 */
export function aindaNaoAlertados<T extends { id: string }>(
    atuais: T[],
    contextos: (Record<string, unknown> | null)[],
    lista: 'itens' | 'kits'
): T[] {
    const alertados = new Set(
        contextos.flatMap((contexto) => {
            const registros = contexto?.[lista]
            return Array.isArray(registros) ? registros.map((r: { id?: unknown } | null) => r?.id) : []
        })
    )
    return atuais.filter((atual) => !alertados.has(atual.id))
}
