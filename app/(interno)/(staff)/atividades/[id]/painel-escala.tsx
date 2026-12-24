'use client'

import { useMemo, useState, useTransition } from 'react'
import { Check, UserMinus, UserPlus, X } from 'lucide-react'
import { Alert } from '@/src/shared/ui/alert/alert'
import { Badge, COR_STATUS_ATIVIDADE, ROTULO_STATUS_ATIVIDADE } from '@/src/shared/ui/badge/badge'
import { Button } from '@/src/shared/ui/button/button'
import { Combobox } from '@/src/shared/ui/combobox/combobox'
import { ConfirmacaoDialog } from '@/src/shared/ui/confirmacao-dialog/confirmacao-dialog'
import { Dialog } from '@/src/shared/ui/dialog/dialog'
import { IconButton } from '@/src/shared/ui/icon-button/icon-button'
import { IconePapel } from '@/src/shared/ui/icone-papel/icone-papel'
import { KanbanCard } from '@/src/shared/ui/kanban/kanban-card'
import { Select } from '@/src/shared/ui/select/select'
import { Tooltip } from '@/src/shared/ui/tooltip/tooltip'
import { avisar } from '@/src/shared/ui/toast/toast'
import { ROLES_STAFF, ROTULO_ROLE } from '@/src/shared/auth/roles'
import { contemTermo } from '@/src/shared/busca/termo-busca'
import { ROTULO_DISPONIBILIDADE } from '@/src/modules/voluntariado/domain/candidatura'
import type { AtividadeDetalhada, TurnoDetalhado } from '@/src/modules/voluntariado/presentation/queries/atividades'
import type { PessoaEscalavel } from '@/src/modules/voluntariado/presentation/queries/escalaveis'
import type { Lookup } from '@/src/modules/voluntariado/presentation/queries/lookups'
import { alocarVoluntario, cancelarAlocacao } from '@/src/modules/voluntariado/presentation/actions/atividades'

/**
 * Painel de escala por atividade (VOL-11, DESIGN.md §10.2).
 *
 * Cada turno é um card próprio numa grade `auto-fill`: os cards ficam lado a
 * lado, quebram para a linha de baixo quando não cabem e, no celular, ficam um
 * por linha. `auto-fill` (e não `auto-fit`) mantém as trilhas vazias, para que
 * uma atividade com um único turno não estique o card na largura toda.
 */

