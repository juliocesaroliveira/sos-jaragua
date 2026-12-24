'use client'

import Link from 'next/link'
import { useEffect, useState, useTransition } from 'react'
import { Controller } from 'react-hook-form'
import { Check, ClipboardList, MoreVertical, Plus, X } from 'lucide-react'
import { z } from '@/src/shared/validacao/zod-ptbr'
import { aplicarErrosDoServidor, textoObrigatorio, useFormulario } from '@/src/shared/formulario'
import { Alert } from '@/src/shared/ui/alert/alert'
import { Badge, COR_STATUS_ATIVIDADE, ROTULO_STATUS_ATIVIDADE } from '@/src/shared/ui/badge/badge'
import { Button } from '@/src/shared/ui/button/button'
import { ConfirmacaoDialog } from '@/src/shared/ui/confirmacao-dialog/confirmacao-dialog'
import { Dialog } from '@/src/shared/ui/dialog/dialog'
import { Formulario } from '@/src/shared/ui/formulario/formulario'
import { IconButton } from '@/src/shared/ui/icon-button/icon-button'
import { Input } from '@/src/shared/ui/input/input'
import { Menu } from '@/src/shared/ui/menu/menu'
import { NumberInput } from '@/src/shared/ui/number-input/number-input'
import { Select } from '@/src/shared/ui/select/select'
import { ANEL_FOCO, cn } from '@/src/shared/ui/cn'
import { plural } from '@/src/shared/texto/plural'
import { avisar } from '@/src/shared/ui/toast/toast'
import { DURACAO_TURNO_HORAS } from '@/src/modules/voluntariado/domain/turno'
import type { StatusAtividade } from '@/src/modules/voluntariado/application/ports/atividade-repository'
import type { LinhaAtividade } from '@/src/modules/voluntariado/presentation/queries/atividades'
import type { Lookup } from '@/src/modules/voluntariado/presentation/queries/lookups'
import { EditarAtividadeDialog } from './editar-atividade-dialog'
import { alterarStatusAtividade, criarAtividade } from '@/src/modules/voluntariado/presentation/actions/atividades'

/**
 * CRUD de atividades (VOL-08) com a fragmentação em turnos de 4h (VOL-09).
 *
 * A tela não deixa escolher a duração do turno: a regra de 4h é do domínio
 * (BR-VOL-04), então o formulário pede **quantos** turnos consecutivos criar a
 * partir de um horário inicial — e o servidor recusa qualquer bloco diferente.
 */
const inteiroEntre = (minimo: number, maximo: number, mensagem: string) =>
    textoObrigatorio(mensagem).refine((valor) => {
        const numero = Number(valor)
        return Number.isInteger(numero) && numero >= minimo && numero <= maximo
    }, `Informe um número inteiro entre ${minimo} e ${maximo}.`)

const esquema = z.object({
    titulo: textoObrigatorio('Informe o título da atividade.'),
    categoriaId: textoObrigatorio('Selecione a categoria.'),
    local: textoObrigatorio('Informe o local.'),
    primeiroTurnoInicio: textoObrigatorio('Informe o início do primeiro turno.'),
    quantidadeTurnos: inteiroEntre(1, 12, 'Informe a quantidade de turnos.'),
    vagasPorTurno: inteiroEntre(1, 999, 'Informe as vagas por turno.')
})

/** Campos que este formulário conhece — usado ao distribuir a recusa do servidor (FR-012). */
const CAMPOS = Object.keys(esquema.shape)

type DadosFormulario = z.infer<typeof esquema>

const SITUACOES: readonly StatusAtividade[] = ['aberta', 'encerrada', 'cancelada']

const VALORES_INICIAIS: DadosFormulario = {
    titulo: '',
    categoriaId: '',
    local: '',
    primeiroTurnoInicio: '',
    quantidadeTurnos: '2',
    vagasPorTurno: '5'
}

