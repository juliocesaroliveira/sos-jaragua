'use client'

import { useState, useTransition } from 'react'
import { Controller } from 'react-hook-form'
import { Megaphone, Send, X } from 'lucide-react'
import { z } from '@/src/shared/validacao/zod-ptbr'
import { aplicarErrosDoServidor, textoObrigatorio, useFormulario } from '@/src/shared/formulario'
import { Alert } from '@/src/shared/ui/alert/alert'
import { Button } from '@/src/shared/ui/button/button'
import { Dialog } from '@/src/shared/ui/dialog/dialog'
import { Formulario } from '@/src/shared/ui/formulario/formulario'
import { Input } from '@/src/shared/ui/input/input'
import { Select } from '@/src/shared/ui/select/select'
import { Textarea } from '@/src/shared/ui/textarea/textarea'
import { avisar } from '@/src/shared/ui/toast/toast'
import type { PublicoConvocacao } from '@/src/modules/voluntariado/presentation/queries/candidaturas'
import type { Lookup } from '@/src/modules/voluntariado/presentation/queries/lookups'
import { enviarBroadcast } from '@/src/modules/notificacoes/presentation/actions/notificacoes'
import { LIMITE_MENSAGEM_CONVOCACAO, LIMITE_TITULO_CONVOCACAO } from '@/src/modules/notificacoes/domain/convocacao'
import { LIMITE_MENSAGEM_WHATSAPP, parametrosDoModelo } from '@/src/modules/notificacoes/domain/whatsapp'

/**
 * Broadcast de Urgência (BRD §6, NOT-05).
 *
 * A confirmação é obrigatória e mostra o alcance: é o único ponto do sistema
 * que dispara mensagem para toda a base de voluntários de uma vez, e um envio
 * acidental não tem desfazer.
 */
const esquema = z.object({
    titulo: textoObrigatorio('Informe o título da convocação.').max(
        LIMITE_TITULO_CONVOCACAO,
        `Use no máximo ${LIMITE_TITULO_CONVOCACAO} caracteres.`
    ),
    mensagem: textoObrigatorio('Escreva a mensagem da convocação.').max(
        LIMITE_MENSAGEM_CONVOCACAO,
        `Use no máximo ${LIMITE_MENSAGEM_CONVOCACAO} caracteres.`
    ),
    habilidadeId: z.string().optional()
})

/** Campos que este formulário conhece — usado ao distribuir a recusa do servidor (FR-012). */
const CAMPOS = Object.keys(esquema.shape)

type DadosFormulario = z.infer<typeof esquema>

const VALORES_INICIAIS: DadosFormulario = { titulo: '', mensagem: '', habilidadeId: undefined }

