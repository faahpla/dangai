import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AudioLines, Merge, PenLine, Plus, RotateCcw, Scissors, SlidersHorizontal } from 'lucide-react'
import { activeWordIndex, VIDEO_FPS, type CaptionBlock, type RegrasDaLegenda } from '@shared/contract'
import { useProject, formatTimecode } from '@/store/project'
import { botaoDaBarra, Divisoria } from './barra'
import { Interruptor } from './painel'

/**
 * O editor de legendas, no jeito do LegendAI dele.
 *
 * (2.30) O TEXTO CORRIDO: cada legenda e uma ficha, na ordem em que e dita, e o
 * video inteiro cabe na tela. Era uma lista com uma palavra por linha: 140 linhas,
 * quase todas vazias, para achar uma.
 *
 *   - clicar escolhe a legenda e leva a agulha ate ela
 *   - clicar de novo (ou Editar) abre o texto; Enter confirma, Esc desiste
 *   - o "+" entre duas junta; o risco entre duas palavras divide
 *   - Shift+clique escolhe um pedaco inteiro, Ctrl+clique uma a uma
 *
 * Os tempos nunca sao inventados: juntar usa o inicio da primeira e o fim da
 * ultima, dividir usa o instante real da palavra que abre a nova.
 */
export function CaptionEditor() {
  const captions = useProject((s) => s.captions)
  const captionsEdited = useProject((s) => s.captionsEdited)
  const ligada = useProject((s) => s.captionsEnabled)
  const alternar = useProject((s) => s.toggleCaptions)
  const alinhado = useProject((s) => s.transcript?.alinhado === true && s.transcript.noSom === true)
  const temPalavras = useProject((s) => (s.transcript?.words.length ?? 0) > 0)
  const busy = useProject((s) => s.busy)
  const mergeCaptions = useProject((s) => s.mergeCaptions)
  const splitCaption = useProject((s) => s.splitCaption)
  const editCaptionText = useProject((s) => s.editCaptionText)
  const resetCaptions = useProject((s) => s.resetCaptions)
  const ressincronizar = useProject((s) => s.ressincronizarLegendas)
  // So o indice, e nao a agulha: com 1.500 legendas (Long Form) a lista se refaria a cada quadro.
  const noAr = useProject((s) => {
    const q = Math.round(s.playhead * VIDEO_FPS)
    return s.captions.findIndex((b) => q >= b.from && q < b.from + b.durationInFrames)
  })
  /** O primeiro quadro de cada bloco do video: a ficha que abre um bloco leva o numero dele. */
  const scenes = useProject((s) => s.plan?.scenes)
  const blocoQueAbre = useMemo(() => {
    const m = new Map<number, number>()
    let k = 0
    captions.forEach((c, i) => {
      let abriu: number | null = null
      while (scenes && k < scenes.length && Math.round(scenes[k]!.start * VIDEO_FPS) <= c.from + 1) abriu = ++k
      if (abriu !== null) m.set(i, abriu)
    })
    return m
  }, [captions, scenes])

  const [selected, setSelected] = useState<readonly number[]>([])
  const [editing, setEditing] = useState<number | null>(null)
  const [regrasAbertas, setRegrasAbertas] = useState(false)

  const ordered = [...selected].sort((a, b) => a - b)
  const contiguous = ordered.length >= 2 && ordered.at(-1)! - ordered[0]! + 1 === ordered.length
  const uma = ordered.length === 1 ? ordered[0]! : null
  const escolhida = uma !== null ? captions[uma] : undefined

  // O clique le a selecao de agora sem refazer as 1.500 fichas a cada escolha.
  const agora = useRef({ selected })
  agora.current = { selected }
  const clicar = useCallback((index: number, tecla: 'nenhuma' | 'ctrl' | 'shift') => {
    const atual = agora.current.selected
    if (tecla === 'ctrl') {
      setSelected(atual.includes(index) ? atual.filter((i) => i !== index) : [...atual, index])
      return
    }
    if (tecla === 'shift' && atual.length > 0) {
      const de = atual[atual.length - 1]!
      const [a, b] = de < index ? [de, index] : [index, de]
      setSelected(Array.from({ length: b - a + 1 }, (_, k) => a + k))
      return
    }
    if (atual.length === 1 && atual[0] === index) {
      setEditing(index)
      return
    }
    setSelected([index])
    setEditing(null)
    const s = useProject.getState()
    const c = s.captions[index]
    if (c) {
      s.setPlaying(false)
      s.setPlayhead(c.from / VIDEO_FPS)
    }
  }, [])

  // Juntar e dividir mudam os indices: a selecao antiga apontaria para legendas que nao existem mais.
  const juntar = useCallback(
    (indices: readonly number[]) => {
      if (indices.length < 2) return
      mergeCaptions([...indices])
      setSelected([indices[0]!])
      setEditing(null)
    },
    [mergeCaptions],
  )
  const juntarComAProxima = useCallback((index: number) => juntar([index, index + 1]), [juntar])
  const dividir = useCallback(
    (index: number, antesDaPalavra: number) => {
      splitCaption(index, antesDaPalavra)
      setSelected([index])
      setEditing(null)
    },
    [splitCaption],
  )

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (editing !== null) return
      if ((event.key === 'm' || event.key === 'M') && contiguous) {
        event.preventDefault()
        juntar(ordered)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (captions.length === 0) {
    return (
      <div className="grid flex-1 place-items-center rounded-lg bg-surface px-6 text-center text-[12px] leading-relaxed text-ink-3">
        Sem legendas ainda. Elas aparecem depois que a narração é transcrita —
        cole o roteiro para o texto sair exato.
      </div>
    )
  }

  return (
    <div className="enter flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex min-h-8 shrink-0 flex-wrap items-center gap-0.5">
        <Interruptor ligado={ligada} onChange={alternar} title="Queimar as legendas no vídeo, ou deixar sem">
          Legenda no vídeo
        </Interruptor>
        <Divisoria />
        {/* Em projeto novo ja sai sincronizado: aqui e para os antigos, ou para medir de novo. */}
        <button
          type="button"
          onClick={() => void ressincronizar()}
          disabled={!temPalavras || busy !== null}
          title="Leva blocos, legendas e sons para o começo da fala, onde a onda abre"
          aria-label={alinhado ? 'Sincronizada' : 'Sincronizar com a narração'}
          className={botaoDaBarra(alinhado ? 'normal' : 'ligado')}
        >
          <AudioLines size={14} strokeWidth={1.5} />
          {/* Pendente, o nome fica mesmo no modo so icone: e o que ele precisa ver. */}
          <span className={alinhado ? 'nome-do-botao' : ''}>{alinhado ? 'Sincronizada' : 'Sincronizar com a narração'}</span>
        </button>
        <button
          type="button"
          onClick={() => setRegrasAbertas((v) => !v)}
          aria-expanded={regrasAbertas}
          aria-label="Regras"
          title="Regras: palavras por legenda, tamanho da linha, duração"
          className={botaoDaBarra(regrasAbertas ? 'aberto' : 'normal')}
        >
          <SlidersHorizontal size={14} strokeWidth={1.5} />
          <span className="nome-do-botao">Regras</span>
        </button>
        {(captionsEdited || temPalavras) && (
          <button
            type="button"
            onClick={() => {
              resetCaptions()
              setSelected([])
              setEditing(null)
            }}
            aria-label="Refazer"
            title={
              captionsEdited
                ? 'Descarta as edições e refaz as legendas pelas regras'
                : 'Refaz as legendas pelas regras de hoje (um projeto antigo guarda a quebra de quando foi feito)'
            }
            className={botaoDaBarra()}
          >
            <RotateCcw size={14} strokeWidth={1.5} />
            <span className="nome-do-botao">Refazer</span>
          </button>
        )}

        {/* O que se faz com a escolhida: so aparece havendo uma. */}
        {(escolhida || contiguous) && (
          <>
            <Divisoria />
            {escolhida && uma !== null && (
              <>
                <button type="button" onClick={() => setEditing(uma)} title="Mudar o texto (ou clique de novo na legenda)" aria-label="Editar" className={botaoDaBarra()}>
                  <PenLine size={14} strokeWidth={1.5} />
                  <span className="nome-do-botao">Editar</span>
                </button>
                {uma < captions.length - 1 && (
                  <button type="button" onClick={() => juntarComAProxima(uma)} title="Juntar esta legenda com a próxima" aria-label="Juntar com a próxima" className={botaoDaBarra()}>
                    <Merge size={14} strokeWidth={1.5} />
                    <span className="nome-do-botao">Juntar com a próxima</span>
                  </button>
                )}
                {/* Aqui, e nao no meio do texto: la as legendas seguintes mudavam de lugar a cada escolha. */}
                {escolhida.words.length > 1 && (
                  <span className="flex min-w-0 items-center gap-1 pl-1.5 text-[12px] text-ink-3">
                    Dividir em
                    {escolhida.words.slice(1).map((w, k) => (
                      <button key={k} type="button" onClick={() => dividir(uma, k + 1)} title={`A partir de "${w.text}" vira outra legenda`} className="flex h-7 items-center gap-1 rounded-sm bg-elevated px-2 text-ink-2 hover:text-ink">
                        <Scissors size={11} strokeWidth={1.75} />
                        {w.text}
                      </button>
                    ))}
                  </span>
                )}
              </>
            )}
            {contiguous && (
              <button type="button" onClick={() => juntar(ordered)} title="Juntar as escolhidas numa só (M)" aria-label="Juntar" className={botaoDaBarra()}>
                <Merge size={14} strokeWidth={1.5} />
                <span className="nome-do-botao">Juntar</span> {ordered.length}
              </button>
            )}
          </>
        )}

        <span className="flex-1" />
        <span className="tnum text-[11px] text-ink-3">
          {escolhida
            ? `${formatTimecode(escolhida.from / VIDEO_FPS)} — ${formatTimecode((escolhida.from + escolhida.durationInFrames) / VIDEO_FPS)}`
            : `${captions.length} legendas`}
        </span>
      </div>

      <div className="flex min-h-0 flex-1 gap-3">
        <div
          className="flex min-h-0 min-w-0 flex-1 flex-wrap content-start items-center gap-y-1.5 overflow-y-auto rounded-lg bg-surface p-3"
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) setSelected([])
          }}
        >
          {captions.map((block, index) =>
            editing === index ? (
              <EdicaoDoTexto
                key={`${block.from}-${index}`}
                texto={block.words.map((w) => w.text).join(' ')}
                onConfirmar={(novo) => {
                  const texto = block.words.map((w) => w.text).join(' ')
                  if (novo.trim() && novo.trim() !== texto) editCaptionText(index, novo)
                  setEditing(null)
                }}
                onDividir={(novo, palavrasAntes) => {
                  const texto = block.words.map((w) => w.text).join(' ')
                  if (novo.trim() && novo.trim() !== texto) editCaptionText(index, novo)
                  dividir(index, palavrasAntes)
                }}
                onDesistir={() => setEditing(null)}
              />
            ) : (
              <Ficha
                key={`${block.from}-${index}`}
                block={block}
                index={index}
                abre={blocoQueAbre.get(index) ?? null}
                escolhida={selected.includes(index)}
                noAr={index === noAr}
                ultima={index === captions.length - 1}
                onClicar={clicar}
                onJuntar={juntarComAProxima}
              />
            ),
          )}
        </div>
        {regrasAbertas && <PainelDeRegras />}
      </div>
    </div>
  )
}

