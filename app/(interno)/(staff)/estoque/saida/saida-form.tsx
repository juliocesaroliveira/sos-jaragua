'use client'

import { useId, useMemo, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { Controller, useFieldArray } from 'react-hook-form'
import { Check, Plus, Trash2 } from 'lucide-react'
import { z } from '@/src/shared/validacao/zod-ptbr'
import { aplicarErrosDoServidor, quantidadePositiva, textoObrigatorio, useFormulario } from '@/src/shared/formulario'
import { RAIZ_LOOKUP } from '@/src/shared/query/chaves'
import { Alert } from '@/src/shared/ui/alert/alert'
import { Button } from '@/src/shared/ui/button/button'
import { ConfirmacaoDialog } from '@/src/shared/ui/confirmacao-dialog/confirmacao-dialog'
import { Formulario } from '@/src/shared/ui/formulario/formulario'
import { IconButton } from '@/src/shared/ui/icon-button/icon-button'
import { Input } from '@/src/shared/ui/input/input'
import { Lookup } from '@/src/shared/ui/lookup/lookup'
import { NumberInput } from '@/src/shared/ui/number-input/number-input'
import { RadioGroup } from '@/src/shared/ui/radio-group/radio-group'
import { Tooltip } from '@/src/shared/ui/tooltip/tooltip'
import { plural } from '@/src/shared/texto/plural'
import { avisar } from '@/src/shared/ui/toast/toast'
import { comUnidade, type TipoSaida } from '@/src/modules/estoque/domain/item'
import { linhasAcimaDoSaldo } from '@/src/modules/estoque/domain/saldo-saida'
import type { ItemComSaldo } from '@/src/modules/estoque/presentation/queries/estoque'
import { registrarSaida } from '@/src/modules/estoque/presentation/actions/estoque'
import { fonteItens, fonteKits, semReceita, semSaldo } from '@/src/modules/estoque/presentation/lookups/fontes'

/**
 * Registro de Saída (BR-EST-04, EST-09).
 *
 * Envia **um único** payload em lote para a Server Action: a validação de saldo
 * e a dedução acontecem numa transação só, e uma saída fatiada em várias
 * chamadas perderia a atomicidade (DESIGN.md §8, §9.3).
 */
const esquemaBase = z.object({
    tipo: z.enum(['avulso', 'kit']),
    destino: textoObrigatorio('Informe o destino.'),
    responsavelTransporte: textoObrigatorio('Informe o responsável pelo transporte.'),
    linhas: z
        .array(
            z.object({
                // A obrigatoriedade e a mensagem vêm do `superRefine` abaixo,
                // porque dependem do tipo de saída escolhido.
                refId: z.string(),
                quantidade: quantidadePositiva()
            })
        )
        .min(1, 'Adicione ao menos uma linha à saída.')
})

/**
 * A mensagem da linha acompanha o tipo de saída — "Selecione o item." quando a
 * saída é avulsa, "Selecione o kit." quando é por kit. É o mesmo campo com dois
 * significados na tela, e uma mensagem genérica obrigaria o operador a olhar o
 * rótulo para entender qual dos dois ele esqueceu.
 */
const esquemaComReferencia = esquemaBase.superRefine((dados, ctx) => {
    dados.linhas.forEach((linha, indice) => {
        if (!linha.refId) {
            ctx.addIssue({
                code: 'custom',
                path: ['linhas', indice, 'refId'],
                message: dados.tipo === 'avulso' ? 'Selecione o item.' : 'Selecione o kit.'
            })
        }
    })
})

/** Campos que este formulário conhece — usado ao distribuir a recusa do servidor (FR-012). */
const CAMPOS = Object.keys(esquemaBase.shape)

type DadosFormulario = z.infer<typeof esquemaBase>

/** O que a tela sabe do item ou kit escolhido em cada linha. */
type Escolha = { descricao: string; item: ItemComSaldo | null; kitsPossiveis?: number }

function saldoDe(item: ItemComSaldo): string {
    return comUnidade(item.saldo, item.unidadeMedida)
}

const LINHA_VAZIA = { refId: '', quantidade: '' }

const VALORES_INICIAIS: DadosFormulario = {
    tipo: 'avulso',
    destino: '',
    responsavelTransporte: '',
    linhas: [LINHA_VAZIA]
}

export function SaidaForm() {
    const queryClient = useQueryClient()
    const [erroDeficit, setErroDeficit] = useState<string | null>(null)
    const [erroGeral, setErroGeral] = useState<string | null>(null)
    /**
     * Escolha exibida em cada linha, por `campo.id` do `useFieldArray` — o
     * formulário guarda só o id do item/kit (FR-024). O `campo.id` muda a cada
     * `replace`/`reset`, então entradas antigas apenas deixam de ser lidas.
     */
    const [escolhas, setEscolhas] = useState<Record<string, Escolha>>({})
    /** Itens já escolhidos, por id — o esquema lê o saldo na validação, não no render. */
    const itensRef = useRef(new Map<string, ItemComSaldo>())
    /** Dados já validados, à espera de confirmação: a saída mexe no saldo na hora. */
    const [pendente, setPendente] = useState<DadosFormulario | null>(null)
    const [enviando, setEnviando] = useState(false)

    /** Pedir mais que o saldo é apontado na linha, sem ida ao servidor — como no descarte. */
    const esquema = useMemo(
        () =>
            esquemaComReferencia.superRefine((dados, ctx) => {
                if (dados.tipo !== 'avulso') return
                const itens = itensRef.current
                const excedentes = linhasAcimaDoSaldo(
                    dados.linhas.map((l) => ({ itemId: l.refId, quantidade: Number(l.quantidade) })),
                    new Map([...itens].map(([id, item]) => [id, item.saldo]))
                )
                for (const indice of excedentes) {
                    const item = itens.get(dados.linhas[indice].refId)
                    if (!item) continue
                    ctx.addIssue({
                        code: 'custom',
                        path: ['linhas', indice, 'quantidade'],
                        message: `Acima do saldo de ${saldoDe(item)}.`
                    })
                }
            }),
        []
    )

    /**
     * Prefixo de `id` estável entre servidor e cliente. Não se usa o `id` que o
     * `useFieldArray` gera: ele é sorteado a cada render, então o SSR e a
     * hidratação produziriam valores diferentes e o `htmlFor` de cada rótulo
     * apontaria para um campo inexistente. O índice da linha é estável nos dois
     * lados.
     */
    const idBase = useId()

    const {
        control,
        register,
        handleSubmit,
        setError,
        reset,
        watch,
        formState: { errors }
    } = useFormulario(esquema, { defaultValues: VALORES_INICIAIS })

    const { fields, append, remove, replace } = useFieldArray({ control, name: 'linhas' })

    const tipo = watch('tipo')

    function trocarTipo(novoTipo: string, aoMudar: (valor: TipoSaida) => void) {
        aoMudar(novoTipo as TipoSaida)
        // As linhas referenciam entidades diferentes (item × kit) — recomeçar
        // evita enviar um id de kit no lugar de um id de item.
        replace([LINHA_VAZIA])
        setEscolhas({})
        setErroDeficit(null)
    }

    async function confirmar() {
        if (!pendente) return
        setEnviando(true)
        try {
            await salvar(pendente)
        } finally {
            setEnviando(false)
            setPendente(null)
        }
    }

    async function salvar(dados: DadosFormulario) {
        setErroDeficit(null)
        setErroGeral(null)

        const linhas = dados.linhas.map((l) => ({ refId: l.refId, quantidade: Number(l.quantidade) }))

        const resultado = await registrarSaida({
            tipo: dados.tipo,
            destino: dados.destino,
            responsavelTransporte: dados.responsavelTransporte,
            avulsos:
                dados.tipo === 'avulso'
                    ? linhas.map((l) => ({ itemId: l.refId, quantidade: l.quantidade }))
                    : undefined,
            kits: dados.tipo === 'kit' ? linhas.map((l) => ({ kitId: l.refId, quantidade: l.quantidade })) : undefined
        })

        if (!resultado.ok) {
            // O déficit ganha um alerta persistente, não só um toast: o
            // operador precisa do texto à vista para saber o que buscar.
            if (resultado.erro.codigo === 'saida_bloqueada') {
                setErroDeficit(resultado.erro.mensagem)
            } else {
                const { mensagemGeral } = aplicarErrosDoServidor({
                    erro: resultado.erro,
                    camposConhecidos: CAMPOS,
                    definirErro: (campo, mensagem) => setError(campo as keyof DadosFormulario, { message: mensagem })
                })
                setErroGeral(mensagemGeral)
            }
            avisar.erro('Saída não registrada', resultado.erro.mensagem)
            return
        }

        avisar.sucesso('Saída registrada', 'O saldo foi deduzido do estoque.')
        // Os saldos exibidos nas sugestões e na pesquisa mudaram (contracts L-07).
        void queryClient.invalidateQueries({ queryKey: RAIZ_LOOKUP })
        setEscolhas({})
        itensRef.current.clear()
        reset(VALORES_INICIAIS)
    }

    return (
        <>
            <Formulario onSubmit={handleSubmit(setPendente)} className="flex max-w-3xl flex-col gap-6">
                {erroDeficit && (
                    <Alert tom="danger" titulo="Saída bloqueada">
                        {erroDeficit}
                    </Alert>
                )}

                {erroGeral && <Alert tom="danger" titulo={erroGeral} />}

                <Controller
                    control={control}
                    name="tipo"
                    render={({ field }) => (
                        <RadioGroup
                            ref={field.ref}
                            id="tipo"
                            label="Tipo de saída"
                            orientacao="horizontal"
                            opcoes={[
                                { value: 'avulso', label: 'Itens avulsos' },
                                { value: 'kit', label: 'Kits' }
                            ]}
                            value={field.value}
                            onValueChange={(v) => trocarTipo(v, field.onChange)}
                            erro={errors.tipo?.message}
                        />
                    )}
                />

                <div className="flex flex-col gap-3">
                    <h2 className="text-xl font-semibold text-foreground">{tipo === 'avulso' ? 'Itens' : 'Kits'}</h2>

                    {/* Erro do array inteiro (nenhuma linha) — os erros de cada
                    linha ficam abaixo dos respectivos controles. */}
                    {errors.linhas?.root?.message && <Alert tom="danger" titulo={errors.linhas.root.message} />}

                    {fields.map((campo, indice) => {
                        // Uma saída sem nenhuma linha não teria o que registrar.
                        const ultimaLinha = fields.length === 1
                        const escolha = escolhas[campo.id]
                        return (
                            <div key={campo.id} className="flex flex-col gap-2 sm:flex-row sm:items-start">
                                <div className="min-w-0 flex-1">
                                    <Controller
                                        control={control}
                                        name={`linhas.${indice}.refId`}
                                        render={({ field }) => {
                                            const comum = {
                                                ref: field.ref,
                                                id: `ref-${idBase}-${indice}`,
                                                obrigatorio: true,
                                                value: field.value,
                                                descricao: escolha?.descricao ?? '',
                                                erro: errors.linhas?.[indice]?.refId?.message
                                            }
                                            const aoSelecionar = (
                                                id: string | null,
                                                descricao: string,
                                                item: ItemComSaldo | null = null,
                                                kitsPossiveis?: number
                                            ) => {
                                                setEscolhas((atual) => ({
                                                    ...atual,
                                                    [campo.id]: { descricao, item, kitsPossiveis }
                                                }))
                                                if (item) itensRef.current.set(item.id, item)
                                                field.onChange(id ?? '')
                                            }
                                            // Mesmas regras dos selects substituídos: item sem
                                            // saldo e kit sem receita não saem (FR-020, FR-023).
                                            return tipo === 'avulso' ? (
                                                <Lookup
                                                    key={`avulso-${campo.id}`}
                                                    {...comum}
                                                    label="Item"
                                                    apoio={
                                                        escolha?.item ? `Saldo: ${saldoDe(escolha.item)}` : undefined
                                                    }
                                                    fonte={fonteItens}
                                                    motivoIndisponivel={semSaldo}
                                                    onSelecionar={(i) => aoSelecionar(i?.id ?? null, i?.nome ?? '', i)}
                                                />
                                            ) : (
                                                <Lookup
                                                    key={`kit-${campo.id}`}
                                                    {...comum}
                                                    label="Kit"
                                                    // Só informa: quem recusa é o servidor, que
                                                    // diz qual componente falta e quanto.
                                                    apoio={
                                                        escolha?.kitsPossiveis === undefined
                                                            ? undefined
                                                            : `O saldo atual dá para ${plural(escolha.kitsPossiveis, 'kit', 'kits')}.`
                                                    }
                                                    fonte={fonteKits}
                                                    motivoIndisponivel={semReceita}
                                                    onSelecionar={(k) =>
                                                        aoSelecionar(k?.id ?? null, k?.nome ?? '', null, k?.possiveis)
                                                    }
                                                />
                                            )
                                        }}
                                    />
                                </div>
                                <div className="flex items-start gap-2">
                                    <div className="flex-1 sm:w-32 sm:flex-none">
                                        <Controller
                                            control={control}
                                            name={`linhas.${indice}.quantidade`}
                                            render={({ field }) => (
                                                <NumberInput
                                                    ref={field.ref}
                                                    id={`qtd-${idBase}-${indice}`}
                                                    label="Quantidade"
                                                    obrigatorio
                                                    min={0}
                                                    value={field.value}
                                                    onValueChange={field.onChange}
                                                    erro={errors.linhas?.[indice]?.quantidade?.message}
                                                />
                                            )}
                                        />
                                    </div>
                                    {/*
                              Antes o botão apenas esmaecia e ficava mudo quando
                              sobrava uma linha só. A condição é a mesma; o que
                              muda é que agora ela se explica — `inativo` mantém
                              o botão focável e sensível ao ponteiro para que a
                              dica possa aparecer (015-tooltip-acoes-icone, A-05).

                              O `mt-7` do contêiner alinha o botão ao controle,
                              não ao topo do bloco: os campos ao lado têm rótulo
                              acima, e a faixa de mensagem embaixo agora pode
                              crescer.
                            */}
                                    <div className="mt-7 shrink-0">
                                        <Tooltip
                                            conteudo={
                                                ultimaLinha ? 'A saída precisa de ao menos uma linha' : 'Remover linha'
                                            }
                                            descricao={ultimaLinha}
                                        >
                                            <IconButton
                                                aria-label="Remover linha"
                                                icone={<Trash2 aria-hidden className="size-5" />}
                                                variant="ghost"
                                                inativo={ultimaLinha}
                                                onClick={() => remove(indice)}
                                            />
                                        </Tooltip>
                                    </div>
                                </div>
                            </div>
                        )
                    })}

                    <div>
                        <Button
                            type="button"
                            variant="secondary"
                            iconeInicio={<Plus aria-hidden className="size-5" />}
                            onClick={() => append(LINHA_VAZIA)}
                        >
                            Adicionar {tipo === 'avulso' ? 'item' : 'kit'}
                        </Button>
                    </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                    <Input
                        id="destino"
                        label="Destino"
                        obrigatorio
                        apoio="Bairro, abrigo ou família."
                        erro={errors.destino?.message}
                        {...register('destino')}
                    />
                    <Input
                        id="responsavel"
                        label="Responsável pelo transporte"
                        obrigatorio
                        erro={errors.responsavelTransporte?.message}
                        {...register('responsavelTransporte')}
                    />
                </div>

                <div className="flex justify-end">
                    <Button type="submit" size="lg" iconeInicio={<Check className="size-4" />}>
                        Registrar saída
                    </Button>
                </div>
            </Formulario>

            <ConfirmacaoDialog
                open={pendente !== null}
                onOpenChange={(aberto) => !aberto && setPendente(null)}
                titulo="Confirmar saída"
                rotuloConfirmar="Registrar saída"
                iconeConfirmar={<Check className="size-4" />}
                destrutivo={false}
                carregando={enviando}
                onConfirmar={() => void confirmar()}
            >
                {pendente && (
                    <>
                        <ul className="flex flex-col gap-1">
                            {pendente.linhas.map((linha, indice) => {
                                const escolha = escolhas[fields[indice]?.id ?? '']
                                const quantidade = escolha?.item
                                    ? comUnidade(linha.quantidade, escolha.item.unidadeMedida)
                                    : plural(Number(linha.quantidade), 'kit', 'kits')
                                return (
                                    <li key={fields[indice]?.id ?? indice} className="flex justify-between gap-4">
                                        <span className="min-w-0 break-words">{escolha?.descricao}</span>
                                        <strong className="shrink-0">{quantidade}</strong>
                                    </li>
                                )
                            })}
                        </ul>
                        <p>
                            Destino: <strong>{pendente.destino}</strong>. Transporte:{' '}
                            <strong>{pendente.responsavelTransporte}</strong>.
                        </p>
                        <p>O saldo é deduzido na hora. Se houver engano, dá para estornar em Movimentações.</p>
                    </>
                )}
            </ConfirmacaoDialog>
        </>
    )
}
