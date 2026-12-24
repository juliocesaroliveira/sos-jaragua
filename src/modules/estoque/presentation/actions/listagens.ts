'use server'

import { z } from '@/src/shared/validacao/zod-ptbr'
import { erroAction, type ResultadoAction } from '@/src/shared/kernel'
import { normalizarPaginacao, type PaginaDe } from '@/src/shared/paginacao/esquema'
import { termoDeBusca } from '@/src/shared/busca/termo-busca'
import { podeAcessar } from '@/src/shared/auth/rotas'
import { obterSessao } from '@/src/shared/auth/sessao'
import { CATEGORIAS_ITEM } from '../../domain/item'
import { TIPOS_MOVIMENTO } from '../../domain/estorno'
import { listarEstoque, type ItemComSaldo } from '../queries/estoque'
import { listarMovimentacoes, type Movimentacao } from '../queries/movimentacoes'

/**
 * Leituras paginadas de Estoque consumidas pelo TanStack Query
 * (007-datatable-server-pagination, US3).
 *
 * Ficam separadas de `actions/estoque.ts` — que concentra as **escritas**
 * auditadas (entrada, saída, descarte) — porque leitura e escrita têm
 * autorização, cache e tratamento de erro diferentes; misturá-las tornaria
 * fácil um dia proteger uma pelo gate da outra.
 *
 * Como em toda leitura desta feature, o gate de role vive aqui e não na query
 * `'use cache'`, que não pode ler `cookies()` (L-02).
 */

const esquemaFiltrosEstoque = z
    .object({
        categoria: z.enum(CATEGORIAS_ITEM).optional().catch(undefined),
        situacao: z.enum(['abaixo']).optional().catch(undefined)
    })
    .catch({})

export async function listarEstoqueAction(entrada: unknown): Promise<ResultadoAction<PaginaDe<ItemComSaldo>>> {
    const ator = await obterSessao()
    if (!podeAcessar('/estoque', ator?.role)) {
        return erroAction('nao_autorizado', 'Você não tem permissão para consultar o estoque.')
    }

    const filtros = {
        ...normalizarPaginacao(entrada),
        ...esquemaFiltrosEstoque.parse(entrada ?? {}),
        busca: termoDeBusca((entrada as { busca?: unknown } | null | undefined)?.busca)
    }
    return { ok: true, valor: await listarEstoque(filtros) }
}

const esquemaFiltrosMovimentacoes = z
    .object({
        tipo: z.enum(TIPOS_MOVIMENTO).optional().catch(undefined),
        situacao: z.enum(['validos', 'estornados']).optional().catch(undefined)
    })
    .catch({})

export async function listarMovimentacoesAction(entrada: unknown): Promise<ResultadoAction<PaginaDe<Movimentacao>>> {
    const ator = await obterSessao()
    if (!podeAcessar('/estoque/movimentacoes', ator?.role)) {
        return erroAction('nao_autorizado', 'Você não tem permissão para consultar as movimentações.')
    }

    const filtros = {
        ...normalizarPaginacao(entrada),
        ...esquemaFiltrosMovimentacoes.parse(entrada ?? {}),
        busca: termoDeBusca((entrada as { busca?: unknown } | null | undefined)?.busca)
    }
    return { ok: true, valor: await listarMovimentacoes(filtros) }
}
