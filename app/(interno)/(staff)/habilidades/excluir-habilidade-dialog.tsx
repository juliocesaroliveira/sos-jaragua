'use client'

import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { Alert } from '@/src/shared/ui/alert/alert'
import { ConfirmacaoDialog } from '@/src/shared/ui/confirmacao-dialog/confirmacao-dialog'
import { avisar } from '@/src/shared/ui/toast/toast'
import { excluirHabilidade } from '@/src/modules/voluntariado/presentation/actions/habilidades'
import type { LinhaHabilidade } from '@/src/modules/voluntariado/presentation/queries/habilidades'

/**
 * Confirmação de exclusão de habilidade (017-gestao-habilidades, US4).
 *
 * Quando a habilidade tem vínculos, o diálogo abre **impeditivo**: explica o
 * motivo e desabilita a confirmação. Isso é antecipação da recusa do servidor
 * (X-01.2), não substituição dela — a garantia real é a FK `RESTRICT`.
 */
export interface ExcluirHabilidadeDialogProps {
    open: boolean
    onOpenChange: (aberto: boolean) => void
    onSucesso?: () => void
    habilidade?: LinhaHabilidade
}

export function ExcluirHabilidadeDialog({ open, onOpenChange, onSucesso, habilidade }: ExcluirHabilidadeDialogProps) {
    const [excluindo, setExcluindo] = useState(false)

    const vinculados = habilidade?.voluntariosVinculados ?? 0
    const bloqueada = vinculados > 0

    async function confirmar() {
        if (!habilidade) return

        setExcluindo(true)
        const resultado = await excluirHabilidade({ id: habilidade.id })
        setExcluindo(false)

        if (!resultado.ok) {
            avisar.erro('Não foi possível excluir', resultado.erro.mensagem)
            // Tanto o vínculo nascido na corrida quanto o registro já removido
            // significam que a listagem em tela está desatualizada — fechar e
            // recarregar é o que corrige a contagem exibida (D-02.6).
            onOpenChange(false)
            onSucesso?.()
            return
        }

        avisar.sucesso('Habilidade excluída', `"${habilidade.nome}" foi removida.`)
        onOpenChange(false)
        onSucesso?.()
    }

    return (
        <ConfirmacaoDialog
            open={open}
            onOpenChange={onOpenChange}
            titulo="Excluir habilidade"
            rotuloConfirmar="Excluir"
            iconeConfirmar={<Trash2 className="size-4" />}
            bloqueada={bloqueada}
            carregando={excluindo}
            onConfirmar={() => void confirmar()}
        >
            <p className="text-base text-foreground">
                Excluir a habilidade <strong>&ldquo;{habilidade?.nome}&rdquo;</strong>? Esta ação não pode ser desfeita.
            </p>

            {bloqueada && (
                <Alert tom="warning" titulo="Esta habilidade está em uso">
                    <p>
                        {vinculados === 1
                            ? '1 voluntário declara esta habilidade.'
                            : `${vinculados} voluntários declaram esta habilidade.`}{' '}
                        Renomeie-a ou remova os vínculos antes de excluir — nenhuma declaração de voluntário é apagada
                        por esta tela.
                    </p>
                </Alert>
            )}
        </ConfirmacaoDialog>
    )
}
