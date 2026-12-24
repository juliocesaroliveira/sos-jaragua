import 'server-only'
import { and, eq, gte, inArray } from 'drizzle-orm'
import { db } from '@/src/shared/db/postgres'
import type { Role } from '@/src/shared/auth/roles'
import { user } from '@/db/schema/identidade'
import { notificacao } from '@/db/schema/notificacoes'
import {
    limiarCadastrosPendentes,
    limiarDeficitPercentual,
    limiarEstoqueMinimoGlobal
} from '@/src/shared/config/limiares-alerta'
import { itensCriticos, type UnidadeMedida } from '@/src/modules/estoque/domain'
import { notificacaoService } from '../../infrastructure'
import { kitsAcimaDoLimiar, mensagemDeficit, type KitComDemanda } from '../../domain/mensagem-deficit'
import { mensagemEstoqueCritico } from '../../domain/mensagem-estoque-critico'
import { aindaNaoAlertados } from '../../domain/repeticao-alerta'
import type { EventoNotificacao } from '../ports/notificacao-service'

/**
 * Alertas para coordenadores (BRD §6, NOT-08). Os limiares vêm de
 * `src/shared/config/limiares-alerta.ts`.
 *
 * Avaliados **depois das escritas que podem disparar a condição** (via
 * `after()`, em `presentation/alertas.ts`), com o cron diário como rede de
 * segurança (DESIGN.md §12). Antes eram avaliados a cada render do painel e da
 * fila — várias consultas e, às vezes, INSERTs por página aberta, mesmo sem
 * nada ter mudado.
 *
 * Idempotência: uma notificação por "condição ativa", que nos alertas de estoque
 * e de déficit é **cada item ou kit** (`domain/repeticao-alerta.ts`). A mesma
 * condição só volta a avisar depois de `JANELA_REEMISSAO_HORAS`.
 */
const JANELA_REEMISSAO_HORAS = 12

const ROLES_GESTAO: readonly Role[] = ['coordenador', 'administrador']
/** O déficit também vai para a Defesa Civil, dona dos números da crise (BRD §6). */
const ROLES_DEFICIT: readonly Role[] = ['membro_defesa_civil', ...ROLES_GESTAO]

async function ativosComPapel(roles: readonly Role[]): Promise<string[]> {
    const linhas = await db
        .select({ id: user.id })
        .from(user)
        .where(and(inArray(user.role, [...roles]), eq(user.ativo, true)))
    return linhas.map((l) => l.id)
}

/** Contextos dos alertas deste tipo emitidos dentro da janela de reemissão. */
async function alertasRecentes(evento: EventoNotificacao, destinatarios: string[]) {
    const desde = new Date(Date.now() - JANELA_REEMISSAO_HORAS * 60 * 60 * 1000)
    const linhas = await db
        // Um alerta vira uma linha por destinatário, todas com o mesmo contexto.
        .selectDistinct({ contexto: notificacao.contexto })
        .from(notificacao)
        .where(
            and(
                eq(notificacao.tipo, evento),
                inArray(notificacao.destinatarioUserId, destinatarios),
                gte(notificacao.criadoEm, desde)
            )
        )
    return linhas.map((l) => l.contexto)
}

async function emitir(
    evento: EventoNotificacao,
    destinatarios: string[],
    alerta: { titulo: string; mensagem: string; contexto: Record<string, unknown> }
) {
    await notificacaoService.enviarEmLote(
        destinatarios.map((userId) => ({
            evento,
            destinatarioUserId: userId,
            ...alerta,
            // Alertas da gestão são "Plataforma (Alerta)" no BRD §6 —
            // mandá-los por e-mail a cada 12h seria ruído.
            canais: ['plataforma' as const]
        }))
    )
}

/** "Existem X cadastros de voluntários aguardando aprovação." */
export async function avaliarCadastrosAcumulados(pendentes: number): Promise<void> {
    const limiar = limiarCadastrosPendentes()
    if (pendentes < limiar) return

    const destinatarios = await ativosComPapel(ROLES_GESTAO)
    if (destinatarios.length === 0) return
    if ((await alertasRecentes('cadastros_acumulados', destinatarios)).length > 0) return

    await emitir('cadastros_acumulados', destinatarios, {
        titulo: 'Cadastros aguardando triagem',
        mensagem: `Existem ${pendentes} cadastros de voluntários aguardando aprovação.`,
        contexto: { pendentes, limiar }
    })
}

/** "A capacidade de montagem de [Kit] está X% abaixo da demanda." */
export async function avaliarDeficitAtendimento(kits: KitComDemanda[]): Promise<void> {
    const emDeficit = kitsAcimaDoLimiar(kits, limiarDeficitPercentual())
    if (emDeficit.length === 0) return

    const destinatarios = await ativosComPapel(ROLES_DEFICIT)
    if (destinatarios.length === 0) return

    const recentes = await alertasRecentes('deficit_atendimento', destinatarios)
    const alerta = mensagemDeficit(aindaNaoAlertados(emDeficit, recentes, 'kits'))
    if (alerta) await emitir('deficit_atendimento', destinatarios, alerta)
}

/**
 * "O item [Nome] atingiu o estoque mínimo de segurança."
 *
 * O mínimo é **por item** (`item.estoque_minimo`), com o padrão global
 * `ALERTA_ESTOQUE_MINIMO` para os itens sem mínimo próprio (feature 020, Q3).
 * Esta função só compõe regras puras, com teste unitário: `itensCriticos` →
 * `aindaNaoAlertados` → `mensagemEstoqueCritico`.
 */
export async function avaliarEstoqueCritico(
    itens: { id: string; nome: string; saldo: number; estoqueMinimo: number | null; unidadeMedida: UnidadeMedida }[]
): Promise<void> {
    const criticos = itensCriticos(itens, limiarEstoqueMinimoGlobal())
    if (criticos.length === 0) return

    const destinatarios = await ativosComPapel(ROLES_GESTAO)
    if (destinatarios.length === 0) return

    const recentes = await alertasRecentes('estoque_critico', destinatarios)
    const alerta = mensagemEstoqueCritico(aindaNaoAlertados(criticos, recentes, 'itens'))
    if (alerta) await emitir('estoque_critico', destinatarios, alerta)
}
