import 'server-only'
import { and, count, desc, eq, sql } from 'drizzle-orm'
import { db } from '@/src/shared/db/postgres'
import { notificacao } from '@/db/schema/notificacoes'
import type { Role } from '@/src/shared/auth/roles'
import { paginarComClamp, type PaginaDe, type ParametrosPaginacao } from '@/src/shared/paginacao/esquema'
import { EVENTOS_NOTIFICACAO, type EventoNotificacao } from '../../application/ports/notificacao-service'
import type { FiltrosHistorico } from '../../domain/filtros-historico'
import { COLUNAS_AVISO, paraAviso, type NotificacaoInApp } from './notificacoes'

/** `naoLidas` conta todas as da pessoa, sem os filtros da tela. */
export type PaginaHistorico = PaginaDe<NotificacaoInApp> & { naoLidas: number }

/**
 * Página do histórico de notificações de uma pessoa. Como no sino, `userId` vem
 * sempre da sessão e nada é cacheado (DESIGN.md §7).
 */
export async function listarHistorico(
    userId: string,
    role: Role,
    { tipo, situacao, ...paginacao }: ParametrosPaginacao & FiltrosHistorico
): Promise<PaginaHistorico> {
    const minhas = eq(notificacao.destinatarioUserId, userId)
    const where = and(
        minhas,
        tipo && eq(notificacao.tipo, tipo),
        situacao === 'nao-lidas' ? eq(notificacao.lida, false) : undefined
    )

    const [pagina, [contagem]] = await Promise.all([
        paginarComClamp(paginacao, async ({ page, pageSize }) => {
            const [linhas, [total]] = await Promise.all([
                db
                    .select(COLUNAS_AVISO)
                    .from(notificacao)
                    .where(where)
                    // Um lote grava vários avisos no mesmo instante: o id desempata.
                    .orderBy(desc(notificacao.criadoEm), desc(notificacao.id))
                    .limit(pageSize)
                    .offset((page - 1) * pageSize),
                db.select({ total: count() }).from(notificacao).where(where)
            ])
            return { rows: linhas.map((l) => paraAviso(l, role)), totalCount: total?.total ?? 0 }
        }),
        db
            .select({ naoLidas: sql<number>`count(*)::int` })
            .from(notificacao)
            .where(and(minhas, eq(notificacao.lida, false)))
    ])

    return { ...pagina, naoLidas: contagem?.naoLidas ?? 0 }
}

/** Assuntos que a pessoa já recebeu — só eles viram opção de filtro. */
export async function tiposRecebidos(userId: string): Promise<EventoNotificacao[]> {
    const linhas = await db
        .selectDistinct({ tipo: notificacao.tipo })
        .from(notificacao)
        .where(eq(notificacao.destinatarioUserId, userId))
    return EVENTOS_NOTIFICACAO.filter((e) => linhas.some((l) => l.tipo === e))
}
