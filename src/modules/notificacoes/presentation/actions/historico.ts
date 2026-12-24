'use server'

import { obterSessao } from '@/src/shared/auth/sessao'
import { erroAction, type ResultadoAction } from '@/src/shared/kernel'
import { normalizarPaginacao } from '@/src/shared/paginacao/esquema'
import { lerFiltrosHistorico } from '../../domain/filtros-historico'
import { listarHistorico, type PaginaHistorico } from '../queries/historico'

/** Página do histórico para o cliente: sempre as notificações de quem está logado. */
export async function listarHistoricoAction(entrada: unknown): Promise<ResultadoAction<PaginaHistorico>> {
    const ator = await obterSessao()
    if (!ator) return erroAction('nao_autenticado', 'Entre na sua conta.')

    const consulta = { ...normalizarPaginacao(entrada), ...lerFiltrosHistorico(entrada) }
    return { ok: true, valor: await listarHistorico(ator.userId, ator.role, consulta) }
}
