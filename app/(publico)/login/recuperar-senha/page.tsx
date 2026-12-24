import type { Metadata } from 'next'
import { emailDisponivel } from '@/src/modules/notificacoes/infrastructure/notificacao-email'
import { MolduraAcesso } from '../moldura-acesso'
import { RecuperarSenhaForm } from './recuperar-senha-form'

export const metadata: Metadata = {
    title: 'Recuperar senha — SOS Jaraguá'
}

/**
 * Sem envio de e-mail configurado, a tela diz a quem pedir em vez de prometer
 * uma mensagem que não chegaria. As variáveis só mudam com novo deploy, então a
 * página pode ser estática.
 */
export default function RecuperarSenhaPage() {
    return (
        <MolduraAcesso>
            <RecuperarSenhaForm emailDisponivel={emailDisponivel()} />
        </MolduraAcesso>
    )
}
