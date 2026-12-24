import { randomUUID } from 'node:crypto'
import { eq, inArray } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '@/src/shared/db/postgres'
import { account, session, user } from '@/db/schema/identidade'
import type { EmailParaEnviar } from '@/src/modules/notificacoes/infrastructure/notificacao-email'
import { auth } from './auth'
import { CODIGO_CONTA_DESATIVADA } from './mensagens-login'

/**
 * Recusa de conta desativada e "Esqueci minha senha" contra o better-auth real:
 * só ele responde se o gancho de sessão barra o login e se o link troca a senha.
 */
vi.mock('@/src/modules/auditoria', () => ({
    withAudit: <T>(_o: unknown, fn: () => Promise<T>) => fn()
}))

const pendentes: Promise<unknown>[] = []
vi.mock('next/server', () => ({
    after: (fn: () => Promise<unknown>) => {
        pendentes.push(fn())
    }
}))

const enviados: EmailParaEnviar[] = []
vi.mock('@/src/modules/notificacoes/infrastructure/notificacao-email', () => ({
    enviarEmails: async (emails: EmailParaEnviar[]) => {
        enviados.push(...emails)
        return new Map(emails.map((e) => [e.destinatario.email, { enviado: true }]))
    }
}))

const SENHA = 'senha-antiga-123'
const ids: string[] = []

beforeEach(() => {
    enviados.length = 0
    pendentes.length = 0
})

afterEach(async () => {
    const apagar = ids.splice(0)
    if (apagar.length > 0) await db.delete(user).where(inArray(user.id, apagar))
})

async function criarConta() {
    const email = `teste-acesso-${randomUUID().slice(0, 8)}@exemplo.test`
    const { user: criado } = await auth.api.signUpEmail({ body: { name: 'Teste acesso', email, password: SENHA } })
    ids.push(criado.id)
    return { id: criado.id, email }
}

function chamar(caminho: string, corpo: unknown) {
    const base = process.env.BETTER_AUTH_URL!
    return auth.handler(
        new Request(`${base}/api/auth${caminho}`, {
            method: 'POST',
            headers: { 'content-type': 'application/json', origin: base },
            body: JSON.stringify(corpo)
        })
    )
}

async function pedirRedefinicao(email: string) {
    const resposta = await chamar('/request-password-reset', { email })
    await Promise.all(pendentes)
    return { status: resposta.status, corpo: await resposta.json() }
}

describe('conta desativada', () => {
    it('não entra, e o motivo só aparece com a senha certa', async () => {
        const { id, email } = await criarConta()
        expect((await chamar('/sign-in/email', { email, password: SENHA })).status).toBe(200)

        await db.update(user).set({ ativo: false }).where(eq(user.id, id))
        await db.delete(session).where(eq(session.userId, id))

        const certa = await chamar('/sign-in/email', { email, password: SENHA })
        expect(certa.status).toBe(403)
        expect((await certa.json()).code).toBe(CODIGO_CONTA_DESATIVADA)
        expect(certa.headers.getSetCookie().join()).not.toContain('session_token=')
        expect(await db.select().from(session).where(eq(session.userId, id))).toHaveLength(0)

        const errada = await chamar('/sign-in/email', { email, password: 'outra-senha-123' })
        expect(errada.status).toBe(401)
    })
})

describe('esqueci minha senha', () => {
    it('o link troca a senha, encerra as sessões e só vale uma vez', async () => {
        const { id, email } = await criarConta()
        await pedirRedefinicao(email)

        const link = new URL(enviados[0]!.acao!.url)
        expect(link.origin).toBe(new URL(process.env.BETTER_AUTH_URL!).origin)
        expect(link.pathname).toBe('/login/redefinir-senha')
        const token = link.searchParams.get('token')

        expect((await chamar('/reset-password', { token, newPassword: 'senha-nova-456' })).status).toBe(200)
        expect(await db.select().from(session).where(eq(session.userId, id))).toHaveLength(0)
        expect((await chamar('/sign-in/email', { email, password: SENHA })).status).toBe(401)
        expect((await chamar('/sign-in/email', { email, password: 'senha-nova-456' })).status).toBe(200)

        const repetido = await chamar('/reset-password', { token, newPassword: 'senha-outra-789' })
        expect(repetido.status).toBe(400)
        expect((await repetido.json()).code).toBe('INVALID_TOKEN')
    })

    it('responde igual para conta existente, inexistente, desativada e do Google', async () => {
        const comum = await criarConta()
        const desativada = await criarConta()
        const doGoogle = await criarConta()
        await db.update(user).set({ ativo: false }).where(eq(user.id, desativada.id))
        await db.update(account).set({ providerId: 'google', password: null }).where(eq(account.userId, doGoogle.id))

        const esperada = await pedirRedefinicao(comum.email)
        expect(esperada.status).toBe(200)
        for (const email of [`ninguem-${randomUUID()}@exemplo.test`, desativada.email, doGoogle.email]) {
            expect(await pedirRedefinicao(email)).toEqual(esperada)
        }

        expect(enviados.map((e) => [e.destinatario.email, Boolean(e.acao)])).toEqual([
            [comum.email, true],
            [doGoogle.email, false]
        ])
    })
})