/** Fim de frase: depois dela, um respiro no texto corrido. */
const FIM_DE_FRASE = /[.!?…]["”)]*$/

/** Uma legenda no texto corrido, com o "+" que a junta com a proxima. */
const Ficha = memo(function Ficha({
  block,
  index,
  abre,
  escolhida,
  noAr,
  ultima,
  onClicar,
  onJuntar,
}: {
  block: CaptionBlock
  index: number
  /** O bloco do video que comeca aqui. */
  abre: number | null
  escolhida: boolean
  noAr: boolean
  ultima: boolean
  onClicar: (index: number, tecla: 'nenhuma' | 'ctrl' | 'shift') => void
  onJuntar: (index: number) => void
}) {
  const fimDeFrase = FIM_DE_FRASE.test(block.words.at(-1)?.text ?? '')
  return (
    <>
      {/* O numero do bloco anda colado na legenda que o abre: sozinho no fim da linha ele nao dizia nada. */}
      <span className="flex items-center">
      {abre !== null && (
        <span className="tnum mr-1 text-[9px] font-semibold text-ink-3" title={`O bloco ${abre} começa aqui`}>
          {abre}
        </span>
      )}
      <div
        role="button"
        aria-pressed={escolhida}
        // No CLIQUE, e nao no apertar: abrir o campo no apertar perdia o foco para o proprio clique e fechava na hora.
        onClick={(e) => onClicar(index, e.ctrlKey || e.metaKey ? 'ctrl' : e.shiftKey ? 'shift' : 'nenhuma')}
        title={`${formatTimecode(block.from / VIDEO_FPS)} · clique leva até aqui, clique de novo edita`}
        className={[
          'flex h-8 cursor-pointer items-center rounded-sm px-2.5 text-[13px] transition-colors',
          noAr ? 'bg-accent text-white' : escolhida ? 'bg-white/[0.16] text-ink' : 'bg-elevated text-ink-2 hover:bg-white/[0.12] hover:text-ink',
          escolhida ? 'ring-1 ring-inset ring-white/60' : '',
        ].join(' ')}
      >
        {noAr ? <PalavrasNoAr block={block} /> : <Palavras block={block} />}
      </div>
      </span>
      {!ultima && (
        <button
          type="button"
          onPointerDown={(e) => {
            e.stopPropagation()
            onJuntar(index)
          }}
          title="Juntar estas duas"
          aria-label="Juntar com a próxima"
          className={['group/mais grid h-8 shrink-0 place-items-center text-ink-3', fimDeFrase ? 'w-6' : 'w-2.5 hover:w-5'].join(' ')}
        >
          <Plus size={11} strokeWidth={2.25} className="opacity-0 group-hover/mais:opacity-100" />
        </button>
      )}
    </>
  )
})

function Palavras({ block, dita = -1 }: { block: CaptionBlock; dita?: number }) {
  return (
    <span className="whitespace-pre">
      {block.words.map((w, i) => (
        <span key={i} className={i === dita ? 'font-semibold' : dita >= 0 ? 'opacity-75' : undefined}>
          {i > 0 ? ' ' : ''}
          {w.text}
        </span>
      ))}
    </span>
  )
}

/** A legenda no ar marca a palavra dita: so ela ouve a agulha. */
function PalavrasNoAr({ block }: { block: CaptionBlock }) {
  const dita = useProject((s) => activeWordIndex(block, Math.round(s.playhead * VIDEO_FPS)))
  return <Palavras block={block} dita={block.words.length > 1 ? dita : -1} />
}

/**
 * O texto inteiro da legenda num campo so, como no LegendAI.
 *
 * "Dividir no cursor" parte ANTES da palavra onde o cursor esta. Se ele tambem
 * reescreveu o texto, a reescrita vale primeiro e o corte cai no texto novo.
 */
function EdicaoDoTexto({
  texto,
  onConfirmar,
  onDividir,
  onDesistir,
}: {
  texto: string
  onConfirmar: (novo: string) => void
  onDividir: (novo: string, palavrasAntes: number) => void
  onDesistir: () => void
}) {
  const campo = useRef<HTMLInputElement | null>(null)
  const saiu = useRef(false)

  const palavrasAntesDoCursor = (): number => {
    const el = campo.current
    if (!el) return 0
    const antes = el.value.slice(0, el.selectionStart ?? 0)
    return antes.trim() === '' ? 0 : antes.trim().split(/\s+/).length
  }
  const podeDividir = (): boolean => {
    const el = campo.current
    if (!el) return false
    const n = palavrasAntesDoCursor()
    return n > 0 && n < el.value.trim().split(/\s+/).length
  }

  return (
    <div className="mr-2 flex items-center gap-1.5" onPointerDown={(e) => e.stopPropagation()}>
      <input
        ref={campo}
        autoFocus
        defaultValue={texto}
        onBlur={(e) => {
          if (saiu.current) return
          saiu.current = true
          onConfirmar(e.currentTarget.value)
        }}
        onKeyDown={(e) => {
          e.stopPropagation()
          if (e.key === 'Enter') {
            saiu.current = true
            onConfirmar(e.currentTarget.value)
          } else if (e.key === 'Escape') {
            saiu.current = true
            onDesistir()
          }
        }}
        aria-label="Texto da legenda"
        size={Math.max(8, texto.length + 3)}
        className="h-8 select-text rounded-sm border border-accent bg-bg px-2 text-[13px] text-ink focus:outline-none"
      />
      <button
        type="button"
        // mousedown, e nao click: o click chegaria depois do blur do campo,
        // que ja teria confirmado e fechado a edicao.
        onMouseDown={(e) => {
          e.preventDefault()
          if (!podeDividir() || !campo.current) return
          saiu.current = true
          onDividir(campo.current.value, palavrasAntesDoCursor())
        }}
        title="Parte a legenda antes da palavra onde o cursor está"
        className="flex h-8 shrink-0 items-center gap-1 rounded-sm bg-elevated px-2 text-[11px] text-ink-2 hover:text-ink"
      >
        <Scissors size={11} strokeWidth={1.5} />
        Dividir no cursor
      </button>
    </div>
  )
}

/**
 * As regras do LegendAI, como opcoes. Mudar refaz as legendas na hora; as que
 * ele editou mantem o agrupamento e so ganham os tempos novos.
 */
function PainelDeRegras() {
  const regras = useProject((s) => s.captionRules)
  const setRegras = useProject((s) => s.setCaptionRules)

  const numero = (
    rotulo: string,
    campo: Exclude<keyof RegrasDaLegenda, 'noSom'>,
    { passo, min, max, fator = 1, sufixo }: { passo: number; min: number; max: number; fator?: number; sufixo: string },
    dica: string,
  ) => (
    <label className="flex items-center justify-between gap-2 text-[11px] text-ink-2" title={dica}>
      <span>{rotulo}</span>
      <span className="flex items-center gap-1">
        <input
          type="number"
          step={passo}
          min={min}
          max={max}
          value={Math.round(regras[campo] * fator * 1000) / 1000}
          onChange={(e) => {
            const v = Number(e.target.value)
            if (Number.isFinite(v)) setRegras({ [campo]: v / fator })
          }}
          className="tnum w-16 rounded-sm border border-line bg-elevated px-1.5 py-0.5 text-right text-[11px] text-ink focus:border-accent focus:outline-none"
        />
        <span className="w-5 text-ink-3">{sufixo}</span>
      </span>
    </label>
  )

  return (
    <div className="flex w-[270px] shrink-0 flex-col gap-2.5 overflow-y-auto rounded-lg bg-surface p-3">
      <h3 className="text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-3">Regras</h3>
      <div className="flex items-center justify-between gap-2 text-[11px] text-ink-2">
        <span title="Quantas palavras podem dividir a mesma legenda">Palavras por legenda</span>
        <span className="flex gap-1">
          {[1, 2, 3].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setRegras({ palavras: n })}
              className={[
                'tnum w-7 rounded-sm border py-0.5 text-[11px]',
                regras.palavras === n
                  ? 'border-accent bg-accent-dim text-ink'
                  : 'border-line bg-elevated text-ink-3 hover:text-ink-2',
              ].join(' ')}
            >
              {n}
            </button>
          ))}
        </span>
      </div>
      {numero('Caracteres por linha', 'caracteres', { passo: 1, min: 4, max: 30, sufixo: '' },
        'Teto da linha. Palavra maior que isso fica inteira, e a palavrinha antes dela (a, de, que...) vai junto.')}
      {numero('Adiantar', 'adiantar', { passo: 10, min: 0, max: 300, fator: 1000, sufixo: 'ms' },
        'Quanto a legenda entra antes da palavra. O olho lê como "na hora" quando o texto chega um fio antes do som.')}
      {numero('Duração mínima', 'minimo', { passo: 0.05, min: 0, max: 2, sufixo: 's' },
        'Legenda curta cresce para dentro do silêncio depois dela, nunca atrasando a próxima.')}
      {numero('Duração máxima', 'maximo', { passo: 0.25, min: 0.5, max: 10, sufixo: 's' },
        'Legenda que ficaria mais que isso na tela sai antes.')}
      {numero('Fechar vãos até', 'fecharVaos', { passo: 0.1, min: 0, max: 2, sufixo: 's' },
        'Vão menor que isso entre duas legendas é fechado: a de cima fica até a de baixo entrar. 0 desliga.')}
      <p className="text-[10.5px] leading-relaxed text-ink-3">
        Sempre valem as regras do português: artigo, preposição, pronome e conjunção curta grudam na
        palavra seguinte (“a espada”), mesmo passando um pouco do limite. Pontuação fecha a linha.
      </p>
    </div>
  )
}
