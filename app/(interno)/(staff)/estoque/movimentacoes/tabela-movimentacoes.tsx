'use client'

import { useMemo, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { RotateCcw, Undo2 } from 'lucide-react'
import {
    RAIZ_ESTOQUE,
    RAIZ_LOOKUP,
    RAIZ_MOVIMENTACOES,
    chaveMovimentacoes,
    useListagemPaginada
} from '@/src/shared/query'
import { Alert } from '@/src/shared/ui/alert/alert'
import { Badge, COR_MOVIMENTO, COR_TIPO_MOVIMENTO } from '@/src/shared/ui/badge/badge'
import { Button } from '@/src/shared/ui/button/button'
import { CampoBusca } from '@/src/shared/ui/campo-busca/campo-busca'
import { Select } from '@/src/shared/ui/select/select'
import { Table, type ColunaTabela } from '@/src/shared/ui/table/table'
import { ROTULO_TIPO_MOVIMENTO, TIPOS_MOVIMENTO, type TipoMovimento } from '@/src/modules/estoque/domain/estorno'
import { ABREVIACAO_UNIDADE } from '@/src/modules/estoque/domain/item'
import { formatarQuantidade } from '@/src/modules/estoque/domain/quantidade'
import { listarMovimentacoesAction } from '@/src/modules/estoque/presentation/actions/listagens'
import type { Movimentacao, SituacaoMovimento } from '@/src/modules/estoque/presentation/queries/movimentacoes'
import { EstornarDialog } from './estornar-dialog'

type FiltrosTela = { tipo?: TipoMovimento; situacao?: SituacaoMovimento; busca?: string }

const DATA_HORA = new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo'
})

export function TabelaMovimentacoes({
    filtros,
    tiposEstornaveis
}: {
    filtros: FiltrosTela
    tiposEstornaveis: TipoMovimento[]
}) {
    const queryClient = useQueryClient()
    const [aEstornar, setAEstornar] = useState<Movimentacao | null>(null)

    const { rows, carregando, atualizando, erro, refetch, paginacao, navegar } = useListagemPaginada<
        Movimentacao,
        FiltrosTela
    >({
        chave: chaveMovimentacoes,
        buscar: listarMovimentacoesAction,
        filtros
    })

    const colunas = useMemo<ColunaTabela<Movimentacao>[]>(
        () => [
            {
                id: 'lancamento',
                header: 'Lançamento',
                cell: ({ row: { original: m } }) => (
                    <span className="inline-flex flex-wrap items-center gap-2">
                        <Badge cor={COR_TIPO_MOVIMENTO[m.tipo]}>
                            {ROTULO_TIPO_MOVIMENTO[m.tipo]}
                            {m.tipoSaida === 'kit' && ' de kit'}
                        </Badge>
                        <span className="whitespace-nowrap">{DATA_HORA.format(new Date(m.criadoEm))}</span>
                    </span>
                )
            },
            {
                id: 'itens',
                header: 'Itens',
                cell: ({ row: { original: m } }) => (
                    <ul>
                        {m.itens.map((i, indice) => (
                            <li key={`${i.itemId}-${indice}`}>
                                {i.nome}: {formatarQuantidade(i.quantidade)} {ABREVIACAO_UNIDADE[i.unidadeMedida]}
                            </li>
                        ))}
                    </ul>
                )
            },
            {
                id: 'detalhe',
                header: 'Destino ou motivo',
                cell: ({ row: { original: m } }) => m.destino ?? m.motivoDescarte ?? '—'
            },
            {
                id: 'registradoPor',
                header: 'Registrado por',
                cell: ({ row: { original: m } }) => m.registradoPor ?? '—'
            },
            {
                id: 'situacao',
                header: 'Situação',
                cell: ({ row: { original: m } }) =>
                    m.estorno ? (
                        <div className="flex flex-col items-start gap-1">
                            <Badge cor={COR_MOVIMENTO.estornado}>Estornado</Badge>
                            <span className="text-sm">{m.estorno.motivo}</span>
                            <span className="text-sm text-neutral-500 dark:text-neutral-400">
                                {m.estorno.por && `${m.estorno.por}, `}
                                {DATA_HORA.format(new Date(m.estorno.em))}
                            </span>
                        </div>
                    ) : (
                        'Válido'
                    )
            },
            {
                id: 'acoes',
                header: 'Ações',
                cell: ({ row: { original: m } }) =>
                    !m.estorno && tiposEstornaveis.includes(m.tipo) ? (
                        <Button
                            variant="secondary"
                            iconeInicio={<Undo2 aria-hidden className="size-4" />}
                            aria-label={`Estornar ${ROTULO_TIPO_MOVIMENTO[m.tipo].toLowerCase()} de ${DATA_HORA.format(new Date(m.criadoEm))}: ${m.itens.map((i) => i.nome).join(', ')}`}
                            onClick={() => setAEstornar(m)}
                        >
                            Estornar
                        </Button>
                    ) : (
                        '—'
                    )
            }
        ],
        [tiposEstornaveis]
    )

    return (
        <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:max-w-4xl lg:grid-cols-3">
                <CampoBusca
                    id="buscaMovimentacao"
                    label="Buscar"
                    placeholder="Nome do item"
                    valor={filtros.busca}
                    onBuscar={(termo) => navegar({ q: termo, page: undefined })}
                />
                <Select
                    id="filtroTipo"
                    label="Tipo"
                    placeholder="Todos"
                    opcoes={TIPOS_MOVIMENTO.map((t) => ({ value: t, label: ROTULO_TIPO_MOVIMENTO[t] }))}
                    value={filtros.tipo ? [filtros.tipo] : []}
                    onValueChange={(v) => navegar({ tipo: v[0], page: undefined })}
                />
                <Select
                    id="filtroSituacao"
                    label="Situação"
                    placeholder="Todas"
                    opcoes={[
                        { value: 'validos', label: 'Válidos' },
                        { value: 'estornados', label: 'Estornados' }
                    ]}
                    value={filtros.situacao ? [filtros.situacao] : []}
                    onValueChange={(v) => navegar({ situacao: v[0], page: undefined })}
                />
            </div>

            {erro ? (
                <Alert tom="danger" titulo="Não foi possível carregar as movimentações">
                    <div className="flex flex-col items-start gap-3">
                        <p>{erro.message}</p>
                        <Button
                            variant="secondary"
                            iconeInicio={<RotateCcw className="size-4" />}
                            onClick={() => void refetch()}
                        >
                            Tentar novamente
                        </Button>
                    </div>
                </Alert>
            ) : (
                <Table
                    titulo="Movimentações de estoque"
                    colunas={colunas}
                    dados={rows}
                    carregando={carregando}
                    atualizando={atualizando}
                    vazio="Nenhum lançamento encontrado com estes filtros."
                    paginacao={paginacao}
                />
            )}

            {aEstornar && (
                <EstornarDialog
                    key={aEstornar.id}
                    movimento={aEstornar}
                    onFechar={() => setAEstornar(null)}
                    onAtualizar={() => {
                        void queryClient.invalidateQueries({ queryKey: RAIZ_MOVIMENTACOES })
                        void queryClient.invalidateQueries({ queryKey: RAIZ_ESTOQUE, refetchType: 'none' })
                        void queryClient.invalidateQueries({ queryKey: RAIZ_LOOKUP })
                    }}
                />
            )}
        </div>
    )
}
