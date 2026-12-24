'use client'

import { useState } from 'react'
import { Undo2 } from 'lucide-react'
import { Alert } from '@/src/shared/ui/alert/alert'
import { ConfirmacaoDialog } from '@/src/shared/ui/confirmacao-dialog/confirmacao-dialog'
import { Textarea } from '@/src/shared/ui/textarea/textarea'
import { avisar } from '@/src/shared/ui/toast/toast'
import {
    MOTIVO_ESTORNO_MAXIMO,
    ROTULO_TIPO_MOVIMENTO,
    validarMotivoEstorno
} from '@/src/modules/estoque/domain/estorno'
import { ABREVIACAO_UNIDADE } from '@/src/modules/estoque/domain/item'
import { arredondar, formatarQuantidade } from '@/src/modules/estoque/domain/quantidade'
import { estornarMovimento } from '@/src/modules/estoque/presentation/actions/estoque'
import type { Movimentacao } from '@/src/modules/estoque/presentation/queries/movimentacoes'

export function EstornarDialog({
    movimento,
    onFechar,
    onAtualizar
}: {
    movimento: Movimentacao
    onFechar: () => void
    /** Relê a lista: depois do estorno e também de uma recusa, que indica dado antigo na tela. */
    onAtualizar: () => void
}) {
    const [motivo, setMotivo] = useState('')
    const [erro, setErro] = useState<string | undefined>()
    const [enviando, setEnviando] = useState(false)

    const rotulo = ROTULO_TIPO_MOVIMENTO[movimento.tipo].toLowerCase()
    const sinal = movimento.tipo === 'entrada' ? -1 : 1
    const efeitos = movimento.itens.map((i) => ({ ...i, resultante: arredondar(i.saldo + sinal * i.quantidade) }))
    const faltaSaldo = movimento.tipo === 'entrada' && efeitos.some((i) => i.resultante < 0)

    async function confirmar() {
        const validacao = validarMotivoEstorno(motivo)
        if (!validacao.ok) {
            setErro(validacao.erro.message)
            return
        }

        setEnviando(true)
        try {
            const resultado = await estornarMovimento({ tipo: movimento.tipo, id: movimento.id, motivo })
            if (resultado.ok) avisar.sucesso('Lançamento estornado', 'O saldo já foi corrigido.')
            else avisar.erro('Estorno não realizado', resultado.erro.mensagem)
            onFechar()
            onAtualizar()
        } catch {
            // Falha de rede: o diálogo continua aberto, com o motivo digitado.
            avisar.erro('Estorno não confirmado', 'Verifique sua conexão e tente novamente.')
        } finally {
            setEnviando(false)
        }
    }

    return (
        <ConfirmacaoDialog
            open
            onOpenChange={(aberto) => !aberto && onFechar()}
            titulo={`Estornar ${rotulo}?`}
            rotuloConfirmar="Estornar"
            iconeConfirmar={<Undo2 className="size-4" />}
            bloqueada={faltaSaldo}
            carregando={enviando}
            onConfirmar={() => void confirmar()}
        >
            <p>O lançamento inteiro sai das contas e dos relatórios. O saldo muda assim:</p>
            <ul className="flex flex-col gap-1">
                {efeitos.map((i, indice) => (
                    <li key={`${i.itemId}-${indice}`} className="flex justify-between gap-4">
                        <span className="min-w-0 break-words">{i.nome}</span>
                        <strong className="shrink-0">
                            {formatarQuantidade(i.saldo)} → {formatarQuantidade(i.resultante)}{' '}
                            {ABREVIACAO_UNIDADE[i.unidadeMedida]}
                        </strong>
                    </li>
                ))}
            </ul>
            {faltaSaldo ? (
                <Alert tom="warning" titulo="Parte desta entrada já saiu do estoque">
                    Estorne antes a saída ou o descarte correspondente.
                </Alert>
            ) : (
                <>
                    <Textarea
                        id="motivoEstorno"
                        label="Motivo"
                        obrigatorio
                        rows={3}
                        maxLength={MOTIVO_ESTORNO_MAXIMO}
                        apoio="Fica no histórico, com seu nome."
                        erro={erro}
                        value={motivo}
                        onChange={(e) => {
                            setMotivo(e.target.value)
                            setErro(undefined)
                        }}
                    />
                    <p>O estorno não pode ser desfeito. Se precisar, registre o lançamento de novo.</p>
                </>
            )}
        </ConfirmacaoDialog>
    )
}