export function GestaoAtividades({
    atividades,
    categorias,
    podeGerirAtividade
}: {
    atividades: LinhaAtividade[]
    categorias: Lookup[]
    /** Criar e mudar status: só coordenação (018, FR-019a). */
    podeGerirAtividade: boolean
}) {
    const [emAndamento, iniciarTransicao] = useTransition()
    const [status, setStatus] = useState<StatusAtividade | undefined>()
    const [criando, setCriando] = useState(false)
    const [editando, setEditando] = useState<LinhaAtividade | null>(null)
    /** Mudança de status que avisa as pessoas escaladas, à espera de confirmação. */
    const [aConfirmar, setAConfirmar] = useState<{
        atividade: LinhaAtividade
        status: 'aberta' | 'cancelada'
    } | null>(null)

    const [erro, setErro] = useState<string | null>(null)

    const {
        control,
        register,
        handleSubmit,
        setError,
        reset,
        formState: { errors }
    } = useFormulario(esquema, { defaultValues: VALORES_INICIAIS })

    // Reabrir o diálogo recomeça do zero, sem valores nem mensagens de erro do
    // envio anterior (FR-016).
    useEffect(() => {
        if (!criando) return
        setErro(null)
        reset(VALORES_INICIAIS)
    }, [criando, reset])

    function salvar(dados: DadosFormulario) {
        setErro(null)
        iniciarTransicao(async () => {
            const resultado = await criarAtividade({
                titulo: dados.titulo,
                categoriaId: dados.categoriaId,
                local: dados.local,
                primeiroTurnoInicio: dados.primeiroTurnoInicio,
                quantidadeTurnos: Number(dados.quantidadeTurnos),
                vagasPorTurno: Number(dados.vagasPorTurno)
            })

            if (!resultado.ok) {
                const { mensagemGeral } = aplicarErrosDoServidor({
                    erro: resultado.erro,
                    camposConhecidos: CAMPOS,
                    definirErro: (campo, msg) => setError(campo as keyof DadosFormulario, { message: msg })
                })
                setErro(mensagemGeral)
                return
            }

            avisar.sucesso(
                'Atividade criada',
                `${plural(Number(dados.quantidadeTurnos), 'turno', 'turnos')} de ${DURACAO_TURNO_HORAS}h.`
            )
            setCriando(false)
        })
    }

    function mudarStatus(id: string, status: 'aberta' | 'encerrada' | 'cancelada') {
        iniciarTransicao(async () => {
            const resultado = await alterarStatusAtividade({ id, status })
            setAConfirmar(null)
            if (!resultado.ok) {
                avisar.erro('Não foi possível alterar', resultado.erro.mensagem)
                return
            }
            avisar.sucesso(`Atividade ${ROTULO_STATUS_ATIVIDADE[status].toLowerCase()}`)
        })
    }

    const visiveis = status ? atividades.filter((a) => a.status === status) : atividades

    return (
        <>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                {atividades.length > 0 && (
                    <div className="w-full sm:max-w-xs">
                        <Select
                            id="filtroSituacao"
                            label="Situação"
                            placeholder="Todas"
                            opcoes={SITUACOES.map((s) => ({ value: s, label: ROTULO_STATUS_ATIVIDADE[s] }))}
                            value={status ? [status] : []}
                            onValueChange={(v) => setStatus(v[0] as StatusAtividade | undefined)}
                        />
                    </div>
                )}
                {podeGerirAtividade && (
                    <div className="sm:ml-auto">
                        <Button iconeInicio={<Plus aria-hidden className="size-5" />} onClick={() => setCriando(true)}>
                            Nova atividade
                        </Button>
                    </div>
                )}
            </div>

            {atividades.length === 0 ? (
                <Alert tom="info" titulo="Nenhuma atividade cadastrada">
                    {podeGerirAtividade
                        ? 'Crie uma atividade para começar a montar a escala de voluntários.'
                        : 'Quando a coordenação criar uma atividade, ela aparece aqui.'}
                </Alert>
            ) : visiveis.length === 0 ? (
                <Alert tom="info" titulo="Nenhuma atividade nesta situação" />
            ) : (
                <ul className="flex flex-col gap-3">
                    {visiveis.map((a) => {
                        // Só atividade aberta tem vaga a preencher.
                        const deficit = a.status === 'aberta' && a.vagasPreenchidas < a.vagasTotais
                        return (
                            <li
                                key={a.id}
                                className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between"
                            >
                                <div className="flex min-w-0 flex-col gap-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        {/* Sem prefetch: cada linha seria uma requisição ao
                                            servidor só por aparecer na tela. */}
                                        <Link
                                            href={`/atividades/${a.id}`}
                                            prefetch={false}
                                            className="text-lg font-semibold text-foreground underline-offset-4 hover:underline"
                                        >
                                            {a.titulo}
                                        </Link>
                                        <Badge cor={COR_STATUS_ATIVIDADE[a.status]}>
                                            {ROTULO_STATUS_ATIVIDADE[a.status]}
                                        </Badge>
                                    </div>
                                    <p className="text-sm text-neutral-500 dark:text-neutral-400">
                                        {a.categoria} · {a.local} · {plural(a.totalTurnos, 'turno', 'turnos')}
                                    </p>
                                    {a.inicio && a.fim && (
                                        <p className="text-sm text-foreground">{formatarPeriodo(a.inicio, a.fim)}</p>
                                    )}
                                    <p
                                        className={
                                            deficit
                                                ? 'text-sm text-danger-700 dark:text-danger-300'
                                                : 'text-sm text-neutral-500'
                                        }
                                    >
                                        {a.vagasPreenchidas} de {a.vagasTotais} vagas preenchidas
                                        {deficit && ` — faltam ${a.vagasTotais - a.vagasPreenchidas}`}
                                    </p>
                                </div>

                                <div className="flex shrink-0 items-center gap-2">
                                    <Link
                                        href={`/atividades/${a.id}`}
                                        prefetch={false}
                                        className={cn(
                                            'inline-flex h-11 items-center gap-2 rounded-lg border border-border bg-surface px-4 text-base font-medium text-foreground hover:bg-surface-muted',
                                            ANEL_FOCO
                                        )}
                                    >
                                        <ClipboardList aria-hidden className="size-4" />
                                        Abrir escala
                                    </Link>
                                    {podeGerirAtividade && (
                                        <Menu
                                            gatilho={
                                                <IconButton
                                                    aria-label={`Mais ações de ${a.titulo}`}
                                                    variant="secondary"
                                                    icone={<MoreVertical aria-hidden className="size-4" />}
                                                />
                                            }
                                            itens={[
                                                {
                                                    value: 'editar',
                                                    label: 'Editar',
                                                    onSelect: () => setEditando(a)
                                                },
                                                {
                                                    value: 'encerrar',
                                                    label: 'Encerrar',
                                                    disabled: a.status !== 'aberta',
                                                    onSelect: () => mudarStatus(a.id, 'encerrada')
                                                },
                                                {
                                                    value: 'cancelar',
                                                    label: 'Cancelar atividade',
                                                    destrutivo: true,
                                                    disabled: a.status === 'cancelada',
                                                    onSelect: () => setAConfirmar({ atividade: a, status: 'cancelada' })
                                                },
                                                {
                                                    value: 'reabrir',
                                                    label: 'Reabrir',
                                                    disabled: a.status === 'aberta',
                                                    // Só a volta de um cancelamento avisa alguém.
                                                    onSelect: () =>
                                                        a.status === 'cancelada'
                                                            ? setAConfirmar({ atividade: a, status: 'aberta' })
                                                            : mudarStatus(a.id, 'aberta')
                                                }
                                            ]}
                                        />
                                    )}
                                </div>
                            </li>
                        )
                    })}
                </ul>
            )}

            <EditarAtividadeDialog atividade={editando} categorias={categorias} onFechar={() => setEditando(null)} />

            <ConfirmacaoDialog
                open={aConfirmar !== null}
                onOpenChange={(aberto) => !aberto && setAConfirmar(null)}
                titulo={aConfirmar?.status === 'aberta' ? 'Reabrir atividade' : 'Cancelar atividade'}
                rotuloConfirmar={aConfirmar?.status === 'aberta' ? 'Reabrir' : 'Cancelar atividade'}
                iconeConfirmar={aConfirmar?.status === 'aberta' ? <Check className="size-4" /> : undefined}
                destrutivo={aConfirmar?.status !== 'aberta'}
                carregando={emAndamento}
                onConfirmar={() => aConfirmar && mudarStatus(aConfirmar.atividade.id, aConfirmar.status)}
            >
                {aConfirmar && (
                    <>
                        <p>
                            <strong>{aConfirmar.atividade.titulo}</strong>, em {aConfirmar.atividade.local}:{' '}
                            {aConfirmar.atividade.vagasPreenchidas} de {aConfirmar.atividade.vagasTotais} vagas
                            preenchidas.
                        </p>
                        <p>
                            {aConfirmar.status === 'aberta'
                                ? 'Quem estiver em turno que ainda não terminou será avisado de que a escala continua valendo.'
                                : 'Quem estiver em turno que ainda não terminou será avisado de que não precisa comparecer.'}
                        </p>
                    </>
                )}
            </ConfirmacaoDialog>

            <Dialog
                open={criando}
                onOpenChange={setCriando}
                titulo="Nova atividade"
                descricao={`Os turnos são gerados em blocos consecutivos de ${DURACAO_TURNO_HORAS} horas.`}
                tamanho="lg"
                acoes={
                    <>
                        <Button
                            variant="secondary"
                            iconeInicio={<X className="size-4" />}
                            onClick={() => setCriando(false)}
                        >
                            Cancelar
                        </Button>
                        {/* Fora do `<form>`: o `form=` é o que liga o botão a ele. */}
                        <Button
                            type="submit"
                            form="atividade-form"
                            iconeInicio={<Plus className="size-4" />}
                            loading={emAndamento}
                        >
                            Criar atividade
                        </Button>
                    </>
                }
            >
                <Formulario id="atividade-form" onSubmit={handleSubmit(salvar)} className="flex flex-col gap-4">
                    {erro && <Alert tom="danger" titulo={erro} />}

                    <Input
                        id="titulo"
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
                                id="categoriaId"
                                label="Categoria"
                                obrigatorio
                                opcoes={categorias.map((c) => ({ value: c.id, label: c.nome }))}
                                value={field.value ? [field.value] : []}
                                onValueChange={(v) => field.onChange(v[0] ?? '')}
                                erro={errors.categoriaId?.message}
                            />
                        )}
                    />
                    <Input id="local" label="Local" obrigatorio erro={errors.local?.message} {...register('local')} />
                    <Input
                        id="inicio"
                        label="Início do primeiro turno"
                        type="datetime-local"
                        obrigatorio
                        erro={errors.primeiroTurnoInicio?.message}
                        {...register('primeiroTurnoInicio')}
                    />
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Controller
                            control={control}
                            name="quantidadeTurnos"
                            render={({ field }) => (
                                <NumberInput
                                    ref={field.ref}
                                    id="quantidadeTurnos"
                                    label="Quantidade de turnos"
                                    obrigatorio
                                    apoio={`Cada turno tem ${DURACAO_TURNO_HORAS} horas.`}
                                    min={1}
                                    max={12}
                                    casasDecimais={0}
                                    value={field.value}
                                    onValueChange={field.onChange}
                                    erro={errors.quantidadeTurnos?.message}
                                />
                            )}
                        />
                        <Controller
                            control={control}
                            name="vagasPorTurno"
                            render={({ field }) => (
                                <NumberInput
                                    ref={field.ref}
                                    id="vagasPorTurno"
                                    label="Vagas por turno"
                                    obrigatorio
                                    min={1}
                                    casasDecimais={0}
                                    value={field.value}
                                    onValueChange={field.onChange}
                                    erro={errors.vagasPorTurno?.message}
                                />
                            )}
                        />
                    </div>
                </Formulario>
            </Dialog>
        </>
    )
}

const DIA = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: 'America/Sao_Paulo' })
const HORA = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })

/** "28/12/2026, 08:00 às 16:00", ou com as duas datas quando atravessa dias. */
function formatarPeriodo(inicioIso: string, fimIso: string) {
    const [inicio, fim] = [new Date(inicioIso), new Date(fimIso)]
    const de = `${DIA.format(inicio)}, ${HORA.format(inicio)}`
    return DIA.format(inicio) === DIA.format(fim)
        ? `${de} às ${HORA.format(fim)}`
        : `${de} até ${DIA.format(fim)}, ${HORA.format(fim)}`
}
