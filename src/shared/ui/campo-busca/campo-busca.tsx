'use client'

import { useEffect, useRef, useState } from 'react'
import { TAMANHO_MAXIMO_TERMO, termoDeBusca } from '@/src/shared/busca/termo-busca'
import { Input } from '../input/input'

const ESPERA_MS = 300

/**
 * Busca de uma listagem cujo termo vive na URL. O texto é local e só é emitido
 * quando a pessoa para de digitar.
 */
export interface CampoBuscaProps {
    id: string
    label: string
    placeholder?: string
    /** Termo em vigor, como está na URL. */
    valor?: string
    onBuscar: (termo: string | undefined) => void
}

export function CampoBusca({ id, label, placeholder, valor, onBuscar }: CampoBuscaProps) {
    const [texto, setTexto] = useState(valor ?? '')
    const emitidoRef = useRef(valor)
    const esperaRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

    // Em ref porque os outros filtros mudam a URL — e a função — durante a espera.
    const buscarRef = useRef(onBuscar)
    useEffect(() => {
        buscarRef.current = onBuscar
    })

    // Termo mudou por fora (link de um aviso): o campo acompanha. A chegada do
    // próprio termo emitido não pode apagar o que foi digitado depois dele.
    useEffect(() => {
        if (valor === emitidoRef.current) return
        clearTimeout(esperaRef.current)
        emitidoRef.current = valor
        setTexto(valor ?? '')
    }, [valor])

    useEffect(() => () => clearTimeout(esperaRef.current), [])

    function digitar(novo: string) {
        setTexto(novo)
        clearTimeout(esperaRef.current)
        esperaRef.current = setTimeout(() => {
            const termo = termoDeBusca(novo)
            if (termo === emitidoRef.current) return
            emitidoRef.current = termo
            buscarRef.current(termo)
        }, ESPERA_MS)
    }

    return (
        <Input
            id={id}
            type="search"
            label={label}
            placeholder={placeholder}
            maxLength={TAMANHO_MAXIMO_TERMO}
            autoComplete="off"
            value={texto}
            onChange={(e) => digitar(e.target.value)}
        />
    )
}
