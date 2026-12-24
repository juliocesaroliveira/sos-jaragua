'use client'

import { useSyncExternalStore } from 'react'
import { GRUPOS, type IdGrupo, type ItemNavegacao, type SecaoNavegacao } from '../../auth/navegacao'

/**
 * Grupos do menu que a pessoa fechou, lembrados entre visitas.
 *
 * Loja externa, e não `useState`, porque a coluna e a gaveta mostram a mesma
 * escolha. O servidor sempre responde "nenhum fechado": o React usa esse valor
 * na hidratação e troca pelo gravado em seguida, sem divergência de HTML.
 */
const CHAVE_ARMAZENAMENTO = 'nav-grupos-fechados'

const NENHUM: readonly IdGrupo[] = []

let fechados: readonly IdGrupo[] | null = null
const ouvintes = new Set<() => void>()

/** `localStorage` é território hostil: só passam ids de grupos que existem. */
export function normalizarGruposFechados(valor: string | null | undefined): readonly IdGrupo[] {
    if (!valor) return NENHUM
    return [...new Set(valor.split(','))].filter((id): id is IdGrupo => Object.hasOwn(GRUPOS, id))
}

/** Grupo de um item só não ganha botão: fechá-lo não economiza espaço. */
export function podeFechar(secao: SecaoNavegacao): boolean {
    return secao.itens.length > 1
}

/**
 * Itens à mostra num grupo. Fechado, ele ainda exibe o destino atual — o menu
 * nunca deixa de dizer em que tela a pessoa está.
 */
export function itensAMostra(
    secao: SecaoNavegacao,
    fechado: boolean,
    ativo: ItemNavegacao | undefined
): readonly ItemNavegacao[] {
    if (!fechado || !podeFechar(secao)) return secao.itens
    return secao.itens.filter((item) => item === ativo)
}

function ler(): readonly IdGrupo[] {
    if (fechados === null) {
        try {
            fechados = normalizarGruposFechados(window.localStorage.getItem(CHAVE_ARMAZENAMENTO))
        } catch {
            fechados = NENHUM
        }
    }
    return fechados
}

function assinar(ouvinte: () => void) {
    ouvintes.add(ouvinte)
    return () => {
        ouvintes.delete(ouvinte)
    }
}

function alternarGrupo(id: IdGrupo) {
    const atuais = ler()
    fechados = atuais.includes(id) ? atuais.filter((grupo) => grupo !== id) : [...atuais, id]
    try {
        window.localStorage.setItem(CHAVE_ARMAZENAMENTO, fechados.join(','))
    } catch {
        // Armazenamento bloqueado: a escolha vale até recarregar a página.
    }
    ouvintes.forEach((avisar) => avisar())
}

export function useGruposFechados() {
    return { fechados: useSyncExternalStore(assinar, ler, () => NENHUM), alternarGrupo }
}
