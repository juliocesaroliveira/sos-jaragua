/** Código devolvido pelo servidor quando a conta está com o acesso desativado. */
export const CODIGO_CONTA_DESATIVADA = 'CONTA_DESATIVADA'

export const MENSAGEM_CONTA_DESATIVADA =
    'Seu acesso está desativado. Fale com um administrador da Defesa Civil para reativá-lo.'

export const MENSAGEM_MUITAS_TENTATIVAS = 'Muitas tentativas seguidas. Aguarde um minuto e tente de novo.'

export const MENSAGEM_SEM_RESPOSTA = 'Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.'

type ErroAuth = { status?: number; code?: string }

/**
 * Recusa do login com e-mail e senha.
 *
 * `401` é sempre a mesma frase, exista a conta ou não: dizer qual dos dois está
 * errado entregaria quais e-mails têm conta. A de conta desativada não vaza
 * nada, porque o servidor só a devolve **depois** de conferir a senha.
 */
export function mensagemErroLogin({ status, code }: ErroAuth): string {
    if (code === CODIGO_CONTA_DESATIVADA) return MENSAGEM_CONTA_DESATIVADA
    if (status === 429) return MENSAGEM_MUITAS_TENTATIVAS
    if (!status || status >= 500) return MENSAGEM_SEM_RESPOSTA
    return 'E-mail ou senha incorretos.'
}
