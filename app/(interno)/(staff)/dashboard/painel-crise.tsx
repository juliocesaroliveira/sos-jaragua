import Link from 'next/link'
import { Boxes, House, PackagePlus, TriangleAlert, Users } from 'lucide-react'
import { Alert } from '@/src/shared/ui/alert/alert'
import { Badge } from '@/src/shared/ui/badge/badge'
import { Progress } from '@/src/shared/ui/progress/progress'
import { StatCard } from '@/src/shared/ui/stat-card/stat-card'
import {
    comDemanda,
    type FaltaDeItem,
    type Projecao
} from '@/src/modules/logistica/application/use-cases/projetar-demanda'
import { ABREVIACAO_UNIDADE } from '@/src/modules/estoque/domain/item'
import { formatarQuantidade } from '@/src/modules/estoque/domain/quantidade'
import { ROTULO_BASE_DEMANDA } from '@/src/modules/logistica/domain/projecao'

/**
 * Painel de crise (BR-INT-02, LOG-06).
 *
 * Server Component: os indicadores são derivados de dados já cacheados sob
 * `dashboard:kits`, e não há interação — enviar isso ao cliente só adicionaria
 * JavaScript sem benefício.
 */
/**
 * `podeEditarCrise` chega decidido do servidor: `/crise` pertence à Defesa
 * Civil, mas o painel é visível a toda a staff. Sem esta checagem, o
 * coordenador veria atalhos para uma tela que lhe devolveria `/sem-permissao`.
 */
