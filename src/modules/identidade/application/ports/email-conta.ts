/** E-mails sobre o acesso à própria conta. Não são notificações: não vão ao sino. */
export interface EmailConta {
    /** Link de uso único para criar uma senha nova. */
    enviarLinkRedefinicao(para: { nome: string; email: string }, token: string): Promise<void>

    /** Quem entra pelo Google ou Facebook não tem senha aqui para redefinir. */
    avisarContaSemSenha(para: { nome: string; email: string }): Promise<void>
}
