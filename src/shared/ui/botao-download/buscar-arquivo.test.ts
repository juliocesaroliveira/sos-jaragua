import { describe, expect, it } from 'vitest'
import { buscarArquivo } from './buscar-arquivo'

const ANEXO = { 'Content-Disposition': 'attachment; filename="saldo_2026-12-24.csv"' }

function respondendo(resposta: Response, url = 'http://localhost/api/relatorios/export') {
    Object.defineProperty(resposta, 'url', { value: url })
    return (async () => resposta) as typeof fetch
}

describe('buscarArquivo', () => {
    it('devolve o conteúdo e o nome dado pelo servidor', async () => {
        const resultado = await buscarArquivo('/x', respondendo(new Response('a;b', { headers: ANEXO })))
        expect(resultado).toMatchObject({ ok: true, nome: 'saldo_2026-12-24.csv' })
        expect(resultado.ok && (await resultado.conteudo.text())).toBe('a;b')
    })

    it('mostra o motivo informado pelo servidor', async () => {
        const recusa = Response.json({ erro: 'Reduza o período.' }, { status: 422 })
        expect(await buscarArquivo('/x', respondendo(recusa))).toEqual({ ok: false, mensagem: 'Reduza o período.' })
    })

    it('usa texto genérico quando o erro não vem em JSON', async () => {
        const recusa = new Response('<html>', { status: 500 })
        const resultado = await buscarArquivo('/x', respondendo(recusa))
        expect(!resultado.ok && resultado.mensagem).toContain('não conseguiu gerar')
    })

    it.each([
        ['/login?redirecionar=%2F', 'sessão expirou'],
        ['/sem-permissao', 'não tem permissão'],
        ['/outra', 'não conseguiu gerar']
    ])('não salva como arquivo a página %s', async (caminho, trecho) => {
        const pagina = respondendo(new Response('<html>'), `http://localhost${caminho}`)
        const resultado = await buscarArquivo('/x', pagina)
        expect(!resultado.ok && resultado.mensagem).toContain(trecho)
    })

    it('avisa quando não há conexão', async () => {
        const resultado = await buscarArquivo('/x', async () => {
            throw new TypeError('Failed to fetch')
        })
        expect(!resultado.ok && resultado.mensagem).toContain('conexão')
    })

    it('recusa arquivo interrompido no meio da geração', async () => {
        const corpo = new ReadableStream({
            start(controle) {
                controle.enqueue(new TextEncoder().encode('a;b'))
                controle.error(new Error('lote falhou'))
            }
        })
        const resultado = await buscarArquivo('/x', respondendo(new Response(corpo, { headers: ANEXO })))
        expect(!resultado.ok && resultado.mensagem).toContain('não chegou completo')
    })
})
