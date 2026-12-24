import { describe, expect, it } from 'vitest'
import {
    CODIGO_CONTA_DESATIVADA,
    MENSAGEM_CONTA_DESATIVADA,
    MENSAGEM_MUITAS_TENTATIVAS,
    MENSAGEM_SEM_RESPOSTA,
    mensagemErroLogin
} from './mensagens-login'

describe('mensagemErroLogin', () => {
    it('não diz se o errado é o e-mail ou a senha', () => {
        expect(mensagemErroLogin({ status: 401, code: 'INVALID_EMAIL_OR_PASSWORD' })).toBe(
            'E-mail ou senha incorretos.'
        )
    })

    it('separa conta desativada, excesso de tentativas e falha do servidor ou da rede', () => {
        expect(mensagemErroLogin({ status: 403, code: CODIGO_CONTA_DESATIVADA })).toBe(MENSAGEM_CONTA_DESATIVADA)
        expect(mensagemErroLogin({ status: 429 })).toBe(MENSAGEM_MUITAS_TENTATIVAS)
        expect(mensagemErroLogin({ status: 500 })).toBe(MENSAGEM_SEM_RESPOSTA)
        expect(mensagemErroLogin({ status: 0 })).toBe(MENSAGEM_SEM_RESPOSTA)
    })
})
