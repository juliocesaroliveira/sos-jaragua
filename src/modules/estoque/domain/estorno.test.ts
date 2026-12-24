import { describe, expect, it } from 'vitest'
import { ROLES } from '@/src/shared/auth/roles'
import { TIPOS_MOVIMENTO, podeEstornar, validarMotivoEstorno } from './estorno'

describe('podeEstornar', () => {
    it('cada papel estorna só o que pode registrar', () => {
        const permitidos = Object.fromEntries(ROLES.map((r) => [r, TIPOS_MOVIMENTO.filter((t) => podeEstornar(t, r))]))
        expect(permitidos).toEqual({
            usuario: [],
            voluntario: [],
            membro_defesa_civil: ['entrada', 'saida'],
            coordenador: ['entrada', 'saida', 'descarte'],
            administrador: ['entrada', 'saida', 'descarte']
        })
    })
})

describe('validarMotivoEstorno', () => {
    it('tira os espaços e aceita de 5 a 300 caracteres', () => {
        expect(validarMotivoEstorno('  digitei errado ')).toEqual({ ok: true, valor: 'digitei errado' })
        expect(validarMotivoEstorno('x'.repeat(300)).ok).toBe(true)
    })
    it.each(['', '   ab   ', 'x'.repeat(301)])('recusa %j', (motivo) => {
        expect(validarMotivoEstorno(motivo).ok).toBe(false)
    })
})
