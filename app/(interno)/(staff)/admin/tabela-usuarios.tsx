'use client'

import { useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, RotateCcw, UserCheck, UserX } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Alert } from '@/src/shared/ui/alert/alert'
import { Badge } from '@/src/shared/ui/badge/badge'
import { Button } from '@/src/shared/ui/button/button'
import { CampoBusca } from '@/src/shared/ui/campo-busca/campo-busca'
import { IconButton } from '@/src/shared/ui/icon-button/icon-button'
import { Table, type ColunaTabela } from '@/src/shared/ui/table/table'
import { Tooltip } from '@/src/shared/ui/tooltip/tooltip'
import { RAIZ_USUARIOS, chaveUsuarios, useListagemPaginada } from '@/src/shared/query'
import { ROTULO_ROLE } from '@/src/shared/auth/roles'
import { listarUsuariosAction } from '@/src/modules/identidade/presentation/actions/usuarios'
import type { LinhaUsuario } from '@/src/modules/identidade/presentation/queries/usuarios'
import { AcessoContaDialog } from './acesso-conta-dialog'
import { UsuarioFormDialog } from './usuario-form-dialog'

/**
 * Listagem paginada de contas (006-user-management-page, US1) + cadastro
 * (US2) + edição (US3).
 *
 * A paginação é server-side (NFR §2.1) e cada página é buscada pela Server
 * Function via TanStack Query (007-datatable-server-pagination): a primeira vem
 * hidratada do Server Component, as seguintes não recarregam a rota. Página e
 * tamanho continuam vivendo na URL, então a visão segue compartilhável.
 */
export function TabelaUsuarios({ busca, usuarioAtualId }: { busca?: string; usuarioAtualId: string }) {
    const queryClient = useQueryClient()
    const [dialogoAberto, setDialogoAberto] = useState(false)
    // `null` = modo cadastro; uma linha = modo edição, pré-preenchido (E-04).
    const [usuarioEditando, setUsuarioEditando] = useState<LinhaUsuario | null>(null)

    const [alterandoAcesso, setAlterandoAcesso] = useState<LinhaUsuario | null>(null)

    const { rows, carregando, atualizando, erro, refetch, paginacao, navegar } = useListagemPaginada<
        LinhaUsuario,
        { busca?: string }
    >({
        chave: chaveUsuarios,
        buscar: listarUsuariosAction,
        filtros: { busca }
    })

    // A Server Action de escrita já invalidou a tag no servidor, e o `updateTag`
    // devolve na mesma resposta o render da página atual — cuja hidratação
    // atualiza a lista visível. Aqui só marcamos as **outras** páginas em cache
    // como velhas, sem refazer a consulta agora (`refetchType: 'none'`):
    // refazê-la seria um segundo POST pelo mesmo dado.
    function marcarListasComoVelhas() {
        void queryClient.invalidateQueries({ queryKey: RAIZ_USUARIOS, refetchType: 'none' })
    }

    function abrirCadastro() {
        setUsuarioEditando(null)
        setDialogoAberto(true)
    }

    function abrirEdicao(usuario: LinhaUsuario) {
        setUsuarioEditando(usuario)
        setDialogoAberto(true)
    }

    const colunas = useMemo<ColunaTabela<LinhaUsuario>[]>(
        () => [
            { accessorKey: 'nome', header: 'Nome' },
            { accessorKey: 'email', header: 'E-mail' },
            {
                id: 'role',
                header: 'Papel',
                cell: ({ row }) => ROTULO_ROLE[row.original.role]
            },
            {
                id: 'acesso',
                header: 'Acesso',
                cell: ({ row }) =>
                    row.original.anonimizada ? (
                        <Badge cor="neutral">Dados excluídos</Badge>
                    ) : (
                        <Badge cor={row.original.ativo ? 'success' : 'neutral'}>
                            {row.original.ativo ? 'Ativo' : 'Desativado'}
                        </Badge>
                    )
            },
            {
                id: 'acoes',
                header: 'Ações',
                cell: ({ row }) => {
                    // Nomear o registro (FR-015): numa tabela de dezenas de
                    // linhas, "Editar" sozinho não diz **qual** conta será
                    // editada. Mesmo rótulo para o nome acessível e a dica.
                    const conta = row.original
                    const rotulo = `Editar ${conta.nome}`
                    const rotuloAcesso = `${conta.ativo ? 'Desativar' : 'Reativar'} ${conta.nome}`
                    return (
                        <div className="flex gap-1">
                            <Tooltip conteudo={rotulo}>
                                <IconButton
                                    aria-label={rotulo}
                                    icone={<Pencil aria-hidden className="size-5" />}
                                    onClick={() => abrirEdicao(conta)}
                                />
                            </Tooltip>
                            {/* Ninguém desativa a si mesmo, e dados excluídos não voltam:
                            nos dois casos o servidor recusaria. */}
                            {conta.id !== usuarioAtualId && !conta.anonimizada && (
                                <Tooltip conteudo={rotuloAcesso}>
                                    <IconButton
                                        aria-label={rotuloAcesso}
                                        icone={
                                            conta.ativo ? (
                                                <UserX aria-hidden className="size-5" />
                                            ) : (
                                                <UserCheck aria-hidden className="size-5" />
                                            )
                                        }
                                        onClick={() => setAlterandoAcesso(conta)}
                                    />
                                </Tooltip>
                            )}
                        </div>
                    )
                }
            }
        ],
        [usuarioAtualId]
    )

    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                <div className="w-full sm:max-w-xs">
                    <CampoBusca
                        id="buscaUsuario"
                        label="Buscar"
                        placeholder="Nome ou e-mail"
                        valor={busca}
                        onBuscar={(termo) => navegar({ q: termo, page: undefined })}
                    />
                </div>
                <Button iconeInicio={<Plus className="size-4" />} onClick={abrirCadastro}>
                    Nova conta
                </Button>
            </div>

            {erro ? (
                <Alert tom="danger" titulo="Não foi possível carregar as contas">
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
                    titulo="Contas cadastradas"
                    colunas={colunas}
                    dados={rows}
                    carregando={carregando}
                    atualizando={atualizando}
                    vazio={busca ? 'Nenhuma conta encontrada com esta busca.' : 'Nenhuma conta cadastrada.'}
                    paginacao={paginacao}
                />
            )}

            <UsuarioFormDialog
                open={dialogoAberto}
                onOpenChange={setDialogoAberto}
                usuario={usuarioEditando ?? undefined}
                onSucesso={marcarListasComoVelhas}
            />

            <AcessoContaDialog
                conta={alterandoAcesso}
                onFechar={() => setAlterandoAcesso(null)}
                onSucesso={marcarListasComoVelhas}
            />
        </div>
    )
}
