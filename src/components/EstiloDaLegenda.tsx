import { useEffect, useRef, useState } from 'react'
import { AlignVerticalJustifyCenter, Download, Plus, RotateCcw, Upload, X } from 'lucide-react'
import {
  aplicarPreset,
  exportarEstiloAtual,
  exportarPresetDeLegenda,
  importarEstilo,
  removerPreset,
  salvarPreset,
} from '@/store/estilo-legenda'
import { useLargura } from '@/hooks/useLargura'
import { useProject } from '@/store/project'
import {
  CAPTION_ANIMATION_FRAMES_MAX,
  CAPTION_ANIMATION_FRAMES_MIN,
  CAPTION_COLOR_DEFAULT,
  CAPTION_COLOR_HEX,
  CAPTION_COLORS,
  CAPTION_FONT_SIZE,
  CAPTION_SCALE_DEFAULT,
  CAPTION_SCALE_MAX,
  CAPTION_SCALE_MIN,
  CAPTION_SHADOW_DEFAULT,
  CAPTION_STROKE_MAX,
  CAPTION_STROKE_MIN,
  CAPTION_Y_DEFAULT,
  CAPTION_Y_MAX,
  CAPTION_Y_MIN,
  captionYNoMeio,
  corDaLegenda,
  escalaDaEntrada,
  fonteDaLegenda,
  sombraCss,
  textoNaLegenda,
  VIDEO_FPS,
} from '@shared/contract'
import { CAPTION_FONT_STACK } from '@/remotion/fonts'
import { CurvaDaEntradaEditor, CurvasProntas, voltaDaEntrada } from './CurvaDaEntrada'
import { EscolherFonte } from './EscolherFonte'
import { Botaozinho, Coluna, Deslizante, Grupo, Interruptor, Linha, Segmentos } from './painel'
import { SeletorDeCor } from './SeletorDeCor'

/**
 * (2.30) O ESTILO DA LEGENDA, no painel do editor.
 *
 * Era uma janelinha de 520 px que descia da barra e tapava os paineis e a linha
 * do tempo -- com o dobro do espaco vazio atras dela. Aqui tudo cabe sem rolar:
 * a letra e o lugar dela, a cor e a sombra, e a entrada com o grafico grande e a
 * legenda tocando do lado.
 */
export function EstiloDaLegenda() {
  const refreshFontes = useProject((s) => s.refreshFontes)
  // A pasta e do usuario: ele pode ter largado uma fonte com o app aberto.
  useEffect(() => void refreshFontes(), [refreshFontes])
  // Estreito (o video deitado, a janela menor), a entrada ganha uma aba so dela: embaixo da letra ela pedia para rolar.
  const [caixa, largura] = useLargura()
  const tudo = largura >= 960
  const [parte, setParte] = useState<'letra' | 'entrada'>('letra')

  return (
    <div ref={caixa} className="enter flex min-h-0 flex-1 flex-col gap-3">
      <PresetsDeEstilo>
      {!tudo && (
        <div className="mr-1.5 flex w-[210px] shrink-0">
          <Segmentos
            opcoes={[
              { valor: 'letra' as const, rotulo: 'Letra e cor' },
              { valor: 'entrada' as const, rotulo: 'Entrada' },
            ]}
            ativo={(p) => p === parte}
            onChange={setParte}
          />
        </div>
      )}
      </PresetsDeEstilo>
      <div
        className={[
          'grid min-h-0 flex-1 gap-3 overflow-y-auto',
          tudo ? 'grid-cols-[minmax(236px,1fr)_minmax(236px,1fr)_minmax(440px,2.1fr)]' : parte === 'letra' && largura >= 520 ? 'grid-cols-2' : 'grid-cols-1',
        ].join(' ')}
      >
        {(tudo || parte === 'letra') && (
          <>
            <Coluna>
              <Letra />
              <Lugar />
            </Coluna>
            <Coluna>
              <Cor />
              <Sombra />
            </Coluna>
          </>
        )}
        {(tudo || parte === 'entrada') && (
          <div className="flex min-h-[260px] min-w-0">
            <Entrada />
          </div>
        )}
      </div>
    </div>
  )
}

