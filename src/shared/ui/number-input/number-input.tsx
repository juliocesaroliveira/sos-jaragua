'use client'

import { NumberInput as Ark } from '@ark-ui/react/number-input'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { useState, type Ref } from 'react'
import { flushSync } from 'react-dom'
import { ANEL_FOCO, cn } from '../cn'
import { Campo, bordaControle, idsCampo } from '../campo/campo'
import { Tooltip } from '../tooltip/tooltip'
import { paraCanonico, paraExibicao, pontoDecimalParaVirgula } from './valor-numerico'

/**
 * NumberInput sobre o primitivo Ark (DESIGN_SYSTEM.md §4.2). Usado nas
 * quantidades de estoque — decimais (kg/litro) e nunca negativas.
 *
 * O campo exibe pt-BR (`1.500`, `2,5`), mas `value`, `defaultValue` e
 * `onValueChange` usam o texto canônico (`1500`, `2.5`), seguro para `Number()`.
 * O texto em digitação fica aqui dentro (ver `valor-numerico.ts`).
 */
export interface NumberInputProps {
    id: string
    label: string
    apoio?: string
    erro?: string
    obrigatorio?: boolean
    name?: string
    /** Canônico: ponto decimal, sem separador de milhar. */
    value?: string
    /** Canônico, como `value`. */
    defaultValue?: string
    /** Recebe o valor canônico; `''` quando vazio ou ilegível. */
    onValueChange?: (valor: string) => void
    min?: number
    max?: number
    step?: number
    /** Casas decimais exibidas; `3` acompanha a precisão de `saldo_estoque`. */
    casasDecimais?: number
    disabled?: boolean
    /** Alvo do foco quando o envio é bloqueado (FR-011) — recebe `field.ref` do `Controller`. */
    ref?: Ref<HTMLInputElement>
}

export function NumberInput({
    id,
    label,
    apoio,
    erro,
    obrigatorio,
    name,
    value,
    defaultValue,
    onValueChange,
    min = 0,
    max,
    step = 1,
    casasDecimais = 3,
    disabled,
    ref
}: NumberInputProps) {
    const ids = idsCampo(id, Boolean(erro), Boolean(apoio))

    const [texto, setTexto] = useState(() => paraExibicao(value ?? defaultValue, casasDecimais))
    // Só uma mudança vinda de fora (`reset`, carga em edição) reescreve o
    // texto; o eco da própria digitação não, senão "2," perderia a vírgula.
    const [valorAnterior, setValorAnterior] = useState(value)
    if (value !== valorAnterior) {
        setValorAnterior(value)
        if ((value ?? '') !== paraCanonico(texto)) setTexto(paraExibicao(value, casasDecimais))
    }

    function aoMudarTexto(novo: string) {
        setTexto(novo)
        onValueChange?.(paraCanonico(novo))
    }

    /**
     * Antes de o Ark reler o texto (ao sair do campo, nas setas e nos botões),
     * e não a cada tecla: `1.5` pode ser o começo de `1.500`. `flushSync` porque
     * o Ark trata o mesmo evento logo em seguida e precisa do texto já trocado.
     */
    function ajustarPontoDecimal() {
        const ajustado = casasDecimais > 0 ? pontoDecimalParaVirgula(texto) : texto
        if (ajustado !== texto) flushSync(() => aoMudarTexto(ajustado))
    }

    return (
        <Campo id={id} label={label} apoio={apoio} erro={erro} obrigatorio={obrigatorio}>
            <Ark.Root
                /*
                  Os ids dos dois gatilhos são **fixados de propósito** e
                  repetidos no `id` de cada botão abaixo.

                  Motivo: o `Tooltip` envolve os gatilhos com `asChild`, e a
                  fusão de props do Ark faz o último vencer para o `id` — o id
                  do tooltip sobrescreveria o que o primitivo gera. O
                  `number-input` localiza o botão pressionado por id para
                  observar seu `disabled` e interromper o auto-repetir ao
                  chegar no limite; sem o id certo, segurar o botão passaria do
                  máximo. Fixando dos dois lados, o vencedor da fusão é o valor
                  correto. O tooltip não se prejudica: ele acha o próprio
                  gatilho por atributo (`data-part`) quando o id não bate.
                */
                ids={{ input: id, incrementTrigger: `${id}-aumentar`, decrementTrigger: `${id}-diminuir` }}
                name={name}
                value={texto}
                onValueChange={(detalhe) => aoMudarTexto(detalhe.value)}
                min={min}
                max={max}
                step={step}
                disabled={disabled}
                locale="pt-BR"
                formatOptions={{ maximumFractionDigits: casasDecimais }}
                allowMouseWheel={false}
                className="flex"
            >
                <Ark.Control
                    onBlurCapture={ajustarPontoDecimal}
                    onPointerDownCapture={ajustarPontoDecimal}
                    onKeyDownCapture={(evento) => {
                        if (evento.key === 'ArrowUp' || evento.key === 'ArrowDown') ajustarPontoDecimal()
                    }}
                    className={cn(
                        'flex h-11 w-full items-stretch overflow-hidden rounded-lg border bg-surface',
                        bordaControle(Boolean(erro)),
                        'focus-within:ring-2 focus-within:ring-primary-500 dark:focus-within:ring-primary-400'
                    )}
                >
                    <Ark.Input
                        ref={ref}
                        aria-invalid={erro ? true : undefined}
                        aria-describedby={ids.describedBy}
                        className="w-full bg-transparent px-3 text-base text-foreground outline-none disabled:cursor-not-allowed disabled:opacity-50"
                    />
                    <div className="flex flex-col border-l border-border">
                        <Tooltip conteudo="Aumentar" posicao="right">
                            <Ark.IncrementTrigger
                                id={`${id}-aumentar`}
                                aria-label="Aumentar"
                                className={cn(
                                    'flex h-1/2 w-11 items-center justify-center text-neutral-500 hover:bg-surface-muted',
                                    ANEL_FOCO
                                )}
                            >
                                <ChevronUp aria-hidden className="size-4" />
                            </Ark.IncrementTrigger>
                        </Tooltip>
                        <Tooltip conteudo="Diminuir" posicao="right">
                            <Ark.DecrementTrigger
                                id={`${id}-diminuir`}
                                aria-label="Diminuir"
                                className={cn(
                                    'flex h-1/2 w-11 items-center justify-center border-t border-border text-neutral-500 hover:bg-surface-muted',
                                    ANEL_FOCO
                                )}
                            >
                                <ChevronDown aria-hidden className="size-4" />
                            </Ark.DecrementTrigger>
                        </Tooltip>
                    </div>
                </Ark.Control>
            </Ark.Root>
        </Campo>
    )
}
