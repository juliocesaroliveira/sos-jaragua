import { randomUUID } from 'node:crypto'
import { eq, inArray } from 'drizzle-orm'
import { afterEach, describe, expect, it } from 'vitest'
import { item, kit, kitReceitaItem, saldoEstoque } from '@/db/schema/estoque'
import { db } from '@/src/shared/db/postgres'
import { kitsPossiveis } from '../../domain/receita-kit'
import { listarKitsLookup, sugerirKits } from './estoque'

const itens: string[] = []
const kits: string[] = []

afterEach(async () => {
    for (const id of kits.splice(0)) await db.delete(kit).where(eq(kit.id, id))
    if (itens.length > 0) await db.delete(item).where(inArray(item.id, itens.splice(0)))
})

async function criarItem(saldo: string | null) {
    const [novo] = await db
        .insert(item)
        .values({ nome: `Item ${randomUUID()}`, categoria: 'outros', unidadeMedida: 'kg' })
        .returning()
    itens.push(novo.id)
    if (saldo !== null) await db.insert(saldoEstoque).values({ itemId: novo.id, quantidadeAtual: saldo })
    return novo.id
}

async function criarKit(receita: [itemId: string, quantidade: string][]) {
    const nome = `Kit ${randomUUID()}`
    const [novo] = await db.insert(kit).values({ nome }).returning()
    kits.push(novo.id)
    if (receita.length > 0) {
        await db
            .insert(kitReceitaItem)
            .values(receita.map(([itemId, quantidade]) => ({ kitId: novo.id, itemId, quantidade })))
    }
    return { id: novo.id, nome }
}

describe('kits do Lookup', () => {
    it('informam quantos kits o saldo monta, como no domínio', async () => {
        const arroz = await criarItem('10')
        const feijao = await criarItem('7.5')
        const semSaldo = await criarItem(null)

        const casos = [
            { receita: [[arroz, '2'], [feijao, '2.5']], esperado: 3, componentes: 2 }, // prettier-ignore
            { receita: [[arroz, '2'], [semSaldo, '1']], esperado: 0, componentes: 2 }, // prettier-ignore
            { receita: [], esperado: 0, componentes: 0 }
        ] as { receita: [string, string][]; esperado: number; componentes: number }[]
        const saldos = new Map([
            [arroz, 10],
            [feijao, 7.5]
        ])

        for (const { receita, esperado, componentes } of casos) {
            const { id, nome } = await criarKit(receita)
            const doDominio = kitsPossiveis(
                receita.map(([itemId, q]) => ({ itemId, quantidadePorKit: Number(q) })),
                saldos
            )
            expect(doDominio).toBe(esperado)

            const linha = { id, possiveis: esperado, totalComponentes: componentes }
            expect((await sugerirKits(nome)).find((k) => k.id === id)).toMatchObject(linha)
            const { rows } = await listarKitsLookup({ page: 1, pageSize: 5, termo: nome })
            expect(rows.find((k) => k.id === id)).toMatchObject(linha)
        }
    })
})
