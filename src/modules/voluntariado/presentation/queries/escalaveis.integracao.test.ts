import { randomUUID } from 'node:crypto'
import { inArray } from 'drizzle-orm'
import { afterEach, describe, expect, it } from 'vitest'
import { user } from '@/db/schema/identidade'
import { habilidade, voluntarioHabilidade, voluntarioPerfil } from '@/db/schema/voluntariado'
import type { Role } from '@/src/shared/auth/roles'
import { db } from '@/src/shared/db/postgres'
import { REGISTROS_SISTEMA } from '@/src/shared/kernel/registros-sistema'
import { buscarEscalaveis } from './escalaveis'

const contas: string[] = []
const habilidades: string[] = []

afterEach(async () => {
    // Perfil e vínculos de habilidade saem junto (`on delete cascade`).
    if (contas.length > 0) await db.delete(user).where(inArray(user.id, contas))
    if (habilidades.length > 0) await db.delete(habilidade).where(inArray(habilidade.id, habilidades))
    contas.length = 0
    habilidades.length = 0
})

async function criar(role: Role, status?: 'pendente' | 'aprovado' | 'rejeitado', ativo = true) {
    const id = randomUUID()
    contas.push(id)
    await db.insert(user).values({
        id,
        name: 'Nome da conta',
        email: `escala-${id}@exemplo.test`,
        emailVerified: true,
        role,
        ativo
    })
    if (!status) return { id }

    const [perfil] = await db
        .insert(voluntarioPerfil)
        .values({
            userId: id,
            nomeCompleto: 'Nome do cadastro',
            veiculoProprio: false,
            disponibilidade: ['manha'],
            status
        })
        .returning({ id: voluntarioPerfil.id })
    return { id, perfilId: perfil.id }
}

describe('buscarEscalaveis', () => {
    it('traz voluntário aprovado e equipe interna, e ninguém mais', async () => {
        const voluntario = await criar('voluntario', 'aprovado')
        const equipe = await criar('membro_defesa_civil')
        const equipePendente = await criar('coordenador', 'pendente')
        const equipeAprovada = await criar('administrador', 'aprovado')
        const fora = [
            await criar('usuario'),
            await criar('usuario', 'pendente'),
            await criar('usuario', 'rejeitado'),
            await criar('voluntario', 'aprovado', false),
            await criar('coordenador', undefined, false)
        ]

        const pessoas = await buscarEscalaveis()
        const por = (id: string) => pessoas.filter((p) => p.userId === id)

        expect(por(voluntario.id)).toMatchObject([{ nome: 'Nome do cadastro', disponibilidade: ['manha'] }])
        expect(por(equipe.id)).toEqual([
            {
                userId: equipe.id,
                nome: 'Nome da conta',
                role: 'membro_defesa_civil',
                disponibilidade: [],
                habilidades: []
            }
        ])
        expect(por(equipePendente.id)).toMatchObject([{ nome: 'Nome da conta', disponibilidade: [] }])
        expect(por(equipeAprovada.id)).toMatchObject([{ nome: 'Nome do cadastro', role: 'administrador' }])
        for (const { id } of fora) expect(por(id)).toEqual([])
        expect(por(REGISTROS_SISTEMA.usuario)).toEqual([])
    })

    it('traz as habilidades do cadastro aprovado', async () => {
        const { id, perfilId } = await criar('voluntario', 'aprovado')
        const [nova] = await db
            .insert(habilidade)
            .values({ nome: `Teste ${randomUUID()}` })
            .returning()
        habilidades.push(nova.id)
        await db.insert(voluntarioHabilidade).values({ voluntarioPerfilId: perfilId!, habilidadeId: nova.id })

        const pessoa = (await buscarEscalaveis()).find((p) => p.userId === id)
        expect(pessoa?.habilidades).toEqual([nova.nome])
    })
})