export function PainelEscala({
    atividade,
    pessoas,
    habilidades,
    agora
}: {
    atividade: AtividadeDetalhada
    /** Voluntários aprovados e equipe interna. */
    pessoas: PessoaEscalavel[]
    habilidades: Lookup[]
    /** Instante do servidor (ISO) — ler o relógio aqui divergiria na hidratação. */
    agora: string
}) {
    const [emAndamento, iniciarTransicao] = useTransition()
    const [turnoAlvo, setTurnoAlvo] = useState<TurnoDetalhado | null>(null)
    const [selecionado, setSelecionado] = useState<string[]>([])
    const [erro, setErro] = useState<string | null>(null)
    /** Aviso de conflito já mostrado: o próximo clique escala mesmo assim. */
    const [conflito, setConflito] = useState<string | null>(null)
    const [aRemover, setARemover] = useState<{ alocacaoId: string; nome: string; turno: TurnoDetalhado } | null>(null)

    const jaAlocados = useMemo(() => new Set(turnoAlvo?.alocados.map((a) => a.participanteUserId)), [turnoAlvo])

    const [habilidade, setHabilidade] = useState<string | undefined>()
    const [termo, setTermo] = useState('')

    const disponiveis = pessoas.filter(
        (p) => !jaAlocados.has(p.userId) && (!habilidade || p.habilidades.includes(habilidade))
    )
    // Depois da escolha o campo mostra o nome da pessoa: não é uma nova busca.
    const nomeEscolhido = pessoas.find((p) => p.userId === selecionado[0])?.nome
    const encontrados = termo === nomeEscolhido ? disponiveis : disponiveis.filter((p) => contemTermo(p.nome, termo))
    const opcoes = encontrados.slice(0, MAXIMO_OPCOES).map((p) => ({
        value: p.userId,
        label: p.nome,
        descricao: [
            ROLES_STAFF.includes(p.role) && `Equipe: ${ROTULO_ROLE[p.role]}`,
            p.disponibilidade.map((d) => ROTULO_DISPONIBILIDADE[d]).join(', '),
            p.habilidades.join(', ')
        ]
            .filter(Boolean)
            .join(' · ')
    }))

    function filtrarPorHabilidade(valores: string[]) {
        setHabilidade(valores[0])
        setSelecionado([])
        setTermo('')
        setConflito(null)
        setErro(null)
    }

    function alocar() {
        if (!turnoAlvo || !selecionado[0]) return
        setErro(null)

        iniciarTransicao(async () => {
            const resultado = await alocarVoluntario({
                atividadeId: atividade.id,
                turnoId: turnoAlvo.id,
                participanteUserId: selecionado[0],
                aceitarConflito: conflito !== null
            })

            if (!resultado.ok) {
                if (resultado.erro.codigo === 'conflito_horario') {
                    setConflito(resultado.erro.mensagem)
                    return
                }
                setErro(resultado.erro.mensagem)
                return
            }

            avisar.sucesso('Pessoa alocada', 'Ela foi notificada do turno.')
            setTurnoAlvo(null)
            setSelecionado([])
            setConflito(null)
        })
    }

    function remover() {
        if (!aRemover) return
        const { alocacaoId, nome } = aRemover
        iniciarTransicao(async () => {
            const resultado = await cancelarAlocacao({ atividadeId: atividade.id, alocacaoId })
            setARemover(null)
            if (!resultado.ok) {
                avisar.erro('Não foi possível remover', resultado.erro.mensagem)
                return
            }
            avisar.info('Alocação cancelada', `${nome} foi avisado.`)
        })
    }

    const podeAlocar = atividade.status === 'aberta'
    const contagemEscalas = atividade.turnos.length === 1 ? '1 escala' : `${atividade.turnos.length} escalas`

    return (
        <>
            <header className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">
                        {atividade.titulo}
                    </h1>
                    <Badge cor={COR_STATUS_ATIVIDADE[atividade.status]}>
                        {ROTULO_STATUS_ATIVIDADE[atividade.status]}
                    </Badge>
                </div>
                <p className="text-base text-neutral-500 dark:text-neutral-400">
                    {atividade.categoria} · {atividade.local}
                </p>
            </header>

            {!podeAlocar && (
                <Alert tom="warning" titulo="Atividade não está aberta">
                    Reabra a atividade para voltar a alocar pessoas.
                </Alert>
            )}

            {atividade.turnos.length === 0 ? (
                <Alert tom="info" titulo="Esta atividade ainda não tem turnos" />
            ) : (
                <section aria-labelledby="titulo-escalas" className="flex flex-col gap-3">
                    <header className="flex items-baseline gap-2">
                        <h2 id="titulo-escalas" className="text-xl font-semibold text-foreground">
                            Escalas
                        </h2>
                        <span className="text-sm text-neutral-500 dark:text-neutral-400">{contagemEscalas}</span>
                    </header>
                    {/*
                      `min(100%, 18rem)` impede que a trilha mínima estoure a
                      largura em telas de 320px; `items-start` deixa cada card com
                      a altura do próprio conteúdo.
                    */}
                    <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] items-start gap-3">
                        {atividade.turnos.map((t) => {
                            // Um rótulo só para o nome acessível e a dica
                            // (C-04.3). Leva data e horário porque, com vários
                            // cards na tela, um nome genérico repetido não diz
                            // ao leitor de tela qual turno o botão afeta.
                            const terminado = new Date(t.fim).getTime() <= new Date(agora).getTime()
                            const rotuloAlocar = `Alocar pessoa no turno de ${formatarData(t.inicio)}, ${formatarHora(t.inicio)} – ${formatarHora(t.fim)}`
                            return (
                                <KanbanCard
                                    key={t.id}
                                    horario={`${formatarHora(t.inicio)} – ${formatarHora(t.fim)} · ${formatarData(t.inicio)}`}
                                    preenchidas={t.preenchidas}
                                    vagas={t.vagas}
                                    sinalizarDeficit={podeAlocar}
                                    acoes={
                                        podeAlocar &&
                                        (terminado ? (
                                            <Badge cor="neutral">Turno encerrado</Badge>
                                        ) : (
                                            <Tooltip conteudo={rotuloAlocar}>
                                                <IconButton
                                                    aria-label={rotuloAlocar}
                                                    icone={<UserPlus aria-hidden className="size-5" />}
                                                    size="sm"
                                                    onClick={() => {
                                                        setTurnoAlvo(t)
                                                        setSelecionado([])
                                                        setTermo('')
                                                        setErro(null)
                                                        setConflito(null)
                                                    }}
                                                />
                                            </Tooltip>
                                        ))
                                    }
                                    detalhe={
                                        t.alocados.length > 0 ? (
                                            <ul className="flex flex-col gap-1">
                                                {t.alocados.map((a) => {
                                                    // Um rótulo só para os dois
                                                    // consumidores (C-04.3). O nome
                                                    // aparece ao lado, mas chega
                                                    // truncado quando é longo — a dica
                                                    // é onde ele cabe inteiro.
                                                    const rotulo = `Remover ${a.nome} do turno`
                                                    return (
                                                        <li
                                                            key={a.alocacaoId}
                                                            className="flex min-h-11 items-center justify-between gap-2 rounded-lg bg-surface-muted px-2 text-sm text-foreground"
                                                        >
                                                            <span className="flex min-w-0 flex-1 items-center gap-1.5">
                                                                <span className="truncate">{a.nome}</span>
                                                                <IconePapel role={a.role} />
                                                                {a.origem === 'inscricao_propria' && (
                                                                    <Badge cor="neutral">Inscrição própria</Badge>
                                                                )}
                                                            </span>
                                                            <Tooltip conteudo={rotulo} posicao="left">
                                                                <IconButton
                                                                    aria-label={rotulo}
                                                                    icone={<UserMinus aria-hidden className="size-4" />}
                                                                    size="sm"
                                                                    variant="ghost"
                                                                    onClick={() =>
                                                                        setARemover({
                                                                            alocacaoId: a.alocacaoId,
                                                                            nome: a.nome,
                                                                            turno: t
                                                                        })
                                                                    }
                                                                />
                                                            </Tooltip>
                                                        </li>
                                                    )
                                                })}
                                            </ul>
                                        ) : (
                                            <p className="text-sm text-neutral-500 dark:text-neutral-400">
                                                Ninguém escalado ainda.
                                            </p>
                                        )
                                    }
                                />
                            )
                        })}
                    </ul>
                </section>
            )}

            <Dialog
                open={turnoAlvo !== null}
                onOpenChange={(aberto) => !aberto && setTurnoAlvo(null)}
                titulo="Alocar pessoa"
                descricao={
                    turnoAlvo
                        ? `${formatarHora(turnoAlvo.inicio)} – ${formatarHora(turnoAlvo.fim)} · ${formatarData(turnoAlvo.inicio)}`
                        : undefined
                }
                acoes={
                    <>
                        <Button
                            variant="secondary"
                            iconeInicio={<X className="size-4" />}
                            onClick={() => setTurnoAlvo(null)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            iconeInicio={<Check className="size-4" />}
                            loading={emAndamento}
                            disabled={!selecionado[0]}
                            onClick={alocar}
                        >
                            {conflito ? 'Alocar mesmo assim' : 'Alocar'}
                        </Button>
                    </>
                }
            >
                <div className="flex flex-col gap-4">
                    {erro && <Alert tom="danger" titulo={erro} />}
                    {conflito && (
                        <Alert tom="warning" titulo="Conflito de horário">
                            {conflito} Escolha outra pessoa ou confirme para escalar nos dois turnos.
                        </Alert>
                    )}

                    <Select
                        id="filtroHabilidade"
                        label="Habilidade"
                        placeholder="Todas as habilidades"
                        // Por nome: é o que a lista de pessoas traz, e o nome é único.
                        opcoes={habilidades.map((h) => ({ value: h.nome, label: h.nome }))}
                        value={habilidade ? [habilidade] : []}
                        onValueChange={filtrarPorHabilidade}
                    />

                    {disponiveis.length === 0 ? (
                        <Alert tom="info" titulo="Ninguém disponível">
                            {habilidade
                                ? 'Ninguém mais com esta habilidade pode ser alocado neste turno.'
                                : 'Todos que podem ser alocados já estão neste turno.'}
                        </Alert>
                    ) : (
                        <Combobox
                            // Trocar o turno ou o filtro recomeça a busca do zero.
                            key={`${turnoAlvo?.id}-${habilidade ?? ''}`}
                            id="pessoa"
                            label="Pessoa"
                            obrigatorio
                            placeholder="Digite o nome"
                            mensagemVazia="Ninguém encontrado com este nome."
                            opcoes={opcoes}
                            onBuscar={setTermo}
                            debounceMs={0}
                            rodapeLista={
                                encontrados.length > MAXIMO_OPCOES && (
                                    <p className="px-3 py-2 text-sm text-neutral-500">
                                        Mostrando {MAXIMO_OPCOES} de {encontrados.length}. Digite o nome para encontrar
                                        os demais.
                                    </p>
                                )
                            }
                            value={selecionado}
                            onValueChange={(valores) => {
                                setSelecionado(valores)
                                // O aviso vale para a pessoa escolhida, não para a próxima.
                                setConflito(null)
                                setErro(null)
                            }}
                        />
                    )}
                </div>
            </Dialog>

            <ConfirmacaoDialog
                open={aRemover !== null}
                onOpenChange={(aberto) => !aberto && setARemover(null)}
                titulo="Retirar da escala"
                rotuloConfirmar="Retirar"
                iconeConfirmar={<UserMinus className="size-4" />}
                carregando={emAndamento}
                onConfirmar={remover}
            >
                {aRemover && (
                    <p>
                        Retirar <strong>{aRemover.nome}</strong> do turno de {formatarData(aRemover.turno.inicio)}, das{' '}
                        {formatarHora(aRemover.turno.inicio)} às {formatarHora(aRemover.turno.fim)}? A pessoa será
                        avisada de que não precisa comparecer.
                    </p>
                )}
            </ConfirmacaoDialog>
        </>
    )
}

/** Limite de opções desenhadas: a lista pode ter centenas de pessoas. */
const MAXIMO_OPCOES = 50

const HORA = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
const DATA = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', timeZone: 'America/Sao_Paulo' })

function formatarHora(iso: string) {
    return HORA.format(new Date(iso))
}

function formatarData(iso: string) {
    return DATA.format(new Date(iso))
}
