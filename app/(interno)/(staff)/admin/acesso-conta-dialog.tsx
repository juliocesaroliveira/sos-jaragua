'use client'

import { useState, useTransition } from 'react'
import { UserCheck, UserX } from 'lucide-react'
import { ConfirmacaoDialog } from '@/src/shared/ui/confirmacao-dialog/confirmacao-dialog'
import { avisar } from '@/src/shared/ui/toast/toast'
import { alterarAcessoConta } from '@/src/modules/identidade/presentation/actions/usuarios'
import type { LinhaUsuario } from '@/src/modules/identidade/presentation/queries/usuarios'

/** Confirma a desativação ou a reativação do acesso de uma conta. */
export function AcessoContaDialog({
    conta,
    onFechar,
    onSucesso
}: {
    conta: LinhaUsuario | null
    onFechar: () => void
    onSucesso: () => void
}) {
    const [enviando, iniciar] = useTransition()
    // O diálogo ainda está na tela enquanto fecha: sem guardar a última conta,
    // o texto trocaria no meio da animação.
    const [exibida, setExibida] = useState(conta)
    if (conta && conta !== exibida) setExibida(conta)

    const desativar = exibida?.ativo ?? true
    const nome = exibida?.nome ?? ''

    function confirmar() {
        if (!conta) return
        iniciar(async () => {
            const resultado = await alterarAcessoConta({ id: conta.id, ativo: !conta.ativo })
            if (!resultado.ok) {
                avisar.erro(
                    conta.ativo ? 'Não foi possível desativar' : 'Não foi possível reativar',
                    resultado.erro.mensagem
                )
                return
            }
            avisar.sucesso(
                conta.ativo ? 'Acesso desativado' : 'Acesso reativado',
                conta.ativo ? `${conta.nome} não pode mais entrar.` : `${conta.nome} já pode entrar.`
            )
            onFechar()
            onSucesso()
        })
    }

    return (
        <ConfirmacaoDialog
            open={conta !== null}
            onOpenChange={(aberto) => {
                if (!aberto) onFechar()
            }}
            titulo={desativar ? 'Desativar acesso?' : 'Reativar acesso?'}
            rotuloConfirmar={desativar ? 'Desativar acesso' : 'Reativar acesso'}
            iconeConfirmar={desativar ? <UserX className="size-4" /> : <UserCheck className="size-4" />}
            destrutivo={desativar}
            carregando={enviando}
            onConfirmar={confirmar}
        >
            {desativar ? (
                <div className="flex flex-col gap-3 text-sm">
                    <p>
                        <strong>{nome}</strong> não poderá mais entrar e deixará de receber avisos. Se estiver com o
                        sistema aberto, sairá em até 5 minutos.
                    </p>
                    <p>
                        O histórico fica guardado, e os turnos em que a pessoa já está escalada continuam na escala.
                        Você pode reativar o acesso quando quiser.
                    </p>
                </div>
            ) : (
                <p className="text-sm">
                    <strong>{nome}</strong> poderá entrar de novo, com o mesmo papel e a mesma forma de acesso.
                </p>
            )}
        </ConfirmacaoDialog>
    )
}
