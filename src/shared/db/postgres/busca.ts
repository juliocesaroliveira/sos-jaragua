import { sql, type AnyColumn, type SQL } from 'drizzle-orm'
import { escaparLike } from '@/src/shared/busca/escapar-like'

/** Contém o termo, sem acento e sem caixa — mesma semântica do Lookup (021). */
export function contemTexto(coluna: AnyColumn, termo: string): SQL {
    return sql`f_unaccent(${coluna}) ilike '%' || f_unaccent(${escaparLike(termo)}) || '%' escape '\\'`
}
