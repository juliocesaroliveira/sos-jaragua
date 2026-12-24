'use client'

import { useState, type ReactNode } from 'react'
import { Button, type VarianteBotao } from '../button/button'
import { avisar } from '../toast/toast'
import { buscarArquivo } from './buscar-arquivo'

/** Folga para o navegador começar a salvar antes de a memória ser liberada. */
const LIBERAR_APOS_MS = 60_000

export interface BotaoDownloadProps {
    href: string
    variant?: VarianteBotao
    disabled?: boolean
    icone: ReactNode
    children: ReactNode
}

/**
 * Botão que gera um arquivo no servidor e o salva, com indicação de andamento
 * e aviso ao terminar ou falhar.
 *
 * O aviso é um toast, e não texto ao lado do botão, porque sobrevive à troca de
 * tela: quem pede um relatório grande e segue navegando continua informado.
 */
export function BotaoDownload({ href, variant, disabled, icone, children }: BotaoDownloadProps) {
    const [gerando, setGerando] = useState(false)

    async function gerar() {
        setGerando(true)
        const resultado = await buscarArquivo(href)
        setGerando(false)

        if (!resultado.ok) {
            avisar.erro('Arquivo não gerado', resultado.mensagem)
            return
        }
        salvar(resultado.conteudo, resultado.nome)
        avisar.sucesso('Arquivo gerado', resultado.nome)
    }

    return (
        <>
            <Button variant={variant} disabled={disabled} loading={gerando} iconeInicio={icone} onClick={gerar}>
                {children}
            </Button>
            <span role="status" className="sr-only">
                {gerando ? 'Gerando o arquivo…' : ''}
            </span>
        </>
    )
}

function salvar(conteudo: Blob, nome: string) {
    const url = URL.createObjectURL(conteudo)
    const link = document.createElement('a')
    link.href = url
    link.download = nome
    document.body.append(link)
    link.click()
    link.remove()
    setTimeout(() => URL.revokeObjectURL(url), LIBERAR_APOS_MS)
}
