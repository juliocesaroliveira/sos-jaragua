import { describe, expect, it } from 'vitest'
import { gruposVisiveis, itensDeNavegacao } from '../../auth/navegacao'
import { itensAMostra, normalizarGruposFechados, podeFechar } from './grupos-fechados'

const secoes = gruposVisiveis(itensDeNavegacao('administrador'))
const estoque = secoes.find((s) => s.grupo.id === 'estoque')!
const inicio = secoes.find((s) => s.grupo.id === 'principal')!

describe('normalizarGruposFechados', () => {
    it('aceita só grupos que existem, sem repetir', () => {
        expect(normalizarGruposFechados('estoque,xyz,estoque,toString,operacao')).toEqual(['estoque', 'operacao'])
    })

    it('ausência e vazio deixam tudo aberto', () => {
        expect(normalizarGruposFechados(null)).toEqual([])
        expect(normalizarGruposFechados('')).toEqual([])
    })
})

describe('itensAMostra', () => {
    it('aberto mostra todos', () => {
        expect(itensAMostra(estoque, false, undefined)).toEqual(estoque.itens)
    })

    it('fechado mostra só o destino atual', () => {
        expect(itensAMostra(estoque, true, estoque.itens[1])).toEqual([estoque.itens[1]])
        expect(itensAMostra(estoque, true, inicio.itens[0])).toEqual([])
    })

    it('grupo de um item nunca some', () => {
        expect(podeFechar(inicio)).toBe(false)
        expect(itensAMostra(inicio, true, undefined)).toEqual(inicio.itens)
    })
})
