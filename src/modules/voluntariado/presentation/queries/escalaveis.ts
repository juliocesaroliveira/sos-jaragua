import 'server-only'
import { cacheLife, cacheTag } from 'next/cache'
import { and, eq, inArray, ne, or, sql } from 'drizzle-orm'
import { user } from '@/db/schema/identidade'
import { voluntarioPerfil } from '@/db/schema/voluntariado'
import { ROLES_STAFF, type Role } from '@/src/shared/auth/roles'
import { CACHE_LIFE, CACHE_TAGS } from '@/src/shared/cache'
import { db, ordemAlfabetica } from '@/src/shared/db/postgres'
import { REGISTROS_SISTEMA } from '@/src/shared/kernel/registros-sistema'
import type { Disponibilidade } from '../../domain/candidatura'
import { HABILIDADES_DO_PERFIL } from './candidaturas'

export type PessoaEscalavel = {
    userId: string
    nome: string
    role: Role
    /** Vazias para a equipe interna sem cadastro de voluntário aprovado. */
    disponibilidade: Disponibilidade[]
    habilidades: string[]
}

/**
 * Quem a gestão pode alocar em um turno: voluntários aprovados e equipe interna,
 * com a conta ativa. Mesma regra que `AlocarVoluntarioUseCase` reconfere.
 */
export async function listarEscalaveis(): Promise<PessoaEscalavel[]> {
    'use cache'
    // Depende das duas listagens: triagem e cadastro de um lado, papel e acesso do outro.
    cacheTag(CACHE_TAGS.voluntariadoListagem, CACHE_TAGS.identidadeListagem)
    cacheLife(CACHE_LIFE.medio)

    return buscarEscalaveis()
}

/** Leitura sem cache, separada para o teste de integração. */
export async function buscarEscalaveis(): Promise<PessoaEscalavel[]> {
    // Leitura de `user` (nome/papel) é a exceção documentada do Princípio I.
    const nome = sql<string>`coalesce(${voluntarioPerfil.nomeCompleto}, ${user.name})`

    const linhas = await db
        .select({
            userId: user.id,
            nome,
            role: user.role,
            disponibilidade: voluntarioPerfil.disponibilidade,
            habilidades: HABILIDADES_DO_PERFIL
        })
        .from(user)
        // Só o cadastro aprovado conta: um pendente não empresta nome nem habilidades.
        .leftJoin(voluntarioPerfil, and(eq(voluntarioPerfil.userId, user.id), eq(voluntarioPerfil.status, 'aprovado')))
        .where(
            and(
                eq(user.ativo, true),
                ne(user.id, REGISTROS_SISTEMA.usuario),
                or(inArray(user.role, [...ROLES_STAFF]), eq(voluntarioPerfil.status, 'aprovado'))
            )
        )
        .orderBy(ordemAlfabetica(nome))

    return linhas.map((l) => ({ ...l, disponibilidade: (l.disponibilidade ?? []) as Disponibilidade[] }))
}
