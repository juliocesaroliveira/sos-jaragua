import { enviarEmails, type EmailParaEnviar } from '@/src/modules/notificacoes/infrastructure/notificacao-email'
import { ROTA_REDEFINIR_SENHA } from '@/src/shared/auth/rotas'
import type { EmailConta } from '../../application/ports/email-conta'

/**
 * A base do link é sempre `BETTER_AUTH_URL`, nunca o host da requisição: um host
 * forjado poria um endereço de terceiros num e-mail legítimo, com o token junto.
 */
function linkRedefinicao(token: string): string {
    const url = new URL(ROTA_REDEFINIR_SENHA, process.env.BETTER_AUTH_URL)
    url.searchParams.set('token', token)
    return url.toString()
}

async function enviar(email: EmailParaEnviar): Promise<void> {
    const resultado = (await enviarEmails([email])).get(email.destinatario.email)
    // Sem o endereço no log: quem pediu a troca é dado pessoal.
    if (!resultado?.enviado) console.error('[identidade] e-mail de acesso à conta não enviado', resultado)
}

export const emailConta: EmailConta = {
    enviarLinkRedefinicao: (para, token) =>
        enviar({
            destinatario: para,
            assunto: 'Crie uma nova senha — SOS Jaraguá',
            titulo: 'Crie uma nova senha',
            mensagem:
                'Recebemos um pedido para trocar a senha da sua conta. O link abaixo vale por 1 hora e só pode ser usado uma vez. Se não foi você, ignore este e-mail: sua senha continua a mesma.',
            acao: { rotulo: 'Criar nova senha', url: linkRedefinicao(token) }
        }),

    avisarContaSemSenha: (para) =>
        enviar({
            destinatario: para,
            assunto: 'Seu acesso ao SOS Jaraguá não usa senha',
            titulo: 'Sua conta não usa senha',
            mensagem:
                'Recebemos um pedido para trocar a senha da sua conta, mas você entra pelo Google ou pelo Facebook. Na tela de login, use o mesmo botão de antes. Se não foi você que pediu, ignore este e-mail.'
        })
}
