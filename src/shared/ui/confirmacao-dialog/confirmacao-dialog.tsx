'use client'

import type { ReactNode } from 'react'
import { X } from 'lucide-react'
import { Button } from '../button/button'
import { Dialog } from '../dialog/dialog'

/**
 * Confirmação de ação sem volta ou que avisa outras pessoas
 * (DESIGN_SYSTEM.md §4.7).
 *
 * O corpo diz **o que vai acontecer** (quantidades, quem é avisado), e o botão
 * repete o verbo da ação. "Voltar", e não "Cancelar": em "Cancelar atividade"
 * os dois botões diriam a mesma palavra com sentidos opostos.
 */
export interface ConfirmacaoDialogProps {
    open: boolean
    onOpenChange: (aberto: boolean) => void
    titulo: string
    children: ReactNode
    rotuloConfirmar: string
    iconeConfirmar?: ReactNode
    /** Vermelho para o que retira ou apaga; `false` para aprovar e registrar. */
    destrutivo?: boolean
    /** Mostra o diálogo, mas não deixa confirmar — o corpo explica o motivo. */
    bloqueada?: boolean
    carregando?: boolean
    onConfirmar: () => void
}

export function ConfirmacaoDialog({
    open,
    onOpenChange,
    titulo,
    children,
    rotuloConfirmar,
    iconeConfirmar,
    destrutivo = true,
    bloqueada = false,
    carregando = false,
    onConfirmar
}: ConfirmacaoDialogProps) {
    return (
        <Dialog
            open={open}
            // Fechar no meio do envio esconderia uma operação que já está em curso.
            onOpenChange={(aberto) => {
                if (!carregando) onOpenChange(aberto)
            }}
            titulo={titulo}
            tamanho="sm"
            acoes={
                <>
                    <Button
                        type="button"
                        variant="secondary"
                        iconeInicio={<X className="size-4" />}
                        disabled={carregando}
                        onClick={() => onOpenChange(false)}
                    >
                        Voltar
                    </Button>
                    <Button
                        type="button"
                        variant={destrutivo ? 'danger' : 'primary'}
                        iconeInicio={iconeConfirmar}
                        disabled={bloqueada}
                        loading={carregando}
                        onClick={onConfirmar}
                    >
                        {rotuloConfirmar}
                    </Button>
                </>
            }
        >
            <div className="flex flex-col gap-3 text-base text-foreground">{children}</div>
        </Dialog>
    )
}