function Letra() {
  const stroke = useProject((s) => s.captionStroke)
  const setStroke = useProject((s) => s.setCaptionStroke)
  const pontuacao = useProject((s) => s.captionPontuacao)
  const setPontuacao = useProject((s) => s.setCaptionPontuacao)
  return (
    <Grupo titulo="Letra">
      <EscolherFonte />
      <Linha label="Contorno" title="A espessura do contorno preto">
        <Deslizante valor={stroke} min={CAPTION_STROKE_MIN} max={CAPTION_STROKE_MAX} step={1} texto={stroke === 0 ? 'sem' : `${stroke}px`} onChange={setStroke} />
      </Linha>
      <Linha label="Pontuação" title="Só ? ! % tira a vírgula, o ponto e as reticências da tela (o roteiro não muda). A sua última escolha vale para os próximos vídeos.">
        <Segmentos
          opcoes={[
            { valor: 'manter' as const, rotulo: 'Roteiro', title: 'Como está no roteiro' },
            { valor: 'limpar' as const, rotulo: 'Só ? ! %', title: 'Tira vírgula, ponto e reticências' },
          ]}
          ativo={(p) => pontuacao === p}
          onChange={setPontuacao}
        />
      </Linha>
    </Grupo>
  )
}

function Lugar() {
  const y = useProject((s) => s.captionY)
  const setY = useProject((s) => s.setCaptionY)
  const escala = useProject((s) => s.captionScale)
  const setEscala = useProject((s) => s.setCaptionScale)
  const formato = useProject((s) => s.formato)
  const meio = captionYNoMeio(escala, formato)
  return (
    <Grupo
      titulo="Tamanho e lugar"
      acao={
        <Botaozinho active={Math.abs(y - meio) < 0.001} onClick={() => setY(meio)} title="A legenda no meio exato da tela">
          <AlignVerticalJustifyCenter size={11} strokeWidth={1.5} />
          No meio
        </Botaozinho>
      }
    >
      <Linha label="Tamanho" title="A linha comprida encolhe sozinha para não sair pela borda">
        <Deslizante valor={escala} min={CAPTION_SCALE_MIN} max={CAPTION_SCALE_MAX} step={0.05} padrao={CAPTION_SCALE_DEFAULT} texto={`${Math.round(escala * 100)}%`} onChange={setEscala} />
      </Linha>
      <Linha label="Altura" title="Muito embaixo, os botões do TikTok e do Reels cobrem a legenda">
        <Deslizante valor={y} min={CAPTION_Y_MIN} max={CAPTION_Y_MAX} step={0.005} padrao={CAPTION_Y_DEFAULT} texto={`${Math.round(y * 100)}%`} onChange={setY} />
      </Linha>
      {y < CAPTION_Y_DEFAULT - 0.02 && <p className="text-[10px] leading-snug text-[#e8b65c]">Nesta altura o TikTok e o Reels cobrem a legenda.</p>}
    </Grupo>
  )
}

function Cor() {
  const cor = useProject((s) => s.captionColor)
  const setCor = useProject((s) => s.setCaptionColor)
  const mark = useProject((s) => s.captionMark)
  const setMark = useProject((s) => s.setCaptionMark)
  return (
    <Grupo titulo="Cor">
      <div className="flex flex-wrap items-center gap-1">
        {CAPTION_COLORS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCor(c)}
            title={c}
            aria-label={c}
            aria-pressed={c === cor}
            className={['grid size-6 place-items-center rounded-full transition-shadow', c === cor ? 'ring-2 ring-ink-2' : 'hover:ring-1 hover:ring-line-strong'].join(' ')}
          >
            <span className="size-4 rounded-full" style={{ backgroundColor: CAPTION_COLOR_HEX[c] }} />
          </button>
        ))}
        <CorLivre />
      </div>
      <Linha label="Pintar" title="Só a palavra que está sendo dita, ou a legenda inteira">
        <Segmentos
          opcoes={[
            { valor: 'palavra' as const, rotulo: 'A palavra dita', title: 'Acompanha a narração' },
            { valor: 'tudo' as const, rotulo: 'Tudo', title: 'A legenda inteira na cor, sem marcar palavra' },
          ]}
          ativo={(m) => mark === m}
          onChange={setMark}
        />
      </Linha>
    </Grupo>
  )
}

/**
 * Qualquer cor, pelo codigo ou pelo seletor. O campo so aplica com o codigo
 * completo (#RRGGBB): "#FF" no meio do caminho nao pinta a legenda.
 */
