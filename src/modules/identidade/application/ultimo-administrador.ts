import { DomainError } from '@/src/shared/kernel'
import type { UsuarioRepository } from './ports/usuario-repository'

/** Lançado dentro da transação, para desfazê-la e não auditar o que não aconteceu. */
export class UltimoAdministradorError extends DomainError {
    constructor() {
        super(
            'ultimo_administrador',
            'Esta é a única conta de administrador ativa. Dê o papel de administrador a outra conta antes de continuar.'
        )
        this.name = 'UltimoAdministradorError'
    }
}

/**
 * Impede que `userId` deixe de ser administrador ativo quando é o último.
 *
 * Sem administrador ninguém abre `/admin`, e o acesso só voltaria com alteração
 * direta no banco. Por isso toda saída passa por aqui: trocar o papel,
 * desativar a conta e eliminar os próprios dados.
 *
 * Chamar **dentro da transação** que faz a escrita.
 */
export async function garantirOutroAdministrador(
    usuarios: Pick<UsuarioRepository, 'travarAdministradoresAtivos'>,
    userId: string
): Promise<void> {
    const ids = await usuarios.travarAdministradoresAtivos()
    if (ids.includes(userId) && ids.length === 1) throw new UltimoAdministradorError()
}

/** Para `.catch`: a recusa vira resultado; qualquer outro erro segue adiante. */
export function recusaSeUltimoAdministrador(erro: unknown): UltimoAdministradorError {
    if (erro instanceof UltimoAdministradorError) return erro
    throw erro
}
