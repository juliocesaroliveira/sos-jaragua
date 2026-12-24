'use client'

import { useEffect, useState } from 'react'
import { Controller } from 'react-hook-form'
import { Check, X } from 'lucide-react'
import { z } from '@/src/shared/validacao/zod-ptbr'
import { aplicarErrosDoServidor, textoObrigatorio, useFormulario } from '@/src/shared/formulario'
import { Alert } from '@/src/shared/ui/alert/alert'
import { Button } from '@/src/shared/ui/button/button'
import { Dialog } from '@/src/shared/ui/dialog/dialog'
import { Formulario } from '@/src/shared/ui/formulario/formulario'
import { Input } from '@/src/shared/ui/input/input'
import { Select } from '@/src/shared/ui/select/select'
import { avisar } from '@/src/shared/ui/toast/toast'
import { editarAtividade } from '@/src/modules/voluntariado/presentation/actions/atividades'
import type { LinhaAtividade } from '@/src/modules/voluntariado/presentation/queries/atividades'
import type { Lookup } from '@/src/modules/voluntariado/presentation/queries/lookups'

/** Corrige título, categoria e local. Os turnos não mudam por aqui. */
const esquema = z.object({
    titulo: textoObrigatorio('Informe o título da atividade.'),
    categoriaId: textoObrigatorio('Selecione a categoria.'),
    local: textoObrigatorio('Informe o local.')
})

type DadosFormulario = z.infer<typeof esquema>

export function EditarAtividadeDialog({
    atividade,
    categorias,
    onFechar
}: {
    atividade: LinhaAtividade | null
    categorias: Lookup[]
    onFechar: () => void
}) {
    const [erro, setErro] = useState<string | null>(null)
    const {
        control,
        register,
        handleSubmit,
        reset,
        setError,
        formState: { errors, isSubmitting }
    } = useFormulario(esquema, { defaultValues: { titulo: '', categoriaId: '', local: '' } })

    useEffect(() => {
        if (!atividade) return
        setErro(null)
        reset({ titulo: atividade.titulo, categoriaId: atividade.categoriaId, local: atividade.local })
    }, [atividade, reset])

    async function salvar(dados: DadosFormulario) {
        if (!atividade) return
        setErro(null)
        const resultado = await editarAtividade({ id: atividade.id, ...dados })

        if (!resultado.ok) {
            const { mensagemGeral } = aplicarErrosDoServidor({
                erro: resultado.erro,
                camposConhecidos: Object.keys(esquema.shape),
                definirErro: (campo, message) => setError(campo as keyof DadosFormulario, { message })
            })
            setErro(mensagemGeral)
            return
        }

        avisar.sucesso('Atividade atualizada')
        onFechar()
    }

    return (
        <Dialog
            open={atividade !== null}
            onOpenChange={(aberto) => !aberto && onFechar()}
            titulo="Editar atividade"
            descricao={
                atividade?.status === 'aberta'
                    ? 'Se algo mudar, quem está em turno que ainda não terminou será avisado.'
                    : 'Esta atividade não está aberta: ninguém será avisado da correção.'
            }
            tamanho="lg"
            acoes={
                <>
                    <Button variant="secondary" iconeInicio={<X className="size-4" />} onClick={onFechar}>
                        Cancelar
                    </Button>
                    <Button
                        type="submit"
                        form="editar-atividade-form"
                        iconeInicio={<Check className="size-4" />}
                        loading={isSubmitting}
                    >
                        Salvar
                    </Button>
                </>
            }
        >
            <Formulario id="editar-atividade-form" onSubmit={handleSubmit(salvar)} className="flex flex-col gap-4">
                {erro && <Alert tom="danger" titulo={erro} />}
                <Input
                    id="editarTitulo"
                    label="Título"
                    obrigatorio
                    erro={errors.titulo?.message}
                    {...register('titulo')}
                />
                <Controller
                    control={control}
                    name="categoriaId"
                    render={({ field }) => (
                        <Select
                            ref={field.ref}
                            id="editarCategoria"
                            label="Categoria"
                            obrigatorio
                            opcoes={categorias.map((c) => ({ value: c.id, label: c.nome }))}
                            value={field.value ? [field.value] : []}
                            onValueChange={(v) => field.onChange(v[0] ?? '')}
                            erro={errors.categoriaId?.message}
                        />
                    )}
                />
                <Input id="editarLocal" label="Local" obrigatorio erro={errors.local?.message} {...register('local')} />
            </Formulario>
        </Dialog>
    )
}
