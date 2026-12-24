'use client'

import type { ChangeEvent } from 'react'
import { Input, type InputProps } from '../input/input'
import { posicaoDoCursor } from './posicao-cursor'

/**
 * `Input` que formata enquanto a pessoa digita (DESIGN_SYSTEM.md §4.2) — CPF,
 * telefone e CEP. Para uso com `register` do react-hook-form: o valor formatado é
 * escrito no próprio elemento **antes** de repassar o evento, então o formulário
 * guarda o mesmo texto que está na tela.
 */
export interface InputMascaradoProps extends InputProps {
    mascara: (valor: string) => string
}

export function InputMascarado({ mascara, onChange, ...props }: InputMascaradoProps) {
    function aoMudar(evento: ChangeEvent<HTMLInputElement>) {
        const campo = evento.target
        const digitado = campo.value
        const mascarado = mascara(digitado)
        if (mascarado !== digitado) {
            const cursor = posicaoDoCursor(digitado, campo.selectionStart ?? digitado.length, mascarado)
            campo.value = mascarado
            campo.setSelectionRange(cursor, cursor)
        }
        onChange?.(evento)
    }

    return <Input {...props} onChange={aoMudar} />
}
