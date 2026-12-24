import type { Role } from './roles'

/**
 * Única rota de navegação acessível sem sessão válida (DESIGN.md §6.2). Toda
 * rota fora desta é protegida por padrão — modelo *deny-by-default*: uma rota
 * nova sob `app/` nasce protegida, sem precisar de entrada explícita aqui.
 */
export const ROTA_PUBLICA = '/login'

/** Recuperação de senha: quem perdeu a senha não tem sessão para abrir estas telas. */
export const ROTA_RECUPERAR_SENHA = '/login/recuperar-senha'
export const ROTA_REDEFINIR_SENHA = '/login/redefinir-senha'

const ROTAS_PUBLICAS: readonly string[] = [ROTA_PUBLICA, ROTA_RECUPERAR_SENHA, ROTA_REDEFINIR_SENHA]

/** `true` para o login e as duas telas de recuperação de senha. Comparação exata. */
export function ehRotaPublica(pathname: string): boolean {
    return ROTAS_PUBLICAS.includes(pathname)
}

/**
 * Mapa rota → roles permitidas, espelhando a matriz de atores do BRD §2
 * (DESIGN.md §6.2). Os prefixos são os **paths públicos**: o route group
 * `(staff)` não aparece na URL.
 *
 * Aplica-se **depois** de confirmado que existe sessão válida — define quais
 * papéis, dentre os autenticados, podem acessar cada rota. Uma rota ausente
 * daqui exige apenas sessão válida (qualquer papel), não role específica.
 *
 * A ordem importa — o primeiro prefixo que casar decide. Rotas mais
 * específicas (`/estoque/descarte`) vêm antes das mais genéricas
 * (`/estoque`).
 */
export const REGRAS_DE_ROTA: ReadonlyArray<{ prefixo: string; roles: readonly Role[] }> = [
    // Estoque — descarte e receita de kit são restritos a coordenação
    { prefixo: '/estoque/descarte', roles: ['coordenador', 'administrador'] },
    { prefixo: '/estoque/kits', roles: ['coordenador', 'administrador'] },
    { prefixo: '/estoque', roles: ['membro_defesa_civil', 'coordenador', 'administrador'] },

    // Gestão de usuários/permissões
    { prefixo: '/admin', roles: ['administrador'] },

    // Convocação em massa — alcance grande demais para operação de campo
    { prefixo: '/convocacao', roles: ['coordenador', 'administrador'] },

    // Trilha de auditoria (023-central-relatorios, Clarification Q2): só o
    // administrador — quem é auditado não consulta a própria trilha. Precisa vir
    // **antes** de `/relatorios`, que a liberaria ao membro da Defesa Civil.
    // Não há regra para a API: o download compartilha `/api/relatorios/export`,
    // e o handler checa `podeAcessar` contra esta rota (research D3).
    { prefixo: '/relatorios/auditoria', roles: ['administrador'] },

    // Relatórios e exportações — atribuídos à Defesa Civil, não à coordenação.
    // A rota e sua API de download andam juntas: separá-las deixaria a tela
    // acessível com os botões em 403, ou os dados alcançáveis por URL direta
    // para quem já não pode abrir a tela.
    { prefixo: '/relatorios', roles: ['membro_defesa_civil', 'administrador'] },
    { prefixo: '/api/relatorios/export', roles: ['membro_defesa_civil', 'administrador'] },
    // Pacote de contingência (BR-CON-01): mesma atribuição da tela de
    // relatórios, de onde ele é gerado. Coordenação não tem acesso.
    { prefixo: '/api/contingencia/export', roles: ['membro_defesa_civil', 'administrador'] },

    // Triagem, atividades e dashboard
    { prefixo: '/cadastros-pendentes', roles: ['membro_defesa_civil', 'coordenador', 'administrador'] },
    { prefixo: '/voluntarios', roles: ['membro_defesa_civil', 'coordenador', 'administrador'] },
    // Cadastro de habilidades — mesma atribuição das demais telas de operação
    // interna (017-gestao-habilidades, FR-002).
    { prefixo: '/habilidades', roles: ['membro_defesa_civil', 'coordenador', 'administrador'] },
    { prefixo: '/atividades', roles: ['membro_defesa_civil', 'coordenador', 'administrador'] },
    { prefixo: '/dashboard', roles: ['membro_defesa_civil', 'coordenador', 'administrador'] },
    // Variáveis da crise: atribuídas à Defesa Civil, não à coordenação. As
    // Server Actions da tela (`logistica.ts`) derivam desta regra — separá-las
    // deixaria a coordenação alterando os números sem poder abrir a tela.
    { prefixo: '/crise', roles: ['membro_defesa_civil', 'administrador'] },

    // Área do voluntário
    // Vitrine de turnos com inscrição própria — todos menos o usuário comum
    // (018-inscricao-atividades, FR-001/FR-002).
    {
        prefixo: '/voluntariado/atividades-abertas',
        roles: ['voluntario', 'membro_defesa_civil', 'coordenador', 'administrador']
    },
    {
        prefixo: '/voluntariado/minhas-atividades',
        roles: ['voluntario', 'membro_defesa_civil', 'coordenador', 'administrador']
    }
]