export function ConvocacaoForm({ habilidades, publico }: { habilidades: Lookup[]; publico: PublicoConvocacao }) {
    const [enviando, iniciarTransicao] = useTransition()

    const [confirmando, setConfirmando] = useState(false)
    const [erro, setErro] = useState<string | null>(null)

    const {
        control,
        register,
        handleSubmit,
        getValues,
        setError,
        reset,
        watch,
        formState: { errors }
    } = useFormulario(esquema, { defaultValues: VALORES_INICIAIS })

    const habilidadeEscolhida = habilidades.find((h) => h.id === watch('habilidadeId'))
    const alcanceDe = (habilidadeId: string) => publico.porHabilidade[habilidadeId] ?? 0
    const alcance = habilidadeEscolhida ? alcanceDe(habilidadeEscolhida.id) : publico.total

    // O WhatsApp leva a mensagem numa variável de modelo de tamanho limitado
    // (024, research D7). O corte nunca é silencioso: o aviso aparece antes do
    // envio, e e-mail e sino levam o texto inteiro.
    const mensagemAtual = watch('mensagem')
    const encurtadaNoWhatsapp = parametrosDoModelo('', mensagemAtual).encurtada

    /**
     * Submeter o formulário **valida e abre a confirmação** — nunca dispara a
     * convocação direto. O envio real só acontece no botão do diálogo.
     *
     * Antes, o botão de envio ficava `disabled` enquanto título ou mensagem
     * estivessem vazios. Botão desabilitado não diz o que falta; agora o envio é
     * bloqueado com a mensagem sob o campo que precisa ser preenchido.
     */
    function confirmar() {
        setErro(null)
        if (alcance === 0) {
            setErro(
                habilidadeEscolhida
                    ? `Nenhum voluntário aprovado tem a habilidade "${habilidadeEscolhida.nome}".`
                    : 'Ainda não há voluntários aprovados para convocar.'
            )
            return
        }
        setConfirmando(true)
    }

    function enviar() {
        const dados = getValues()
        setErro(null)
        iniciarTransicao(async () => {
            const resultado = await enviarBroadcast({
                titulo: dados.titulo,
                mensagem: dados.mensagem,
                habilidadeId: dados.habilidadeId ?? null
            })

            if (!resultado.ok) {
                const { mensagemGeral } = aplicarErrosDoServidor({
                    erro: resultado.erro,
                    camposConhecidos: CAMPOS,
                    definirErro: (campo, msg) => setError(campo as keyof DadosFormulario, { message: msg })
                })
                setErro(mensagemGeral)
                setConfirmando(false)
                return
            }

            const { destinatarios: total, whatsapp } = resultado.valor
            avisar.sucesso('Convocação enviada', resumoDoEnvio(total, whatsapp))
            reset(VALORES_INICIAIS)
            setConfirmando(false)
        })
    }

    return (
        <Formulario onSubmit={handleSubmit(confirmar)} className="flex max-w-2xl flex-col gap-6">
            {erro && <Alert tom="danger" titulo={erro} />}

            <Alert tom="warning" titulo="Esta mensagem vai para muitos voluntários de uma vez">
                Use para convocação de urgência. Todos os destinatários recebem no sino e por e-mail; quem ativou o
                WhatsApp recebe também por lá.
            </Alert>

            <Input
                id="titulo"
                label="Título"
                obrigatorio
                apoio={`Aparece como assunto do e-mail e título da notificação. Até ${LIMITE_TITULO_CONVOCACAO} caracteres.`}
                erro={errors.titulo?.message}
                {...register('titulo')}
            />

            <Textarea
                id="mensagem"
                label="Mensagem"
                obrigatorio
                rows={6}
                apoio={`${mensagemAtual.length}/${LIMITE_MENSAGEM_CONVOCACAO} caracteres. Acima de ${LIMITE_MENSAGEM_WHATSAPP}, o WhatsApp encurta.`}
                erro={errors.mensagem?.message}
                {...register('mensagem')}
            />

            {encurtadaNoWhatsapp && (
                <Alert tom="warning" titulo="No WhatsApp, a convocação vai encurtada">
                    Passa de {LIMITE_MENSAGEM_WHATSAPP} caracteres: o WhatsApp leva os primeiros ~680, seguidos de um
                    botão para o texto completo. E-mail e sino levam o texto inteiro.
                </Alert>
            )}

            <Controller
                control={control}
                name="habilidadeId"
                render={({ field }) => (
                    <Select
                        ref={field.ref}
                        id="habilidadeId"
                        label="Filtrar por habilidade"
                        placeholder={`Todos os voluntários aprovados (${publico.total})`}
                        apoio="Sem filtro, a convocação vai para toda a base aprovada."
                        opcoes={habilidades.map((h) => ({ value: h.id, label: `${h.nome} (${alcanceDe(h.id)})` }))}
                        value={field.value ? [field.value] : []}
                        onValueChange={(v) => field.onChange(v[0])}
                        erro={errors.habilidadeId?.message}
                    />
                )}
            />

            <div className="flex justify-end">
                <Button
                    type="submit"
                    size="lg"
                    variant="danger"
                    iconeInicio={<Megaphone aria-hidden className="size-5" />}
                >
                    Enviar convocação
                </Button>
            </div>

            <Dialog
                open={confirmando}
                onOpenChange={setConfirmando}
                titulo="Confirmar convocação"
                descricao={descreverAlcance(alcance, habilidadeEscolhida?.nome)}
                acoes={
                    <>
                        <Button
                            variant="secondary"
                            iconeInicio={<X className="size-4" />}
                            onClick={() => setConfirmando(false)}
                        >
                            Cancelar
                        </Button>
                        <Button
                            variant="danger"
                            iconeInicio={<Send className="size-4" />}
                            loading={enviando}
                            onClick={enviar}
                        >
                            Enviar agora
                        </Button>
                    </>
                }
            >
                <div className="flex flex-col gap-2">
                    <p className="text-base font-semibold text-foreground">{watch('titulo')}</p>
                    <p className="text-base whitespace-pre-wrap text-neutral-600 dark:text-neutral-300">
                        {watch('mensagem')}
                    </p>
                </div>
            </Dialog>
        </Formulario>
    )
}

function descreverAlcance(total: number, habilidade: string | undefined): string {
    if (habilidade) {
        const quem = total === 1 ? 'a 1 voluntário' : `a ${total} voluntários`
        return `Será enviada ${quem} com a habilidade "${habilidade}".`
    }
    return total === 1
        ? 'Será enviada ao único voluntário aprovado.'
        : `Será enviada a todos os ${total} voluntários aprovados.`
}

function resumoDoEnvio(total: number, whatsapp: { elegiveis: number; naoAlcancaveis: number }): string {
    const base = total === 1 ? '1 voluntário foi notificado' : `${total} voluntários foram notificados`
    const pelo = whatsapp.elegiveis === 1 ? '1 também pelo WhatsApp' : `${whatsapp.elegiveis} também pelo WhatsApp`
    const sem =
        whatsapp.naoAlcancaveis === 0
            ? ''
            : whatsapp.naoAlcancaveis === 1
              ? '; 1 sem WhatsApp habilitado'
              : `; ${whatsapp.naoAlcancaveis} sem WhatsApp habilitado`
    return `${base} — ${pelo}${sem}.`
}
