'use client'

import type { ReactNode } from 'react'
import { Controller, useFormContext } from 'react-hook-form'
import { z } from '@/src/shared/validacao/zod-ptbr'
import { listaNaoVazia, selecaoObrigatoria, textoObrigatorio } from '@/src/shared/formulario'
import { CheckboxGroup } from '@/src/shared/ui/checkbox-group/checkbox-group'
import { Input } from '@/src/shared/ui/input/input'
import { InputMascarado } from '@/src/shared/ui/input-mascarado/input-mascarado'
import { RadioGroup } from '@/src/shared/ui/radio-group/radio-group'
import { Switch } from '@/src/shared/ui/switch/switch'
import { Textarea } from '@/src/shared/ui/textarea/textarea'
import { mascararCep, mascararTelefone } from '@/src/modules/identidade/domain'
import {
    DISPONIBILIDADES,
    ROTULO_DISPONIBILIDADE,
    ROTULO_TIPO_VEICULO,
    TIPOS_VEICULO,
    type DadosAtualizaveis
} from '@/src/modules/voluntariado/domain/candidatura'

/**
 * Campos que o voluntário mantém, comuns à candidatura e a "Atualizar meu
 * cadastro". Leem o formulário do `FormProvider` da tela que os usa.
 */
const MENSAGEM_TIPO_VEICULO = 'Selecione o tipo de veículo.'

export const esquemaCadastro = z.object({
    telefone: textoObrigatorio('Informe o telefone.'),
    cep: textoObrigatorio('Informe o CEP.'),
    bairro: textoObrigatorio('Informe o bairro.'),
    profissao: textoObrigatorio('Informe a profissão ou formação.'),
    restricoesSaude: z.string().optional(),
    veiculoProprio: z.boolean(),
    tipoVeiculo: selecaoObrigatoria(TIPOS_VEICULO, MENSAGEM_TIPO_VEICULO).optional(),
    disponibilidade: listaNaoVazia(z.enum(DISPONIBILIDADES), 'Selecione ao menos uma disponibilidade.'),
    habilidadeIds: z.array(z.string())
})

type CamposCadastro = z.infer<typeof esquemaCadastro>

/**
 * Obrigatoriedade condicional no **esquema**, não só na renderização
 * (016-formularios-rhf-zod, FR-014): sem ela, quem esquecia o tipo de veículo só
 * descobria depois de o servidor recusar o envio.
 */
export function exigirTipoVeiculo(
    dados: Pick<CamposCadastro, 'veiculoProprio' | 'tipoVeiculo'>,
    ctx: { addIssue: (problema: { code: 'custom'; path: string[]; message: string }) => void }
) {
    if (dados.veiculoProprio && !dados.tipoVeiculo) {
        ctx.addIssue({ code: 'custom', path: ['tipoVeiculo'], message: MENSAGEM_TIPO_VEICULO })
    }
}

/** Valores iniciais: os do cadastro existente, ou em branco no primeiro envio. */
export function valoresDoCadastro(dados: DadosAtualizaveis | null): CamposCadastro {
    return {
        telefone: mascararTelefone(dados?.telefone ?? ''),
        cep: mascararCep(dados?.cep ?? ''),
        bairro: dados?.bairro ?? '',
        profissao: dados?.profissao ?? '',
        restricoesSaude: dados?.restricoesSaude ?? '',
        veiculoProprio: dados?.veiculoProprio ?? false,
        tipoVeiculo: dados?.tipoVeiculo ?? undefined,
        disponibilidade: dados?.disponibilidade ?? [],
        habilidadeIds: dados?.habilidadeIds ?? []
    }
}

/** O que segue para a Server Action. */
export function paraDadosAtualizaveis(dados: CamposCadastro): DadosAtualizaveis {
    return {
        telefone: dados.telefone,
        cep: dados.cep,
        bairro: dados.bairro,
        profissao: dados.profissao,
        restricoesSaude: dados.restricoesSaude ?? null,
        veiculoProprio: dados.veiculoProprio,
        // Sem veículo próprio o tipo não é enviado — o domínio também descarta,
        // mas não faz sentido mandar lixo pela rede.
        tipoVeiculo: dados.veiculoProprio ? (dados.tipoVeiculo ?? null) : null,
        disponibilidade: dados.disponibilidade,
        habilidadeIds: dados.habilidadeIds
    }
}