/** Roles exigidas para `pathname`, ou `null` se basta sessão válida (sem role específica). */
export function rolesExigidas(pathname: string): readonly Role[] | null {
    const regra = REGRAS_DE_ROTA.find((r) => pathname === r.prefixo || pathname.startsWith(`${r.prefixo}/`))
    return regra?.roles ?? null
}

export function podeAcessar(pathname: string, role: Role | undefined): boolean {
    const exigidas = rolesExigidas(pathname)
    if (!exigidas) return true
    return role !== undefined && exigidas.includes(role)
}

/**
 * Destino padrão de quem acabou de autenticar, ou de quem já logado acessa
 * `/login` (FR-003), quando não há `?redirecionar=` explícito a honrar.
 *
 * É a home — e **uma só para todos os papéis**, de propósito. Ela monta os
 * cards de acesso rápido a partir do perfil da sessão, então já entrega a cada
 * pessoa o destino certo sem que ninguém precise decidir isso antes.
 *
 * Substituiu um `areaPadraoPorRole(role)` que devolvia `/dashboard` para staff,
 * `/voluntariado/minhas-atividades` para voluntário e `/voluntariado/candidatura`
 * para usuário. Um destino por papel só funciona enquanto **todo** ponto de
 * redirecionamento souber a role — e o formulário de login, que roda no cliente
 * antes de a sessão existir, não sabe. Era exatamente aí que `usuario` e
 * `voluntario` caíam em `/dashboard` e batiam em `/sem-permissao`.
 */
export const AREA_PADRAO = '/'

/**
 * Destino do botão de retorno na página de endereço não encontrado
 * (specs/003-not-found-page).
 *
 * Duas saídas porque são dois públicos: quem tem sessão volta para a home, que
 * é ciente do perfil; quem não tem vai para a tela de entrada. Mandar o
 * visitante anônimo para `/` funcionaria por acidente — o `proxy.ts` o
 * redirecionaria —, mas com um salto a mais e dependendo do gate para corrigir
 * o destino. Um botão de saída que produz nova negativa é pior que nenhum.
 */
export function destinoDeRetorno(temSessao: boolean): string {
    return temSessao ? AREA_PADRAO : ROTA_PUBLICA
}

/**
 * Destino após o login a partir de `?redirecionar=`, que qualquer pessoa pode
 * escrever num link. Só caminho interno é honrado; o resto cai na home. Sem
 * isto, um link para o nosso `/login` entregaria quem acabou de entrar a outro
 * site.
 *
 * A checagem é sobre a URL **já resolvida**: o navegador trata `/\` como `//`
 * e ignora tab e quebra de linha, então comparar só o texto deixaria brecha.
 */
export function destinoPosLogin(redirecionar: string | null): string {
    if (!redirecionar?.startsWith('/')) return AREA_PADRAO
    const base = 'http://interno.invalid'
    try {
        const url = new URL(redirecionar, base)
        // `/.//site` resolve na mesma origem, mas vira o caminho `//site`.
        if (url.origin !== base || url.pathname.startsWith('//')) return AREA_PADRAO
        return url.pathname + url.search + url.hash
    } catch {
        return AREA_PADRAO
    }
}
