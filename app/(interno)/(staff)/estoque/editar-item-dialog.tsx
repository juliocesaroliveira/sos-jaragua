'use client'

import { useEffect, useState } from 'react'
import { Controller } from 'react-hook-form'
import { Check, X } from 'lucide-react'
import { z } from '@/src/shared/validacao/zod-ptbr'
import { aplicarErrosDoServidor, textoObrigatorio, useFormulario } from '@/src/shared/formulario'
import { Button } from '@/src/shared/ui/button/button'
import { ConfirmacaoDialog } from '@/src/shared/ui/confirmacao-dialog/confirmacao-dialog'
import { Dialog } from '@/src/shared/ui/dialog/dialog'
import { Formulario } from '@/src/shared/ui/formulario/formulario'
import { Input } from '@/src/shared/ui/input/input'
import { Select } from '@/src/shared/ui/select/select'
import { avisar } from '@/src/shared/ui/toast/toast'
import {
    ABREVIACAO_UNIDADE,
    CATEGORIAS_ITEM,
    ROTULO_CATEGORIA_ITEM,
    ROTULO_UNIDADE_MEDIDA,
    UNIDADES_MEDIDA
} from '@/src/modules/estoque/domain/item'
import { formatarQuantidade } from '@/src/modules/estoque/domain/quantidade'
import { editarItem } from '@/src/modules/estoque/presentation/actions/estoque'
import type { ItemComSaldo } from '@/src/modules/estoque/presentation/queries/estoque'

/**
 * Corrige nome, categoria e unidade de um item. Trocar a unidade passa por uma
 * confirmação, porque os números já lançados não são convertidos.
 */
const esquema = z.object({
    nome: textoObrigatorio('Informe o nome do item.'),
    categoria: z.enum(CATEGORIAS_ITEM),
    unidadeMedida: z.enum(UNIDADES_MEDIDA)
})

type DadosFormulario = z.infer<typeof esquema>

export interface EditarItemDialogProps {
    item: ItemComSaldo | null
    onFechar: () => void
    onSucesso: () => void
}

export function EditarItemDialog({ item, onFechar, onSucesso }: EditarItemDialogProps) {
    const [aConfirmar, setAConfirmar] = useState<DadosFormulario | null>(null)
    const {
        control,
        register,
        handleSubmit,
        reset,
        setError,
        formState: { errors, isSubmitting }
    } = useFormulario(esquema)
    const [confirmando, setConfirmando] = useState(false)

    useEffect(() => {
        if (!item) return
        reset({ nome: item.nome, categoria: item.categoria, unidadeMedida: item.unidadeMedida })
    }, [item, reset])

    if (!item) return null

    async function gravar(dados: DadosFormulario, confirmaUnidade: boolean) {
        if (!item) return
        const resultado = await editarItem({ itemId: item.id, ...dados, confirmaUnidade })
        // Com recusa, volta ao formulário: é nele que a mensagem aparece.
        setAConfirmar(null)

        if (!resultado.ok) {
            const { mensagemGeral } = aplicarErrosDoServidor({
                erro: resultado.erro,
                camposConhecidos: Object.keys(esquema.shape),
                definirErro: (campo, message) => setError(campo as keyof DadosFormulario, { message })
            })
            avisar.erro('Não foi possível salvar', mensagemGeral ?? resultado.erro.mensagem)
            return
        }

        avisar.sucesso('Item atualizado', dados.nome.trim())
        onFechar()
        onSucesso()
    }

    async function salvar(dados: DadosFormulario) {
        if (item && dados.unidadeMedida !== item.unidadeMedida) {
            setAConfirmar(dados)
            return
        }
        await gravar(dados, false)
    }

    async function confirmar() {
        if (!aConfirmar) return
        setConfirmando(true)
        try {
            await gravar(aConfirmar, true)
        } finally {
            setConfirmando(false)
        }
    }

    const saldo = formatarQuantidade(item.saldo)

    return (
        <>
            <Dialog
                open={aConfirmar === null}
                onOpenChange={(aberto) => {
                    if (!aberto && aConfirmar === null) onFechar()
                }}
                titulo="Editar item"
                descricao="A correção vale para todos os lançamentos e kits que usam este item."
                acoes={
                    <>
                        <Button
                            type="button"
                            variant="secondary"
                            iconeInicio={<X className="size-4" />}
                            onClick={onFechar}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="submit"
                            form="editar-item-form"
                            iconeInicio={<Check className="size-4" />}
                            loading={isSubmitting}
                        >
                            Salvar
                        </Button>
                    </>
                }
            >
                <Formulario id="editar-item-form" onSubmit={handleSubmit(salvar)} className="flex flex-col gap-4">
                    <Input id="nomeItem" label="Nome" obrigatorio erro={errors.nome?.message} {...register('nome')} />
                    <Controller
                        control={control}
                        name="categoria"
                        render={({ field }) => (
                            <Select
                                ref={field.ref}
                                id="categoriaItem"
                                label="Categoria"
                                obrigatorio
                                opcoes={CATEGORIAS_ITEM.map((c) => ({ value: c, label: ROTULO_CATEGORIA_ITEM[c] }))}
                                value={field.value ? [field.value] : []}
                                onValueChange={(v) => field.onChange(v[0] ?? field.value)}
                                erro={errors.categoria?.message}
                            />
                        )}
                    />
                    <Controller
                        control={control}
                        name="unidadeMedida"
                        render={({ field }) => (
                            <Select
                                ref={field.ref}
                                id="unidadeItem"
                                label="Unidade de medida"
                                obrigatorio
                                opcoes={UNIDADES_MEDIDA.map((u) => ({ value: u, label: ROTULO_UNIDADE_MEDIDA[u] }))}
                                value={field.value ? [field.value] : []}
                                onValueChange={(v) => field.onChange(v[0] ?? field.value)}
                                erro={errors.unidadeMedida?.message}
                            />
                        )}
                    />
                </Formulario>
            </Dialog>

            <ConfirmacaoDialog
                open={aConfirmar !== null}
                onOpenChange={(aberto) => !aberto && setAConfirmar(null)}
                titulo="Trocar a unidade"
                rotuloConfirmar="Trocar unidade"
                iconeConfirmar={<Check className="size-4" />}
                destrutivo={false}
                carregando={confirmando}
                onConfirmar={() => void confirmar()}
            >
                {aConfirmar && (
                    <>
                        <p>
                            O saldo de <strong>{item.nome}</strong> passa de{' '}
                            <strong>
                                {saldo} {ABREVIACAO_UNIDADE[item.unidadeMedida]}
                            </strong>{' '}
                            para{' '}
                            <strong>
                                {saldo} {ABREVIACAO_UNIDADE[aConfirmar.unidadeMedida]}
                            </strong>
                            : o número não é convertido.
                        </p>
                        <p>
                            O mesmo vale para o estoque mínimo, as entradas e saídas já lançadas e as receitas de kit
                            com este item. Troque só se a unidade foi cadastrada errada.
                        </p>
                    </>
                )}
            </ConfirmacaoDialog>
        </>
    )
}
