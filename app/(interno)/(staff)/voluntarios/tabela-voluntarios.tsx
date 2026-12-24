'use client'

import { useMemo } from 'react'
import { RotateCcw } from 'lucide-react'
import { Alert } from '@/src/shared/ui/alert/alert'
import { Badge, COR_STATUS_VOLUNTARIO, ROTULO_STATUS_VOLUNTARIO } from '@/src/shared/ui/badge/badge'
import { Button } from '@/src/shared/ui/button/button'
import { CampoBusca } from '@/src/shared/ui/campo-busca/campo-busca'
import { Select } from '@/src/shared/ui/select/select'
import { Table, type ColunaTabela } from '@/src/shared/ui/table/table'
import { chaveVoluntarios, useListagemPaginada } from '@/src/shared/query'
import { listarVoluntariosAction } from '@/src/modules/voluntariado/presentation/actions/voluntarios'
import { ROTULO_DISPONIBILIDADE } from '@/src/modules/voluntariado/domain/candidatura'
import { formatarTelefone } from '@/src/modules/identidade/domain/contato'
import type { LinhaVoluntario } from '@/src/modules/voluntariado/presentation/queries/candidaturas'
import type { Lookup } from '@/src/modules/voluntariado/presentation/queries/lookups'

/**
 * Listagem paginada de voluntários (VOL-12).
 *
 * Filtros e página vivem na URL e cada página é buscada no servidor pela Server
 * Function (007-datatable-server-pagination): trocar de página não recarrega a
 * rota, mas a visão continua compartilhável e recarregável. Os filtros entram
 * na `queryKey` e sobrevivem à navegação entre páginas (FR-019).
 */
export function TabelaVoluntarios({
    habilidades,
    filtros
}: {
    habilidades: Lookup[]
    filtros: { status?: string; habilidadeId?: string; busca?: string }
}) {
    const { rows, carregando, atualizando, erro, refetch, paginacao, navegar } = useListagemPaginada<
        LinhaVoluntario,
        { status?: string; habilidadeId?: string; busca?: string }
    >({
        chave: chaveVoluntarios,
        buscar: listarVoluntariosAction,
        filtros
    })

    const colunas = useMemo<ColunaTabela<LinhaVoluntario>[]>(
        () => [
            { accessorKey: 'nomeCompleto', header: 'Nome' },
            { accessorKey: 'email', header: 'E-mail' },
            {
                id: 'telefone',
                header: 'Telefone',
                cell: ({ row }) => {
                    const digitos = row.original.telefone.replace(/\D/g, '')
                    // Titular anonimizado traz só um traço: não há para onde ligar.
                    if (!digitos) return row.original.telefone
                    return (
                        <a href={`tel:${digitos}`} className="whitespace-nowrap underline underline-offset-4">
                            {formatarTelefone(digitos)}
                        </a>
                    )
                }
            },
            { accessorKey: 'bairro', header: 'Bairro' },
            {
                id: 'disponibilidade',
                header: 'Disponibilidade',
                cell: ({ row }) => row.original.disponibilidade.map((d) => ROTULO_DISPONIBILIDADE[d]).join(', ') || '—'
            },
            {
                id: 'habilidades',
                header: 'Habilidades',
                cell: ({ row }) => (row.original.habilidades.length > 0 ? row.original.habilidades.join(', ') : '—')
            },
            {
                id: 'status',
                header: 'Status',
                cell: ({ row }) => (
                    <Badge cor={COR_STATUS_VOLUNTARIO[row.original.status]}>
                        {ROTULO_STATUS_VOLUNTARIO[row.original.status]}
                    </Badge>
                )
            }
        ],
        []
    )

    return (
        <div className="flex flex-col gap-4">
            <div className="grid gap-4 sm:grid-cols-2 lg:max-w-4xl lg:grid-cols-3">
                <CampoBusca
                    id="buscaVoluntario"
                    label="Buscar"
                    placeholder="Nome ou e-mail"
                    valor={filtros.busca}
                    onBuscar={(termo) => navegar({ q: termo, page: undefined })}
                />
                <Select
                    id="filtroStatus"
                    label="Status"
                    placeholder="Todos"
                    opcoes={[
                        { value: 'pendente', label: 'Pendente' },
                        { value: 'aprovado', label: 'Aprovado' },
                        { value: 'rejeitado', label: 'Rejeitado' }
                    ]}
                    value={filtros.status ? [filtros.status] : []}
                    // Trocar filtro volta para a primeira página: manter `page`
                    // levaria a um resultado vazio sempre que o novo filtro
                    // tiver menos páginas que o anterior.
                    onValueChange={(v) => navegar({ status: v[0], page: undefined })}
                />
                <Select
                    id="filtroHabilidade"
                    label="Habilidade"
                    placeholder="Todas"
                    opcoes={habilidades.map((h) => ({ value: h.id, label: h.nome }))}
                    value={filtros.habilidadeId ? [filtros.habilidadeId] : []}
                    onValueChange={(v) => navegar({ habilidade: v[0], page: undefined })}
                />
            </div>

            {erro ? (
                <Alert tom="danger" titulo="Não foi possível carregar os voluntários">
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
                    titulo="Voluntários cadastrados"
                    colunas={colunas}
                    dados={rows}
                    carregando={carregando}
                    atualizando={atualizando}
                    vazio="Nenhum voluntário encontrado com estes filtros."
                    paginacao={paginacao}
                />
            )}
        </div>
    )
}
