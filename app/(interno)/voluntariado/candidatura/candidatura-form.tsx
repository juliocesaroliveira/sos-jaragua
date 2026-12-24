'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Controller, FormProvider } from 'react-hook-form'
import { UserPlus } from 'lucide-react'
import { z } from '@/src/shared/validacao/zod-ptbr'
import { aplicarErrosDoServidor, textoObrigatorio, useFormulario } from '@/src/shared/formulario'
import { Alert } from '@/src/shared/ui/alert/alert'
import { Button } from '@/src/shared/ui/button/button'
import { DatePicker } from '@/src/shared/ui/date-picker/date-picker'
import { Formulario } from '@/src/shared/ui/formulario/formulario'
import { Input } from '@/src/shared/ui/input/input'
import { InputMascarado } from '@/src/shared/ui/input-mascarado/input-mascarado'
import { Switch } from '@/src/shared/ui/switch/switch'
import { avisar } from '@/src/shared/ui/toast/toast'
import { mascararCpf } from '@/src/modules/identidade/domain'
import type { DadosAtualizaveis } from '@/src/modules/voluntariado/domain/candidatura'
import { submeterCandidatura } from '@/src/modules/voluntariado/presentation/actions/candidatura'
import {
    CamposAtuacao,
    CamposContato,
    esquemaCadastro,
    exigirTipoVeiculo,
    paraDadosAtualizaveis,
    valoresDoCadastro
} from '../campos-cadastro'

/**
 * Formulário público de candidatura (BRD §3.1, VOL-02).
 *
 * A validação aqui é de **forma** (campo obrigatório, formato) e serve para dar
 * retorno imediato ao candidato. As regras de negócio — maioridade, dígito
 * verificador do CPF, obrigatoriedade condicional do tipo de veículo — são
 * reavaliadas no `domain` do servidor, que é a autoridade; os erros que ele
 * devolver por campo são reinjetados no formulário.
 */
const esquemaBase = esquemaCadastro.extend({
    nomeCompleto: textoObrigatorio('Informe o nome completo.'),
    /**
     * Continua obrigatório na validação de forma: quando a conta já tem a data,
     * o campo entra pré-preenchido com ela e a regra passa de graça; quando não
     * tem, o candidato precisa informá-la (011-auto-cadastro-provedor, FR-014).
     */
    dataNascimento: textoObrigatorio('Informe a data de nascimento.'),
    cpf: textoObrigatorio('Informe o CPF.'),
    /** Opt-in do WhatsApp (024, FR-012): desmarcado por padrão e opcional. */
    aceitaWhatsapp: z.boolean()
})

const esquema = esquemaBase.superRefine(exigirTipoVeiculo)

/** Campos que este formulário conhece — usado ao distribuir a recusa do servidor (FR-012). */
const CAMPOS = Object.keys(esquemaBase.shape)

type DadosFormulario = z.infer<typeof esquema>

export type CandidaturaFormProps = {
    habilidades: { id: string; nome: string }[]
    /** Status da candidatura existente, quando houver (permite reenvio). */
    statusAtual?: 'pendente' | 'aprovado' | 'rejeitado'
    motivoRejeicao?: string | null
    /** E-mail da conta — exibição e conferência apenas, nunca enviado (FR-019). */
    email: string
    /** Nome já confirmado na candidatura anterior, ou o nome da conta. */
    nomeInicial: string
    /** Dados da candidatura anterior: o reenvio corrige, não recomeça. */
    cadastroAnterior: (DadosAtualizaveis & { cpf: string }) | null
    /** `YYYY-MM-DD` quando a conta já tem o dado; `null` no primeiro envio. */
    dataNascimentoDaConta: string | null
}

const CLASSE_LINK = 'font-medium text-primary-700 underline dark:text-primary-300'

/** Exibe `YYYY-MM-DD` como `dd/mm/aaaa`, sem passar por fuso horário. */
function formatarDataBR(iso: string): string {
    const [ano, mes, dia] = iso.split('-')
    return dia && mes && ano ? `${dia}/${mes}/${ano}` : iso
}