export function PainelCrise({ projecao, podeEditarCrise }: { projecao: Projecao; podeEditarCrise: boolean }) {
    const { crise, criseAtualizadaEm, kits, kitsEmDeficit, piorKit, itensDisputados, faltaDesabrigados } = projecao

    const semCrise = criseAtualizadaEm === null
    const comMetrica = comDemanda(kits)
    // Sem demanda conhecida, "0 em falta" em verde afirmaria o que não se sabe.
    const semDemanda = semCrise || comMetrica.length === 0

    return (
        <div className="flex flex-col gap-6">
            {semCrise && (
                <Alert
                    tom="info"
                    titulo="Os números da crise ainda não foram informados"
                    acao={
                        podeEditarCrise ? (
                            <Link
                                href="/crise"
                                className="inline-flex h-11 items-center rounded-lg border border-border px-4 text-base font-medium text-foreground hover:bg-surface-muted"
                            >
                                Informar agora
                            </Link>
                        ) : undefined
                    }
                >
                    Sem o total de famílias e pessoas afetadas, a demanda de kits não pode ser projetada.
                </Alert>
            )}

            {faltaDesabrigados && (
                <Alert
                    tom="warning"
                    titulo="Falta o número de pessoas desabrigadas"
                    acao={
                        podeEditarCrise ? (
                            <Link
                                href="/crise"
                                className="inline-flex h-11 items-center rounded-lg border border-border px-4 text-base font-medium text-foreground hover:bg-surface-muted"
                            >
                                Informar agora
                            </Link>
                        ) : undefined
                    }
                >
                    Os kits por pessoa desabrigada estão usando o total de pessoas afetadas, o que aumenta a demanda.
                </Alert>
            )}

            {/* Sem total entre kits: a sobra de um tipo não cobre a falta de outro. */}
            <div className="grid gap-4 sm:grid-cols-2">
                <StatCard
                    label="Tipos de kit em falta"
                    valor={semDemanda ? '—' : kitsEmDeficit}
                    unidade={semDemanda ? undefined : `de ${comMetrica.length}`}
                    tom={semDemanda ? 'neutral' : kitsEmDeficit > 0 ? 'danger' : 'success'}
                    apoio={
                        semDemanda
                            ? 'Demanda ainda não informada'
                            : 'Kits cuja capacidade não cobre a demanda projetada'
                    }
                    icone={<Boxes aria-hidden className="size-6" />}
                />
                <StatCard
                    label="Situação mais crítica"
                    valor={piorKit?.nome ?? (semDemanda ? '—' : 'Nenhuma')}
                    tom={piorKit ? 'danger' : 'neutral'}
                    apoio={
                        piorKit
                            ? `Dá para montar ${piorKit.possiveis} de ${piorKit.necessarios} necessários${piorKit.gargalo ? `. Limitado por ${piorKit.gargalo}` : ''}`
                            : semDemanda
                              ? 'Demanda ainda não informada'
                              : 'Nenhum kit em falta com os números atuais'
                    }
                    icone={<TriangleAlert aria-hidden className="size-6" />}
                >
                    {piorKit && piorKit.percentualAtendido !== null && (
                        <Progress
                            label="Cobertura da demanda"
                            value={piorKit.percentualAtendido}
                            tom={corDaCobertura(piorKit.percentualAtendido)}
                        />
                    )}
                    {piorKit?.faltas[0] && <LinkEntrada falta={piorKit.faltas[0]} />}
                </StatCard>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
                <StatCard
                    label="Famílias afetadas"
                    valor={crise.totalFamiliasAfetadas}
                    apoio={criseAtualizadaEm ? `Atualizado em ${formatarDataHora(criseAtualizadaEm)}` : 'Não informado'}
                    icone={<Users aria-hidden className="size-6" />}
                />
                <StatCard
                    label="Pessoas afetadas"
                    valor={crise.totalPessoasAfetadas}
                    apoio={criseAtualizadaEm ? `Atualizado em ${formatarDataHora(criseAtualizadaEm)}` : 'Não informado'}
                    icone={<Users aria-hidden className="size-6" />}
                />
                <StatCard
                    label="Pessoas desabrigadas"
                    valor={crise.totalPessoasDesabrigadas ?? '—'}
                    apoio={
                        crise.totalPessoasDesabrigadas !== null && criseAtualizadaEm
                            ? `Atualizado em ${formatarDataHora(criseAtualizadaEm)}`
                            : 'Não informado'
                    }
                    icone={<House aria-hidden className="size-6" />}
                />
            </div>

            <section className="flex flex-col gap-3">
                <h2 className="text-2xl font-semibold tracking-tight text-foreground">Projeção por kit</h2>

                {itensDisputados.length > 0 && (
                    <p className="text-sm text-neutral-500 dark:text-neutral-400">
                        A capacidade de cada kit considera o estoque inteiro. Kits diferentes disputam o mesmo saldo de:{' '}
                        <span className="text-foreground">{itensDisputados.join(', ')}</span>.
                    </p>
                )}

                {kits.length === 0 ? (
                    <Alert tom="info" titulo="Nenhum kit cadastrado">
                        Cadastre kits e suas receitas para acompanhar demanda e capacidade.
                    </Alert>
                ) : (
                    <ul className="grid gap-3 lg:grid-cols-2">
                        {kits.map((kit) => (
                            <li
                                key={kit.kitId}
                                className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4 shadow-sm"
                            >
                                <div className="flex flex-wrap items-center gap-2">
                                    <p className="text-lg font-semibold text-foreground">{kit.nome}</p>
                                    {!kit.ativo && <Badge cor="neutral">Inativo</Badge>}
                                    {kit.deficit && <Badge cor="danger">Déficit</Badge>}
                                    {kit.baseDemanda === null && <Badge cor="warning">Sem métrica</Badge>}
                                </div>

                                {kit.baseDemanda !== null && (
                                    <p className="text-sm text-neutral-500 dark:text-neutral-400">
                                        {ROTULO_BASE_DEMANDA[kit.baseDemanda]} · {kit.proporcao} por unidade
                                    </p>
                                )}

                                <dl className="flex gap-6">
                                    <div>
                                        <dt className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">
                                            Necessários
                                        </dt>
                                        <dd className="text-2xl font-bold text-foreground">{kit.necessarios}</dd>
                                    </div>
                                    <div>
                                        <dt className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">
                                            Possíveis
                                        </dt>
                                        <dd
                                            className={
                                                kit.deficit
                                                    ? 'text-2xl font-bold text-danger-700 dark:text-danger-400'
                                                    : 'text-2xl font-bold text-foreground'
                                            }
                                        >
                                            {kit.possiveis}
                                        </dd>
                                    </div>
                                </dl>

                                {!kit.temReceita ? (
                                    <p className="text-sm text-warning-700 dark:text-warning-400">
                                        Sem receita — não é montável.
                                    </p>
                                ) : kit.faltas.length > 0 ? (
                                    <div>
                                        <p className="text-sm text-neutral-500 dark:text-neutral-400">
                                            Falta para cobrir a demanda:
                                        </p>
                                        <ul>
                                            {kit.faltas.map((falta) => (
                                                <li key={falta.itemId}>
                                                    <LinkEntrada falta={falta} />
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                ) : (
                                    kit.gargalo && (
                                        <p className="text-sm text-neutral-500 dark:text-neutral-400">
                                            Limitado por <span className="text-foreground">{kit.gargalo}</span>
                                        </p>
                                    )
                                )}

                                {kit.percentualAtendido !== null && (
                                    <Progress
                                        label="Cobertura"
                                        value={kit.percentualAtendido}
                                        tom={corDaCobertura(kit.percentualAtendido)}
                                    />
                                )}
                            </li>
                        ))}
                    </ul>
                )}

                {comMetrica.length === 0 && kits.length > 0 && (
                    <Alert tom="warning" titulo="Nenhum kit tem métrica de demanda configurada">
                        Sem métrica, o painel não sabe quantos kits são necessários.{' '}
                        {podeEditarCrise ? (
                            <>
                                Configure em{' '}
                                <Link href="/crise" className="underline">
                                    Variáveis da crise
                                </Link>
                                .
                            </>
                        ) : (
                            'A configuração é feita pela Defesa Civil, em Variáveis da crise.'
                        )}
                    </Alert>
                )}
            </section>
        </div>
    )
}

/** O item em falta leva à entrada já preenchida: todo papel que vê o painel pode registrá-la. */
function LinkEntrada({ falta }: { falta: FaltaDeItem }) {
    return (
        <Link
            href={`/estoque/entrada?item=${falta.itemId}`}
            className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-foreground underline underline-offset-4"
        >
            <PackagePlus aria-hidden className="size-4 shrink-0" />
            <span>
                <span className="sr-only">Registrar entrada de </span>
                {falta.nome}: {falta.falta === 1 ? 'falta' : 'faltam'} {formatarQuantidade(falta.falta)}{' '}
                {ABREVIACAO_UNIDADE[falta.unidadeMedida]}
            </span>
        </Link>
    )
}

/** Verde cobre a demanda, âmbar chega perto, vermelho está longe (§3). */
function corDaCobertura(percentual: number): 'success' | 'warning' | 'danger' {
    if (percentual >= 100) return 'success'
    if (percentual >= 50) return 'warning'
    return 'danger'
}

const DATA_HORA = new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'America/Sao_Paulo'
})

function formatarDataHora(iso: string) {
    return DATA_HORA.format(new Date(iso))
}
