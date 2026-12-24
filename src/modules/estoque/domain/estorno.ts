import { ValidacaoError, falha, ok, type Result } from '@/src/shared/kernel'
import type { Role } from '@/src/shared/auth/roles'

/** Estorno de lançamentos de estoque (specs/027-estorno-estoque). */

export const TIPOS_MOVIMENTO = ['entrada', 'saida', 'descarte'] as const
export type TipoMovimento = (typeof TIPOS_MOVIMENTO)[number]

export const ROTULO_TIPO_MOVIMENTO: Record<TipoMovimento, string> = {
    entrada: 'Entrada',
    saida: 'Saída',
    descarte: 'Descarte'
}

export const MOTIVO_ESTORNO_MINIMO = 5
export const MOTIVO_ESTORNO_MAXIMO = 300

/** Estorna cada tipo quem pode registrá-lo (decisões D1 e S1). */
export function podeEstornar(tipo: TipoMovimento, role: Role): boolean {
    if (role === 'coordenador' || role === 'administrador') return true
    return role === 'membro_defesa_civil' && tipo !== 'descarte'
}

export function validarMotivoEstorno(motivo: string): Result<string, ValidacaoError> {
    const texto = motivo.trim()
    const mensagem =
        texto.length < MOTIVO_ESTORNO_MINIMO
            ? `Explique o motivo em pelo menos ${MOTIVO_ESTORNO_MINIMO} caracteres.`
            : texto.length > MOTIVO_ESTORNO_MAXIMO
              ? `Use no máximo ${MOTIVO_ESTORNO_MAXIMO} caracteres.`
              : null
    return mensagem ? falha(new ValidacaoError(mensagem, { campos: { motivo: mensagem } })) : ok(texto)
}
