import 'server-only'
import type { SessaoAtor } from '@/src/shared/auth/sessao'
import type { CorBadge } from '@/src/shared/ui/badge/badge'
import { plural } from '@/src/shared/texto/plural'
import { projecaoDeCrise } from '@/src/modules/logistica/presentation/queries/dashboard'
import { contarMeusProximosTurnos } from '@/src/modules/voluntariado/presentation/queries/atividades'
import { contarCandidaturasPendentes } from '@/src/modules/voluntariado/presentation/queries/candidaturas'

export type Pendencia = { texto: string; cor: CorBadge }

/** O que espera a pessoa em cada destino. `null` = nada a mostrar no card. */
const PENDENCIAS: Record<string, (ator: SessaoAtor) => Promise<Pendencia | null>> = {
    '/cadastros-pendentes': async () => {
        const total = await contarCandidaturasPendentes()
        return total > 0
            ? { texto: plural(total, 'cadastro aguardando', 'cadastros aguardando'), cor: 'warning' }
            : null
    },
    '/dashboard': async () => {
        const { kitsEmDeficit } = await projecaoDeCrise()
        return kitsEmDeficit > 0
            ? { texto: plural(kitsEmDeficit, 'tipo de kit em falta', 'tipos de kit em falta'), cor: 'warning' }
            : null
    },
    '/voluntariado/minhas-atividades': async (ator) => {
        const total = await contarMeusProximosTurnos(ator.userId)
        return total > 0 ? { texto: plural(total, 'próximo turno', 'próximos turnos'), cor: 'info' } : null
    }
}

/**
 * Pendências dos destinos informados, por `href`.
 *
 * Quem chama passa só os cards que o papel já pode abrir, então nenhuma
 * contagem é lida para quem não a veria. Uma leitura que falha some do card em
 * vez de derrubar o Início, que é o caminho para todas as outras telas.
 */
export async function pendenciasPorDestino(
    ator: SessaoAtor,
    hrefs: readonly string[]
): Promise<Map<string, Pendencia>> {
    const lidas = await Promise.all(
        hrefs.map(async (href) => {
            try {
                return [href, (await PENDENCIAS[href]?.(ator)) ?? null] as const
            } catch (erro) {
                console.error('[inicio] falha ao ler a pendência', { href, erro })
                return [href, null] as const
            }
        })
    )
    return new Map(lidas.filter((l): l is readonly [string, Pendencia] => l[1] !== null))
}
