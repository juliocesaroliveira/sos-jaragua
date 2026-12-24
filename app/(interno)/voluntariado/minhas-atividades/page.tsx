import type { Metadata } from 'next'
import Link from 'next/link'
import { Suspense } from 'react'
import { Alert } from '@/src/shared/ui/alert/alert'
import { Badge, COR_STATUS_ATIVIDADE, ROTULO_STATUS_ATIVIDADE } from '@/src/shared/ui/badge/badge'
import { SkeletonLista } from '@/src/shared/ui/skeleton/skeleton'
import { exigirRoles } from '@/src/shared/auth/sessao'
import { listarMinhasAtividades, type MinhaAtividade } from '@/src/modules/voluntariado/presentation/queries/atividades'
import { validarDesistencia } from '@/src/modules/voluntariado/domain/inscricao'
import { separarMinhasAtividades } from '@/src/modules/voluntariado/presentation/separar-minhas-atividades'
import { DesistirTurno } from './desistir-turno'

export const metadata: Metadata = {
    title: 'Minhas atividades — SOS Jaraguá'
}

/**
 * Área do voluntário (VOL-13, BRD §2). Um voluntário não tem acesso ao painel
 * interno, só aos próprios turnos — mas tem o mesmo shell de navegação que os
 * demais perfis, com os itens do seu perfil.
 *
 * A leitura depende de quem está autenticado, então o segmento não é
 * prerenderizável (DESIGN.md §7 — dados derivados de sessão nunca são cacheados).
 */
export const instant = false

export default function MinhasAtividadesPage() {
    return (
        <div className="flex flex-col gap-6">
            <header className="flex flex-col gap-1">
                <h1 className="text-3xl font-bold tracking-tight text-foreground md:text-4xl">Minhas atividades</h1>
                <p className="text-base text-neutral-500 dark:text-neutral-400">
                    Seus próximos turnos, do mais próximo ao mais distante.
                </p>
            </header>

            <Suspense fallback={<SkeletonLista linhas={3} altura="h-24" />}>
                <Lista />
            </Suspense>
        </div>
    )
}

async function Lista() {
    const ator = await exigirRoles(
        ['voluntario', 'membro_defesa_civil', 'coordenador', 'administrador'],
        '/voluntariado/minhas-atividades'
    )
    const atividades = await listarMinhasAtividades(ator.userId)

    const agora = new Date()
    const { proximos, historico } = separarMinhasAtividades(atividades, agora)

    return (
        <>
            {proximos.length === 0 ? (
                <Alert tom="info" titulo="Você não tem próximos turnos">
                    Escolha um turno em{' '}
                    <Link href="/voluntariado/atividades-abertas" className="font-medium underline underline-offset-4">
                        Atividades abertas
                    </Link>
                    . Se a coordenação escalar você, o turno aparece aqui e você recebe uma notificação.
                </Alert>
            ) : (
                <ListaDeTurnos turnos={proximos} agora={agora} />
            )}

            {historico.length > 0 && (
                <details className="flex flex-col gap-3">
                    <summary className="flex min-h-11 cursor-pointer items-center text-lg font-semibold text-foreground">
                        Histórico ({historico.length})
                    </summary>
                    <ListaDeTurnos turnos={historico} />
                </details>
            )}
        </>
    )
}

/** `agora` só nos próximos: é o que oferece a desistência, dentro do prazo. */
function ListaDeTurnos({ turnos, agora }: { turnos: MinhaAtividade[]; agora?: Date }) {
    return (
        <ul className="flex flex-col gap-3">
            {turnos.map((a) => (
                <li
                    key={a.alocacaoId}
                    className="flex flex-col gap-1 rounded-xl border border-border bg-surface p-4 shadow-sm"
                >
                    <div className="flex flex-wrap items-center gap-2">
                        <p className="text-lg font-semibold text-foreground">{a.titulo}</p>
                        <Badge cor={COR_STATUS_ATIVIDADE[a.statusAtividade]}>
                            {ROTULO_STATUS_ATIVIDADE[a.statusAtividade]}
                        </Badge>
                    </div>
                    <p className="text-base text-foreground">
                        {formatarDataCompleta(a.inicio)} · {formatarHora(a.inicio)} – {formatarHora(a.fim)}
                    </p>
                    <p className="text-sm text-neutral-500 dark:text-neutral-400">
                        {a.categoria} · {a.local}
                    </p>
                    {agora &&
                        a.statusAtividade === 'aberta' &&
                        validarDesistencia({ inicio: new Date(a.inicio), agora }).ok && (
                            <DesistirTurno
                                atividadeId={a.atividadeId}
                                alocacaoId={a.alocacaoId}
                                titulo={a.titulo}
                                horario={`${formatarDataCompleta(a.inicio)}, das ${formatarHora(a.inicio)} às ${formatarHora(a.fim)}`}
                            />
                        )}
                </li>
            ))}
        </ul>
    )
}

const HORA = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', timeZone: 'America/Sao_Paulo' })
const DATA_COMPLETA = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    timeZone: 'America/Sao_Paulo'
})

function formatarHora(iso: string) {
    return HORA.format(new Date(iso))
}

function formatarDataCompleta(iso: string) {
    return DATA_COMPLETA.format(new Date(iso))
}
