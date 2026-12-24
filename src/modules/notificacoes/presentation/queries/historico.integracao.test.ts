import { randomUUID } from 'node:crypto'
import { inArray } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { user } from '@/db/schema/identidade'
import { notificacao } from '@/db/schema/notificacoes'
import { db } from '@/src/shared/db/postgres'
import type { EventoNotificacao } from '../../application/ports/notificacao-service'
import { listarHistorico, tiposRecebidos } from './historico'

let ana: string
let bia: string

async function avisos(destinatarioUserId: string, quantos: number, tipo: EventoNotificacao, lida: boolean, em: string) {
    await db.insert(notificacao).values(
        Array.from({ length: quantos }, (_, i) => ({
            destinatarioUserId,
            tipo,
            titulo: `${tipo} ${i}`,
            mensagem: 'texto',
            lida,
            criadoEm: new Date(em)
        }))
    )
}

beforeEach(async () => {
    ana = randomUUID()
    bia = randomUUID()
    await db.insert(user).values(
        [ana, bia].map((id) => ({
            id,
            name: 'Pessoa histórico',
            email: `historico-${id}@exemplo.test`,
            emailVerified: true,
            role: 'coordenador' as const
        }))
    )
    // Mesmo instante de propósito: é o que um envio em lote grava.
    await avisos(ana, 30, 'estoque_critico', true, '2026-01-10T12:00:00Z')
    await avisos(ana, 5, 'cadastros_acumulados', false, '2026-01-11T12:00:00Z')
    await avisos(bia, 3, 'broadcast_urgencia', false, '2026-01-12T12:00:00Z')
})

// As notificações saem junto (`on delete cascade`).
afterEach(() => db.delete(user).where(inArray(user.id, [ana, bia])))

describe('listarHistorico', () => {
    it('percorre todas as páginas sem repetir, pular nem trazer aviso de outra pessoa', async () => {
        const paginas = await Promise.all(
            [1, 2, 3, 4].map((page) => listarHistorico(ana, 'coordenador', { page, pageSize: 10 }))
        )
        const rows = paginas.flatMap((p) => p.rows)

        expect(paginas[0]).toMatchObject({ totalCount: 35, naoLidas: 5, page: 1 })
        expect(new Set(rows.map((r) => r.id)).size).toBe(35)
        expect(rows.slice(0, 5).every((r) => r.tipo === 'cadastros_acumulados')).toBe(true)
        expect(rows.some((r) => r.tipo === 'broadcast_urgencia')).toBe(false)
    })

    it('filtra por situação e assunto; o total de não lidas ignora os filtros', async () => {
        const naoLidas = await listarHistorico(ana, 'coordenador', { page: 1, pageSize: 10, situacao: 'nao-lidas' })
        expect(naoLidas.totalCount).toBe(5)

        const estoque = await listarHistorico(ana, 'coordenador', { page: 1, pageSize: 10, tipo: 'estoque_critico' })
        expect(estoque).toMatchObject({ totalCount: 30, naoLidas: 5 })
        expect(estoque.rows[0].destino).toBe('/estoque?situacao=abaixo')
    })

    it('página além do fim volta à última', async () => {
        const pagina = await listarHistorico(ana, 'coordenador', { page: 9, pageSize: 10 })
        expect(pagina.page).toBe(4)
        expect(pagina.rows).toHaveLength(5)
    })
})

describe('tiposRecebidos', () => {
    it('lista só os assuntos da própria pessoa', async () => {
        expect(await tiposRecebidos(ana)).toEqual(['cadastros_acumulados', 'estoque_critico'])
        expect(await tiposRecebidos(randomUUID())).toEqual([])
    })
})