function CorLivre() {
  const cor = useProject((s) => s.captionColor)
  const setCor = useProject((s) => s.setCaptionColor)
  const hex = corDaLegenda(cor)
  const [texto, setTexto] = useState(hex)
  useEffect(() => setTexto(hex), [hex])
  return (
    <span className="ml-auto flex items-center gap-1.5">
      <SeletorDeCor
        cor={hex}
        onChange={(c) => setCor(c.toUpperCase())}
        titulo="Escolher qualquer cor"
        className="size-6 cursor-pointer rounded-sm border border-line p-0.5 transition-colors hover:border-line-strong"
      >
        <span className="block h-full w-full rounded-[6px]" style={{ background: hex }} />
      </SeletorDeCor>
      <input
        type="text"
        aria-label="Cor em hexadecimal"
        value={texto}
        maxLength={7}
        spellCheck={false}
        onKeyDown={(e) => e.stopPropagation()}
        onChange={(e) => {
          setTexto(e.target.value)
          const limpo = `#${e.target.value.trim().replace(/^#/, '')}`
          if (/^#[0-9a-fA-F]{6}$/.test(limpo)) setCor(limpo.toUpperCase())
        }}
        onBlur={() => setTexto(hex)}
        className="tnum h-6 w-[66px] rounded-sm border border-line bg-elevated px-1.5 text-[11px] uppercase text-ink focus:border-accent focus:outline-none"
      />
    </span>
  )
}

function Sombra() {
  const sombra = useProject((s) => s.captionShadow)
  const mudar = useProject((s) => s.setCaptionShadow)
  const p = CAPTION_SHADOW_DEFAULT
  const angulo = Math.round(sombra.angulo ?? 90)
  const padrao = sombra.distancia === p.distancia && sombra.desfoque === p.desfoque && sombra.opacidade === p.opacidade && angulo === (p.angulo ?? 90)
  return (
    <Grupo
      titulo="Sombra"
      acao={
        !padrao && (
          <Botaozinho onClick={() => mudar(p)} title="Voltar a sombra ao padrão">
            <RotateCcw size={11} strokeWidth={1.5} />
            Padrão
          </Botaozinho>
        )
      }
    >
      {/* A forca primeiro: e o controle que APAGA a sombra. */}
      <Linha label="Força" title="0% tira a sombra">
        <Deslizante valor={Math.round(sombra.opacidade * 100)} min={0} max={100} step={1} padrao={p.opacidade * 100} texto={sombra.opacidade === 0 ? 'sem' : `${Math.round(sombra.opacidade * 100)}%`} onChange={(v) => mudar({ opacidade: v / 100 })} />
      </Linha>
      <Linha label="Distância">
        <Deslizante valor={sombra.distancia} min={0} max={24} step={1} padrao={p.distancia} texto={`${sombra.distancia}px`} onChange={(v) => mudar({ distancia: v })} />
      </Linha>
      <Linha label="Desfoque">
        <Deslizante valor={sombra.desfoque} min={0} max={40} step={1} padrao={p.desfoque} texto={`${sombra.desfoque}px`} onChange={(v) => mudar({ desfoque: v })} />
      </Linha>
      <Linha label="Ângulo" title="Para onde a sombra cai: 90° é para baixo">
        <Deslizante valor={angulo} min={0} max={359} step={1} padrao={p.angulo ?? 90} texto={`${angulo}°`} onChange={(v) => mudar({ angulo: v })} />
      </Linha>
    </Grupo>
  )
}

/** A entrada: o grafico grande, a duracao embaixo, e do lado a legenda tocando e as curvas prontas. */
function Entrada() {
  const animacao = useProject((s) => s.captionAnimation)
  const setAnimacao = useProject((s) => s.setCaptionAnimation)
  const frames = useProject((s) => s.captionAnimationFrames)
  const setFrames = useProject((s) => s.setCaptionAnimationFrames)
  const curva = useProject((s) => s.captionAnimationCurve)
  const setCurva = useProject((s) => s.setCaptionAnimationCurve)
  const ligada = animacao === 'elastica'
  const mudarCurva = (c: typeof curva): void => {
    if (!ligada) setAnimacao('elastica')
    setCurva(c)
  }
  return (
    <section className="flex min-w-0 flex-1 flex-col gap-2.5 rounded-lg bg-surface p-3">
      <div className="flex h-6 shrink-0 items-center gap-2">
        <h3 className="text-[10px] font-semibold uppercase tracking-[0.08em] text-ink-3">Entrada</h3>
        <Interruptor ligado={ligada} onChange={(v) => setAnimacao(v ? 'elastica' : 'nenhuma')} title="A legenda cresce ao aparecer, no desenho da curva">
          {ligada ? 'Animada' : 'Aparece de uma vez'}
        </Interruptor>
      </div>
      <div className="flex min-h-0 flex-1 gap-3">
        <div className={['flex min-w-0 flex-1 flex-col gap-1.5 transition-opacity', ligada ? '' : 'pointer-events-none opacity-35'].join(' ')}>
          <CurvaDaEntradaEditor curva={curva} frames={frames} onChange={setCurva} />
          <Linha label="Duração" title="Quanto tempo a legenda leva para assentar">
            <Deslizante
              valor={frames}
              min={CAPTION_ANIMATION_FRAMES_MIN}
              max={CAPTION_ANIMATION_FRAMES_MAX}
              step={1}
              texto={`${(frames / VIDEO_FPS).toFixed(2).replace('.', ',')}s`}
              onChange={setFrames}
            />
          </Linha>
        </div>
        <div className="flex w-[212px] shrink-0 flex-col gap-2.5 overflow-y-auto">
          <PreviaDaEntrada />
          <CurvasProntas curva={curva} onChange={mudarCurva} />
        </div>
      </div>
    </section>
  )
}

/**
 * A LEGENDA TOCANDO, em ponto maior: a que esta embaixo da agulha, com a letra, a
 * cor, a sombra e a curva de verdade, em volta sem parar. No preview grande a
 * entrada passa uma vez, em 0,3 s, e ele tinha de voltar a agulha para rever.
 */
function PreviaDaEntrada() {
  const texto = useProject((s) => {
    const q = s.playhead * VIDEO_FPS
    const c = s.captions.find((x) => q >= x.from && q < x.from + x.durationInFrames) ?? s.captions[0]
    return c ? c.words.map((w) => textoNaLegenda(w.text, s.captionPontuacao)).filter(Boolean).join(' ') : 'Legenda'
  })
  const fundo = useProject((s) => {
    const c = s.plan?.scenes.find((x) => s.playhead >= x.start && s.playhead < x.end)
    return (c && s.images[c.imageIndex]?.thumbnail) || null
  })
  const cor = useProject((s) => corDaLegenda(s.captionColor))
  const mark = useProject((s) => s.captionMark)
  const fonte = useProject((s) => s.captionFont)
  const estilo = useProject((s) => s.captionFontEstilo)
  const escala = useProject((s) => s.captionScale)
  const stroke = useProject((s) => s.captionStroke)
  const sombra = useProject((s) => s.captionShadow)
  const animada = useProject((s) => s.captionAnimation === 'elastica')
  const frames = useProject((s) => s.captionAnimationFrames)
  const curva = useProject((s) => s.captionAnimationCurve)

  const { font, sintese } = fonteDaLegenda(fonte, estilo)
  const palavras = texto.split(' ')
  // Um pedaco do quadro, aumentado: cabe a linha inteira, com folga para o repique.
  const corpo = CAPTION_FONT_SIZE * escala
  const k = Math.min(0.42, 212 / (Math.max(texto.length, 4) * corpo * 0.72 + 80))

  const caixa = useRef<HTMLDivElement | null>(null)
  const aoVivo = useRef({ animada, frames, curva })
  aoVivo.current = { animada, frames, curva }
  useEffect(() => {
    let quadro = 0
    const andar = (): void => {
      const { animada: a, frames: f, curva: c } = aoVivo.current
      const s = a ? escalaDaEntrada(c, voltaDaEntrada(performance.now(), f)) : 1
      if (caixa.current) caixa.current.style.transform = `scale(${s.toFixed(4)})`
      quadro = requestAnimationFrame(andar)
    }
    quadro = requestAnimationFrame(andar)
    return () => cancelAnimationFrame(quadro)
  }, [])

  return (
    <div className="relative grid h-[76px] shrink-0 place-items-center overflow-hidden rounded-sm bg-elevated" data-previa-da-entrada>
      {fundo && <span className="absolute inset-0 bg-cover bg-center opacity-60" style={{ backgroundImage: `url("${fundo}")` }} />}
      <div
        ref={caixa}
        className="relative whitespace-nowrap uppercase"
        style={{
          fontFamily: font ? `"${font.family}", ${CAPTION_FONT_STACK}` : CAPTION_FONT_STACK,
          fontStyle: sintese.italico ? 'italic' : 'normal',
          fontSize: corpo * k,
          lineHeight: 1.15,
          paintOrder: 'stroke fill',
          WebkitTextStroke: stroke > 0 ? `${stroke * k}px #000` : undefined,
          textShadow: sombraCss({ ...sombra, distancia: sombra.distancia * k, desfoque: sombra.desfoque * k }),
        }}
      >
        {palavras.map((p, i) => (
          <span key={i} style={{ color: mark === 'tudo' || i === palavras.length - 1 ? cor : '#fff' }}>
            {i > 0 ? ' ' : ''}
            {p}
          </span>
        ))}
      </div>
    </div>
  )
}

/**
 * Os estilos com nome, numa linha no alto: um clique aplica (a pontuacao continua
 * a que ele escolheu), "Salvar" guarda tudo que este painel controla.
 */
/** A linha de cima. Os filhos (as abas, quando o painel e estreito) entram antes dos presets. */
function PresetsDeEstilo({ children }: { children?: React.ReactNode }) {
  const presets = useProject((s) => s.captionPresets)
  const ligada = useProject((s) => s.captionsEnabled)
  const alternar = useProject((s) => s.toggleCaptions)
  const [nomeando, setNomeando] = useState(false)
  const [nome, setNome] = useState('')
  const [recado, setRecado] = useState<string | null>(null)
  const salvar = (): void => {
    if (nome.trim()) salvarPreset(nome)
    setNomeando(false)
    setNome('')
  }
  return (
    <div className="flex min-h-7 shrink-0 flex-wrap items-center gap-1.5">
      <Interruptor ligado={ligada} onChange={alternar} title="Queimar as legendas no vídeo, ou deixar sem">
        Legenda no vídeo
      </Interruptor>
      <span className="mx-1.5 h-5 w-px bg-line-strong" />
      {children}
      {presets.map((p) => (
        <span key={p.nome} className="group/preset relative">
          <button
            type="button"
            onClick={() => aplicarPreset(p.nome)}
            title={`Aplicar o estilo "${p.nome}" (a pontuação continua a sua)`}
            className="flex h-7 items-center gap-1.5 rounded-sm bg-surface px-2.5 text-[12px] text-ink-2 transition-colors hover:bg-elevated hover:text-ink"
          >
            <span className="size-2.5 rounded-full" style={{ backgroundColor: corDaLegenda(p.estilo.color ?? CAPTION_COLOR_DEFAULT) }} />
            {p.nome}
          </button>
          <span className="absolute -top-1.5 right-0 hidden rounded-[4px] border border-line bg-elevated group-hover/preset:flex">
            <button type="button" onClick={() => void exportarPresetDeLegenda(p.nome).then(setRecado)} aria-label={`Exportar o preset ${p.nome}`} title="Exportar para um arquivo" className="grid size-4 place-items-center text-ink-3 hover:text-ink">
              <Upload size={9} strokeWidth={2} />
            </button>
            <button type="button" onClick={() => removerPreset(p.nome)} aria-label={`Apagar o preset ${p.nome}`} title="Apagar" className="grid size-4 place-items-center text-ink-3 hover:text-danger">
              <X size={10} strokeWidth={2} />
            </button>
          </span>
        </span>
      ))}
      {nomeando ? (
        <input
          autoFocus
          value={nome}
          maxLength={40}
          placeholder="Nome do estilo"
          onChange={(e) => setNome(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Enter') salvar()
            if (e.key === 'Escape') setNomeando(false)
          }}
          onBlur={salvar}
          className="h-7 w-36 rounded-sm border border-accent bg-elevated px-2 text-[12px] text-ink focus:outline-none"
        />
      ) : (
        <button type="button" onClick={() => setNomeando(true)} title="Guardar o estilo de agora com um nome" className="flex h-7 items-center gap-1 rounded-sm px-2 text-[12px] text-ink-3 hover:bg-surface hover:text-ink">
          <Plus size={13} strokeWidth={1.75} />
          Salvar estilo
        </button>
      )}
      {recado && <span className="min-w-0 truncate text-[11px] text-ink-3">{recado}</span>}
      <span className="flex-1" />
      <button type="button" onClick={() => void importarEstilo().then(setRecado)} aria-label="Importar um estilo" title="Importar um estilo de legenda (.dangai-legenda): vira preset e já é aplicado" className="grid size-7 place-items-center rounded-sm text-ink-3 hover:bg-surface hover:text-ink">
        <Download size={13} strokeWidth={1.5} />
      </button>
      <button type="button" onClick={() => void exportarEstiloAtual().then(setRecado)} aria-label="Exportar o estilo" title="Exportar o estilo de agora para um arquivo" className="grid size-7 place-items-center rounded-sm text-ink-3 hover:bg-surface hover:text-ink">
        <Upload size={13} strokeWidth={1.5} />
      </button>
    </div>
  )
}
