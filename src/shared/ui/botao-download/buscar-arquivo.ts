/**
 * Busca um arquivo gerado pelo servidor e diz, em texto para a tela, por que
 * não deu certo quando não dá.
 *
 * Substitui o `<a download>`: com o link, o navegador não avisa a página de
 * nada — uma geração demorada parece clique perdido, e uma recusa do servidor
 * (sessão expirada, relatório grande demais) vira um arquivo de erro salvo na
 * pasta de downloads.
 */
export type ResultadoArquivo = { ok: true; conteudo: Blob; nome: string } | { ok: false; mensagem: string }

const SEM_CONEXAO = 'Não foi possível falar com o servidor. Confira a conexão e tente de novo.'
const INCOMPLETO = 'O arquivo não chegou completo. Tente gerar de novo.'
const FALHA = 'O servidor não conseguiu gerar o arquivo. Tente de novo em instantes.'
const SESSAO_EXPIRADA = 'Sua sessão expirou. Entre novamente para gerar o arquivo.'
const SEM_PERMISSAO = 'Você não tem permissão para gerar este arquivo.'

export async function buscarArquivo(href: string, buscar: typeof fetch = fetch): Promise<ResultadoArquivo> {
    let resposta: Response
    try {
        resposta = await buscar(href, { cache: 'no-store' })
    } catch {
        return { ok: false, mensagem: SEM_CONEXAO }
    }

    if (!resposta.ok) return { ok: false, mensagem: await mensagemDoServidor(resposta) }

    // O `proxy.ts` responde a sessão expirada com redirecionamento, e o `fetch`
    // o segue: chega um 200 com o HTML do login. Só é arquivo o que vier
    // marcado como anexo.
    const nome = nomeDoAnexo(resposta.headers.get('Content-Disposition'))
    if (!nome) {
        if (resposta.url.includes('/login')) return { ok: false, mensagem: SESSAO_EXPIRADA }
        if (resposta.url.includes('/sem-permissao')) return { ok: false, mensagem: SEM_PERMISSAO }
        return { ok: false, mensagem: FALHA }
    }

    try {
        // A geração é em stream: uma falha no meio só aparece aqui.
        return { ok: true, conteudo: await resposta.blob(), nome }
    } catch {
        return { ok: false, mensagem: INCOMPLETO }
    }
}

/** As rotas de exportação respondem `{ erro }` com texto já pronto para a tela. */
async function mensagemDoServidor(resposta: Response): Promise<string> {
    try {
        const corpo: unknown = await resposta.json()
        if (corpo && typeof corpo === 'object' && 'erro' in corpo && typeof corpo.erro === 'string') return corpo.erro
    } catch {
        // Corpo que não é JSON (página de erro da hospedagem): vale o genérico.
    }
    return FALHA
}

function nomeDoAnexo(cabecalho: string | null): string | null {
    return cabecalho?.match(/^attachment;.*filename="([^"]+)"/i)?.[1] ?? null
}
