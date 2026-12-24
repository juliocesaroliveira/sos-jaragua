/**
 * Camada de dados no cliente (007-datatable-server-pagination).
 *
 * `hidratacao.ts` não é reexportado aqui: é `server-only` e reexportá-lo
 * quebraria qualquer componente de cliente que importasse deste barril.
 */
export { QueryProvider } from './query-provider'
export { useListagemPaginada } from './use-listagem-paginada'
export { useListagemLocal } from './use-listagem-local'
export {
    chaveUsuarios,
    chaveVoluntarios,
    chaveEstoque,
    chaveMovimentacoes,
    chaveHabilidades,
    chaveNotificacoes,
    chaveHistoricoNotificacoes,
    chaveLookup,
    chaveRelatorio,
    RAIZ_LOOKUP,
    RAIZ_RELATORIOS,
    RAIZ_USUARIOS,
    RAIZ_VOLUNTARIOS,
    RAIZ_ESTOQUE,
    RAIZ_MOVIMENTACOES,
    RAIZ_HABILIDADES
} from './chaves'