export function CandidaturaForm({
    habilidades,
    statusAtual,
    motivoRejeicao,
    email,
    nomeInicial,
    cadastroAnterior,
    dataNascimentoDaConta
}: CandidaturaFormProps) {
    const [erroGeral, setErroGeral] = useState<string | null>(null)
    const [enviada, setEnviada] = useState(false)

    // A conta é a autoridade sobre a data (FR-017): quando ela já tem o valor,
    // o campo entra travado. O servidor reconfere de qualquer forma — isto aqui
    // é conveniência, não segurança.
    const dataVemDaConta = dataNascimentoDaConta !== null

    const form = useFormulario(esquema, {
        defaultValues: {
            ...valoresDoCadastro(cadastroAnterior),
            nomeCompleto: nomeInicial,
            dataNascimento: dataNascimentoDaConta ?? '',
            cpf: mascararCpf(cadastroAnterior?.cpf ?? ''),
            aceitaWhatsapp: false
        }
    })
    const {
        register,
        handleSubmit,
        control,
        setError,
        formState: { errors, isSubmitting }
    } = form

    async function enviar(dados: DadosFormulario) {
        setErroGeral(null)

        const resultado = await submeterCandidatura({
            ...paraDadosAtualizaveis(dados),
            nomeCompleto: dados.nomeCompleto,
            dataNascimento: dados.dataNascimento,
            cpf: dados.cpf,
            aceitaWhatsapp: dados.aceitaWhatsapp
        })

        if (!resultado.ok) {
            const { mensagemGeral } = aplicarErrosDoServidor({
                erro: resultado.erro,
                camposConhecidos: CAMPOS,
                definirErro: (campo, mensagem) => setError(campo as keyof DadosFormulario, { message: mensagem })
            })
            setErroGeral(mensagemGeral)
            avisar.erro('Não foi possível enviar', resultado.erro.mensagem)
            return
        }

        setEnviada(true)
        avisar.sucesso('Candidatura enviada', 'A Defesa Civil fará a triagem e avisará você.')
    }

    if (enviada || statusAtual === 'pendente') {
        return (
            <Alert tom="info" titulo="Candidatura em análise">
                Recebemos seus dados. A Defesa Civil fará a triagem e você será avisado pelo e-mail cadastrado e pelo
                sino de notificações.
                {/* Logo após o envio também: quem percebe um erro corrige sem esperar a triagem. */}
                <p className="mt-3">
                    <Link href="/conta/cadastro" className={CLASSE_LINK}>
                        Corrigir meus dados
                    </Link>
                </p>
            </Alert>
        )
    }

    if (statusAtual === 'aprovado') {
        return (
            <Alert tom="success" titulo="Você já é voluntário">
                <p className="mb-3">Sua candidatura foi aprovada.</p>
                <div className="flex flex-wrap gap-x-6 gap-y-2">
                    <Link href="/voluntariado/minhas-atividades" className={CLASSE_LINK}>
                        Ver minhas atividades
                    </Link>
                    <Link href="/conta/cadastro" className={CLASSE_LINK}>
                        Atualizar meu cadastro
                    </Link>
                </div>
            </Alert>
        )
    }

    return (
        <FormProvider {...form}>
            <Formulario onSubmit={handleSubmit(enviar)} className="flex flex-col gap-6">
                {statusAtual === 'rejeitado' && (
                    <Alert tom="warning" titulo="Candidatura anterior não aprovada">
                        {motivoRejeicao ?? 'Revise seus dados e envie novamente.'}
                    </Alert>
                )}

                {erroGeral && <Alert tom="danger" titulo={erroGeral} />}

                <div className="grid gap-4 md:grid-cols-2">
                    {/*
                  E-mail sempre somente leitura (FR-012): não é campo da
                  candidatura, é a identificação de sob qual conta ela está
                  sendo enviada. Fora do `register` de propósito — o formulário
                  não o envia, e a Server Action não o aceita (FR-019).
                */}
                    <Input
                        id="emailDaConta"
                        label="E-mail"
                        apoio="Vem da sua conta. É por ele que avisamos o resultado da triagem."
                        value={email}
                        vemDaConta
                        readOnly
                        autoComplete="email"
                    />

                    {/*
                  Nome pré-preenchido mas editável (FR-013): Google e Facebook
                  costumam trazer apelido ou nome parcial, e a triagem confere o
                  nome contra o CPF. Travar aqui empurraria a correção para a
                  fila da Defesa Civil.
                */}
                    <Input
                        id="nomeCompleto"
                        label="Nome completo"
                        obrigatorio
                        apoio="Como está no seu documento. Corrija se necessário."
                        autoComplete="name"
                        erro={errors.nomeCompleto?.message}
                        {...register('nomeCompleto')}
                    />

                    {dataVemDaConta ? (
                        /*
                      Texto formatado em vez do DatePicker (FR-014): o primitivo
                      Ark só expõe `disabled`, e um calendário que não abre é
                      pior que um valor legível. Como `Input` somente leitura, o
                      leitor de tela anuncia o campo com a data.
                    */
                        <Input
                            id="dataNascimento"
                            label="Data de nascimento"
                            apoio="Vem da sua conta."
                            value={formatarDataBR(dataNascimentoDaConta)}
                            vemDaConta
                            readOnly
                        />
                    ) : (
                        <Controller
                            control={control}
                            name="dataNascimento"
                            render={({ field }) => (
                                <DatePicker
                                    ref={field.ref}
                                    id="dataNascimento"
                                    label="Data de nascimento"
                                    obrigatorio
                                    apoio="É necessário ter 18 anos ou mais."
                                    value={field.value}
                                    onValueChange={(v) => field.onChange(v ?? '')}
                                    erro={errors.dataNascimento?.message}
                                />
                            )}
                        />
                    )}

                    <InputMascarado
                        mascara={mascararCpf}
                        id="cpf"
                        label="CPF"
                        obrigatorio
                        inputMode="numeric"
                        placeholder="000.000.000-00"
                        erro={errors.cpf?.message}
                        {...register('cpf')}
                    />

                    {/*
                  Opt-in explícito (024, FR-012): ter o telefone cadastrado não
                  equivale a consentir. Fica colado ao campo de telefone porque é
                  sobre este número.
                */}
                    <CamposContato
                        aposTelefone={
                            <div className="md:col-span-2">
                                <Controller
                                    control={control}
                                    name="aceitaWhatsapp"
                                    render={({ field }) => (
                                        <Switch
                                            ref={field.ref}
                                            id="aceitaWhatsapp"
                                            label="Quero receber avisos do SOS Jaraguá pelo WhatsApp neste número"
                                            apoio="Aprovação do cadastro, atividades, mudanças, lembretes de turno e convocações urgentes. Você pode desativar quando quiser em Minha conta → Notificações ou respondendo SAIR."
                                            checked={field.value}
                                            onCheckedChange={field.onChange}
                                        />
                                    )}
                                />
                            </div>
                        }
                    />
                </div>

                <CamposAtuacao habilidades={habilidades} />

                <Button
                    type="submit"
                    iconeInicio={<UserPlus className="size-4" />}
                    size="lg"
                    fullWidth
                    loading={isSubmitting}
                >
                    Enviar candidatura
                </Button>
            </Formulario>
        </FormProvider>
    )
}
