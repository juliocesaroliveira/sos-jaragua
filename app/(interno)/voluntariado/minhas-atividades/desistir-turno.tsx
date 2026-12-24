'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { UserMinus } from 'lucide-react'
import { Button } from '@/src/shared/ui/button/button'
import { ConfirmacaoDialog } from '@/src/shared/ui/confirmacao-dialog/confirmacao-dialog'
import { avisar } from '@/src/shared/ui/toast/toast'
import { desistirDeTurno } from '@/src/modules/voluntariado/presentation/actions/inscricao-turno'

/** Desistência do próprio turno, com a mesma regra de prazo de "Atividades abertas". */
export function DesistirTurno({
    atividadeId,
    alocacaoId,
    titulo,
    horario
}: {
    atividadeId: string
    alocacaoId: string
    titulo: string
    horario: string
}) {
    const router = useRouter()
    const [aberto, setAberto] = useState(false)
    const [emAndamento, iniciarTransicao] = useTransition()

    function confirmar() {
        iniciarTransicao(async () => {
            try {
                const resultado = await desistirDeTurno({ atividadeId, alocacaoId })
                setAberto(false)
                router.refresh()
                if (!resultado.ok) {
                    avisar.erro('Desistência não realizada', resultado.erro.mensagem)
                    return
                }
                avisar.info('Desistência registrada', 'A vaga foi liberada para outra pessoa.')
            } catch {
                // Falha de rede: o diálogo continua aberto para tentar de novo.
                avisar.erro('Desistência não realizada', 'Verifique sua conexão e tente novamente.')
            }
        })
    }

    return (
        <>
            <div>
                <Button
                    variant="secondary"
                    iconeInicio={<UserMinus aria-hidden className="size-4" />}
                    aria-label={`Desistir do turno de ${titulo}, ${horario}`}
                    onClick={() => setAberto(true)}
                >
                    Desistir
                </Button>
            </div>
            <ConfirmacaoDialog
                open={aberto}
                onOpenChange={setAberto}
                titulo="Desistir do turno?"
                rotuloConfirmar="Confirmar desistência"
                iconeConfirmar={<UserMinus className="size-4" />}
                carregando={emAndamento}
                onConfirmar={confirmar}
            >
                <p>
                    <strong>{titulo}</strong>, {horario}. A vaga será liberada para outra pessoa.
                </p>
            </ConfirmacaoDialog>
        </>
    )
}