/** Itens da grade: telefone, CEP, bairro e profissão. */
export function CamposContato({
    apoioTelefone,
    aposTelefone
}: {
    apoioTelefone?: string
    /** Conteúdo que fala **deste** telefone, como o opt-in do WhatsApp. */
    aposTelefone?: ReactNode
}) {
    const {
        register,
        formState: { errors }
    } = useFormContext<CamposCadastro>()

    return (
        <>
            <InputMascarado
                mascara={mascararTelefone}
                id="telefone"
                label="Telefone (WhatsApp)"
                obrigatorio
                inputMode="tel"
                autoComplete="tel-national"
                placeholder="(47) 99999-9999"
                apoio={apoioTelefone}
                erro={errors.telefone?.message}
                {...register('telefone')}
            />

            {aposTelefone}

            <InputMascarado
                mascara={mascararCep}
                id="cep"
                label="CEP"
                obrigatorio
                inputMode="numeric"
                autoComplete="postal-code"
                placeholder="89250-000"
                erro={errors.cep?.message}
                {...register('cep')}
            />

            <Input
                id="bairro"
                label="Bairro"
                obrigatorio
                autoComplete="address-level3"
                erro={errors.bairro?.message}
                {...register('bairro')}
            />

            <Input
                id="profissao"
                label="Profissão / formação"
                obrigatorio
                erro={errors.profissao?.message}
                {...register('profissao')}
            />
        </>
    )
}

/** Disponibilidade, habilidades, veículo e restrições de saúde. */
export function CamposAtuacao({ habilidades }: { habilidades: { id: string; nome: string }[] }) {
    const {
        register,
        control,
        watch,
        clearErrors,
        formState: { errors }
    } = useFormContext<CamposCadastro>()

    const veiculoProprio = watch('veiculoProprio')

    return (
        <>
            <Controller
                control={control}
                name="disponibilidade"
                render={({ field }) => (
                    <CheckboxGroup
                        ref={field.ref}
                        id="disponibilidade"
                        obrigatorio
                        label="Disponibilidade"
                        opcoes={DISPONIBILIDADES.map((d) => ({ value: d, label: ROTULO_DISPONIBILIDADE[d] }))}
                        value={field.value}
                        onValueChange={field.onChange}
                        erro={errors.disponibilidade?.message}
                    />
                )}
            />

            <Controller
                control={control}
                name="habilidadeIds"
                render={({ field }) => (
                    <CheckboxGroup
                        ref={field.ref}
                        id="habilidadeIds"
                        label="Habilidades específicas"
                        opcoes={habilidades.map((h) => ({ value: h.id, label: h.nome }))}
                        value={field.value}
                        onValueChange={field.onChange}
                    />
                )}
            />

            <div className="flex flex-col gap-4">
                <Controller
                    control={control}
                    name="veiculoProprio"
                    render={({ field }) => (
                        <Switch
                            ref={field.ref}
                            id="veiculoProprio"
                            label="Possui veículo próprio"
                            checked={field.value}
                            onCheckedChange={(marcado) => {
                                field.onChange(marcado)
                                /*
                                  Desligar o switch retira o campo da tela — e
                                  um erro dele que continuasse no formulário
                                  bloquearia o envio sem nada visível para
                                  corrigir. Limpar aqui é o que evita esse beco
                                  sem saída (016-formularios-rhf-zod, FR-014).
                                */
                                if (!marcado) clearErrors('tipoVeiculo')
                            }}
                        />
                    )}
                />

                {/* Campo condicional exigido pelo BRD §3.1. */}
                {veiculoProprio && (
                    <Controller
                        control={control}
                        name="tipoVeiculo"
                        render={({ field }) => (
                            <RadioGroup
                                ref={field.ref}
                                id="tipoVeiculo"
                                label="Tipo de veículo"
                                obrigatorio
                                orientacao="horizontal"
                                opcoes={TIPOS_VEICULO.map((t) => ({ value: t, label: ROTULO_TIPO_VEICULO[t] }))}
                                value={field.value}
                                onValueChange={field.onChange}
                                erro={errors.tipoVeiculo?.message}
                            />
                        )}
                    />
                )}
            </div>

            <Textarea
                id="restricoesSaude"
                label="Restrições de saúde"
                apoio="Alergias, limitações físicas. Opcional."
                erro={errors.restricoesSaude?.message}
                {...register('restricoesSaude')}
            />
        </>
    )
}
