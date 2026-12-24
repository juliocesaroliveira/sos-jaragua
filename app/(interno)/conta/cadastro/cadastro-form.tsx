'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { FormProvider } from 'react-hook-form'
import { Check } from 'lucide-react'
import { aplicarErrosDoServidor, useFormulario } from '@/src/shared/formulario'
import { Alert } from '@/src/shared/ui/alert/alert'
import { Button } from '@/src/shared/ui/button/button'
import { Formulario } from '@/src/shared/ui/formulario/formulario'
import { avisar } from '@/src/shared/ui/toast/toast'
import type { DadosAtualizaveis } from '@/src/modules/voluntariado/domain/candidatura'
import { atualizarMeuCadastro } from '@/src/modules/voluntariado/presentation/actions/candidatura'
import {
    CamposAtuacao,
    CamposContato,
    esquemaCadastro,
    exigirTipoVeiculo,
    paraDadosAtualizaveis,
    valoresDoCadastro
} from '../../voluntariado/campos-cadastro'

const esquema = esquemaCadastro.superRefine(exigirTipoVeiculo)
const CAMPOS = Object.keys(esquemaCadastro.shape)

export function CadastroForm({
    dados,
    habilidades
}: {
    dados: DadosAtualizaveis
    habilidades: { id: string; nome: string }[]
}) {
    const router = useRouter()
    const [erroGeral, setErroGeral] = useState<string | null>(null)
    const form = useFormulario(esquema, { defaultValues: valoresDoCadastro(dados) })

    const salvar = form.handleSubmit(async (valores) => {
        setErroGeral(null)
        const resultado = await atualizarMeuCadastro(paraDadosAtualizaveis(valores))

        if (!resultado.ok) {
            const { mensagemGeral } = aplicarErrosDoServidor({
                erro: resultado.erro,
                camposConhecidos: CAMPOS,
                definirErro: (campo, message) => form.setError(campo as keyof typeof valores, { message })
            })
            setErroGeral(mensagemGeral)
            avisar.erro('Não foi possível salvar', resultado.erro.mensagem)
            return
        }

        if (resultado.valor.alterado) avisar.sucesso('Cadastro atualizado')
        else avisar.info('Nada mudou no seu cadastro')
        router.push('/conta')
    })

    return (
        <FormProvider {...form}>
            <Formulario onSubmit={salvar} className="flex flex-col gap-6">
                {erroGeral && <Alert tom="danger" titulo={erroGeral} />}

                <div className="grid gap-4 md:grid-cols-2">
                    <CamposContato apoioTelefone="Se você ativou os avisos por WhatsApp, eles passam a ir para este número." />
                </div>
                <CamposAtuacao habilidades={habilidades} />

                <Button
                    type="submit"
                    iconeInicio={<Check className="size-4" />}
                    size="lg"
                    fullWidth
                    loading={form.formState.isSubmitting}
                >
                    Salvar cadastro
                </Button>
            </Formulario>
        </FormProvider>
    )
}
