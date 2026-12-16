import { useEffect, useMemo, useRef, useState } from 'react'
import { useVelocidadeDaPrevia } from '../store/velocidade'
import { Player, type PlayerRef } from '@remotion/player'
import { marcaNoVideo, useMarcas } from '@/store/marca-dagua'
import { duracaoDoTrecho, fonteDaLegenda, medidasDo, SEM_SINTESE, VIDEO_FPS } from '@shared/contract'
import { toRenderProps } from '@shared/plan'
import type { ImageAsset, ScenePlan } from '@shared/contract'
import { sfxParaDisparar } from '@shared/sfx'
import { formatTimecode, useProject } from '@/store/project'
import { useAjusteDasFaixas, useDucking } from './som-do-preview'
import { Video } from '@/remotion/Video'
import { TransformNoPreview } from './TransformNoPreview'
import { BlocoNoPreview } from './BlocoNoPreview'
import { RostoNoPreview } from './RostoNoPreview'
import { AreaNoPreview } from './AreaNoPreview'
import { textosComFonte } from '@/store/textos'
import { useUrlsDoAnime } from '@/store/anime'
import { useGuias, useVisor, useVisorCheio, ZOOM_DO_VISOR_MIN, type Guias } from '@/store/layout'
import { andar } from '@/store/transporte'
import { dicaDoAtalho } from '@/store/atalhos'
import {
  ChevronFirst,
  ChevronLast,
  Grid3x3,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  StepBack,
  StepForward,
} from 'lucide-react'
import { create } from 'zustand'

/*
 * O PLAYER ESPERANDO O VIDEO. "Aperto play e demora pra cena acompanhar o
 * audio, principalmente no inicio": a narracao comecava na hora e a imagem,
 * ainda abrindo o clipe e procurando o ponto (medido: ate 1s quando o play cai
 * no meio de um bloco), corria atras. Agora o <video> pede espera
 * (pauseWhenBuffering, em Scene) e todo audio do preview espera junto -- os
 * dois comecam no mesmo instante, como num editor.
 */
const useEspera = create<{ esperando: boolean }>(() => ({ esperando: false }))

/** Tocando DE VERDADE: play apertado e o player nao esta esperando video. */
function useTocando(): boolean {
  const playing = useProject((s) => s.playing)
  const esperando = useEspera((s) => s.esperando)
  return playing && !esperando
}

/**
 * Preview NO FORMATO DO PROJETO, com o @remotion/player -- o MESMO componente
 * Video que o render usa. E o motivo de ter escolhido Remotion: o que aparece aqui e o que sai no
 * MP4, sem uma simulacao paralela para manter em dia.
 *
 * O plano vem de shared/plan, tambem o mesmo que o main usa no render.
 */
/**
 * `coluna`: o visor em pe numa coluna de cima a baixo -- a ALTURA manda e a
 * largura da coluna sai do formato. `livre` (2.21, o deitado): o visor ocupa o
 * espaco que sobrar nos dois eixos, o maior quadro que couber.
 */
export function Preview({ modo = 'coluna' }: { modo?: 'coluna' | 'livre' }) {
  const cheio = useVisorCheio((s) => s.aberto)
  // Em tela cheia o quadro ocupa o visor inteiro: a margem do zoom e para as
  // alcas de um insert, e ali nao se edita.
  const zoomDoVisor = useVisor((s) => (cheio ? 1 : s.zoom))
  const quadroRef = useRef<HTMLDivElement | null>(null)
  const visorRef = useRef<HTMLDivElement | null>(null)
  /*
   * O TAMANHO DO VISOR, medido (2.21). Antes o deitado tinha largura presa em
   * clamp(320px, 32vw, 560px) e sobrava meia tela vazia ao lado; o em pe
   * dependia do aspect-ratio com altura cheia. Agora a area em volta e medida e
   * o quadro e o maior que cabe nela, descontada a barra do visor embaixo.
   */
  const areaRef = useRef<HTMLDivElement | null>(null)
  const [area, setArea] = useState({ w: 0, h: 0 })
  useEffect(() => {
    const el = areaRef.current
    if (!el) return
    const medir = (): void => setArea({ w: el.clientWidth, h: el.clientHeight })
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(el)
    return () => observador.disconnect()
  }, [])
  // Ctrl+roda no preview: o zoom do visor (a roda sozinha, em cima de um
  // insert escolhido, continua escalando o insert).
  useEffect(() => {
    const el = visorRef.current
    if (!el) return
    const roda = (e: WheelEvent): void => {
      if (!e.ctrlKey) return
      e.preventDefault()
      const v = useVisor.getState()
      v.definir(v.zoom * Math.exp(-e.deltaY * 0.0015))
    }
    el.addEventListener('wheel', roda, { passive: false })
    return () => el.removeEventListener('wheel', roda)
  }, [])
  const audio = useProject((s) => s.audio)
  const images = useProject((s) => s.images)
  const music = useProject((s) => s.music)
  const musicGainDb = useProject((s) => s.musicGainDb)

  /*
   * O mesmo ganho que o ffmpeg aplica no render, em amplitude linear.
   *
   * O equilibrio que se ouve aqui e proximo do final, nao identico: no render a
   * narracao passa antes pelo loudnorm de -14 LUFS, e aqui ela toca no nivel
   * cru do arquivo. Narracao de TTS costuma sair perto disso, entao a diferenca
   * e pequena -- mas quem quiser o numero exato tem que renderizar.
   */
  const musicVolume = 10 ** (musicGainDb / 20)

  /*
   * O player entra em estado, nao em ref: ele so e montado depois que ha audio
   * E imagens, entao no primeiro efeito uma ref ainda esta em null. Como as
   * acoes do store sao estaveis, o efeito que assina 'frameupdate' rodaria
   * uma unica vez -- justamente antes do player existir -- e nunca mais. O
   * resultado era o playhead preso em zero enquanto o video e o audio tocavam
   * normalmente. Guardar a instancia em estado reexecuta os efeitos na hora em
   * que ela aparece.
   */
  const [player, setPlayer] = useState<PlayerRef | null>(null)
  // (01/12) O preview em 2x (atalho L): o player e os sons que seguem a agulha.
  const velocidade = useVelocidadeDaPrevia((s) => s.vel)

  const durationInFrames = Math.max(Math.ceil((audio?.durationSec ?? 1) * VIDEO_FPS), 1)

  // Exatamente o plano que vai para o render -- nao uma aproximacao.
  const plan = useProject((s) => s.plan)
  const captions = useProject((s) => s.captions)
  const captionsEnabled = useProject((s) => s.captionsEnabled)
  const captionColor = useProject((s) => s.captionColor)
  const captionFont = useProject((s) => s.captionFont)
  const captionFontEstilo = useProject((s) => s.captionFontEstilo)
  const marcaDagua = useProject((s) => s.marcaDagua)
  const grao = useProject((s) => s.grao)
  const marcas = useMarcas((s) => s.lista)
  const captionAnimation = useProject((s) => s.captionAnimation)
  const captionAnimationFrames = useProject((s) => s.captionAnimationFrames)
  const captionAnimationCurve = useProject((s) => s.captionAnimationCurve)
  const captionMark = useProject((s) => s.captionMark)
  const captionPontuacao = useProject((s) => s.captionPontuacao)
  const captionShadow = useProject((s) => s.captionShadow)
  const captionStroke = useProject((s) => s.captionStroke)
  const captionY = useProject((s) => s.captionY)
  const captionScale = useProject((s) => s.captionScale)

  const formato = useProject((s) => s.formato)
  const quadro = medidasDo(formato)
  const aspecto = quadro.width / quadro.height
  const alturaUtil = Math.max(0, area.h - ALTURA_DA_BARRA_DO_VISOR)
  const caixa =
    modo === 'coluna'
      ? { w: Math.round(alturaUtil * aspecto), h: Math.round(alturaUtil) }
      : alturaUtil * aspecto <= area.w
        ? { w: Math.round(alturaUtil * aspecto), h: Math.round(alturaUtil) }
        : { w: Math.round(area.w), h: Math.round(area.w / aspecto) }
  const hookText = useProject((s) => s.hookText)
  const hookSec = useProject((s) => s.hookSec)
  const endText = useProject((s) => s.endText)
  const endSec = useProject((s) => s.endSec)
  const sobreposicoes = useProject((s) => s.sobreposicoes)
  const faixasMudas = useProject((s) => s.faixasMudas)
  // A fonte de cada TEXTO livre (2.21) sai destas listas, como a da legenda.
  const fontes = useProject((s) => s.fontes)
  const fontesDoPc = useProject((s) => s.fontesDoPc)
  // (2.25) As cenas congeladas chegam depois do clipe: o preview se refaz com elas.
  const urlsDoAnime = useUrlsDoAnime((s) => s.urls)
  /*
   * So a imagem que esta sendo ENQUADRADA AGORA toca o original, com o foco
   * recortando ao vivo; assim que o recorte novo fica pronto ela volta a copia
   * leve. Tocar o original em todos (v1.62.2) -- ou so no bloco escolhido --
   * deixava o play lento para pegar: "aperto play e demora pra cena
   * acompanhar o audio, principalmente no inicio".
   */
  const enquadrando = useProject((s) => s.enquadrando)
  const focoAoVivo = useMemo(() => new Set(enquadrando ? [enquadrando] : []), [enquadrando])

  /*
   * O TRECHO DO CLIPE AO VIVO: enquanto ele arrasta a janela da tira, o preview
   * usa o ponto de entrada do dedo (ver PontoDeEntrada) -- "quero que mude
   * simultaneamente no preview, so assim pra eu ver exatamente onde deve
   * comecar". So a cena arrastada muda; a chave dela nao, entao o video so
   * procura o quadro, sem remontar.
   */
  const trechoAoVivo = useProject((s) => s.trechoAoVivo)
  const rosto = useProject((s) => s.rosto)
  const palavras = useProject((s) => s.transcript?.words)
  const planDoPreview = useMemo(() => {
    if (!plan || !trechoAoVivo) return plan
    return {
      ...plan,
      scenes: plan.scenes.map((s, i) => (i === trechoAoVivo.index ? { ...s, [trechoAoVivo.campo]: trechoAoVivo.valor } : s)),
    }
  }, [plan, trechoAoVivo])

  const inputProps = useMemo(
    () => ({
      // A marca d'agua do canal, por cima de tudo (store/marca-dagua.ts).
      marcaDagua: marcaNoVideo(marcaDagua, marcas),
      // (2.22) O grao de filme.
      grao,
      ...(planDoPreview && images.length > 0
        ? toRenderProps(
            planDoPreview,
            images,
            captionsEnabled ? captions : [],
            { hook: hookText, hookSec, end: endText, endSec },
            captionColor,
            captionY,
            // O preview precisa do mesmo tempo do render, senao ele mostraria um
            // final que o MP4 nao tem (ou esconderia um que ele tem).
            audio?.durationSec,
            {
              // Sem URL resolvida (projeto recem-aberto), vale a embutida ate o
              // refreshFontes reencontrar o arquivo na pasta.
              font: fonteDaLegenda(captionFont, captionFontEstilo).font,
              fontSintese: fonteDaLegenda(captionFont, captionFontEstilo).sintese,
              animation: captionAnimation,
              animationFrames: captionAnimationFrames,
              animationCurve: captionAnimationCurve,
              mark: captionMark,
              pontuacao: captionPontuacao,
              shadow: captionShadow,
              stroke: captionStroke,
              scale: captionScale,
            },
            formato,
            textosComFonte(
              sobreposicoes.filter((o) => !faixasMudas.video.includes(o.faixa)),
              fontes,
              fontesDoPc,
            ),
            // O enquadramento do bloco escolhido muda o preview AO VIVO.
            focoAoVivo,
            // O rosto dele, quando a gravacao foi filmada (shared/rosto.ts).
            rosto?.url ? rosto : null,
            palavras,
          )
        : {
            formato,
            scenes: [],
            captions: [],
            cards: [],
            captionColor,
            captionY,
            captionFont: null,
            captionFontSintese: SEM_SINTESE,
            captionAnimation,
            captionAnimationFrames,
            captionAnimationCurve,
            captionMark,
            captionPontuacao,
            captionShadow,
            captionStroke,
            captionScale,
            sobreposicoes: [],
          }),
    }),
    [
      planDoPreview,
      rosto,
      palavras,
      images,
      audio,
      captions,
      captionsEnabled,
      captionColor,
      captionY,
      /*
       * Tudo que entra nas props tem que estar AQUI.
       *
       * Faltando um campo, o memo nao recalcula e o player continua com as props
       * antigas: mudar a fonte, a animacao ou o modo de cor nao surtia efeito
       * nenhum ate encostar em alguma coisa que estivesse na lista -- ligar e
       * desligar a legenda, por exemplo. O render nunca teve esse problema
       * porque le o estado direto, e foi por isso que passou despercebido.
       */
      captionFont,
      captionFontEstilo,
      marcaDagua,
      grao,
      marcas,
      captionAnimation,
      captionAnimationFrames,
      captionAnimationCurve,
      captionMark,
      captionPontuacao,
      captionShadow,
      captionStroke,
      captionScale,
      hookText,
      hookSec,
      endText,
      endSec,
      sobreposicoes,
      faixasMudas,
      focoAoVivo,
      fontes,
      fontesDoPc,
      urlsDoAnime,
    ],
  )


  return (
    /*
     * A MOLDURA DA TELA CHEIA. Fechada, ela nao existe para o layout
     * ('contents'); aberta, cobre o editor. O visor continua o MESMO elemento
     * nos dois jeitos -- trocar de pai remontaria o Player e a imagem piscaria.
     * O tamanho sai do espaco que sobra acima da barra (o miolo flex-1), e nao
     * da janela: o editor e quem contem a moldura.
     */
    <div
      className={
        cheio
          ? 'fixed inset-0 z-[60] flex flex-col items-center gap-3 bg-black px-6 pt-6 pb-4'
          : modo === 'livre'
            ? 'flex min-h-0 min-w-0 flex-1 flex-col'
            : 'flex min-h-0 shrink-0 flex-col'
      }
      style={cheio || modo === 'livre' ? undefined : { width: caixa.w }}
    >
    <div
      ref={areaRef}
      className={
        cheio
          ? 'flex min-h-0 w-full flex-1 items-center justify-center'
          : modo === 'livre'
            ? 'flex min-h-0 w-full flex-1 flex-col items-center justify-center'
            : 'flex min-h-0 w-full flex-1 flex-col items-center justify-start'
      }
    >
    {/*
     * A CAIXA TEM O FORMATO DO PROJETO e o tamanho medido (ver `caixa`): na
     * coluna em pe a altura manda; no deitado, o maior quadro que couber.
     */}
    <div
      ref={visorRef}
      style={
        cheio
          ? // Na tela cheia: o maior que couber no miolo.
            { aspectRatio: `${quadro.width} / ${quadro.height}`, height: '100%', maxWidth: '100%' }
          : { width: caixa.w, height: caixa.h }
      }
      className={[
        'relative shrink-0 overflow-hidden rounded-md border border-line',
        zoomDoVisor < 1 ? 'bg-bg' : 'bg-surface',
      ].join(' ')}
    >
      {images.length > 0 && audio ? (
        <>
          {/*
            O QUADRO dentro do visor: no zoom 100% ocupa tudo; menor, fica no
            meio com a margem escura em volta (ver useVisor).
          */}
          <div
            ref={quadroRef}
            className={['absolute', zoomDoVisor < 1 ? 'outline outline-1 outline-line-strong' : ''].join(' ')}
            style={{
              left: `${((1 - zoomDoVisor) / 2) * 100}%`,
              top: `${((1 - zoomDoVisor) / 2) * 100}%`,
              width: `${zoomDoVisor * 100}%`,
              height: `${zoomDoVisor * 100}%`,
            }}
          >
            <Player
              ref={setPlayer}
              component={Video}
              inputProps={inputProps}
              durationInFrames={durationInFrames}
              fps={VIDEO_FPS}
              playbackRate={velocidade}
              compositionWidth={quadro.width}
              compositionHeight={quadro.height}
              style={{ width: '100%', height: '100%' }}
              // Sem controles proprios: a timeline do app e o unico transporte.
              controls={false}
              clickToPlay={false}
              doubleClickToFullscreen={false}
              acknowledgeRemotionLicense
            />
            {!cheio && <GuiasDoVisor emPe={quadro.height > quadro.width} />}
          </div>
          {/* A caixa do insert escolhido: mover, escalar e girar no proprio preview. */}
          {!cheio && <TransformNoPreview quadroRef={quadroRef} />}
          {/* (2.22) O bloco escolhido: arrastar enquadra, a roda da o zoom dele. */}
          {!cheio && <BlocoNoPreview quadroRef={quadroRef} />}
          {!cheio && <RostoNoPreview quadroRef={quadroRef} />}
          {/* (2.24) A area de um efeito, acertada em cima do video. */}
          {!cheio && <AreaNoPreview quadroRef={quadroRef} />}
          {velocidade !== 1 && (
            <div
              className="pointer-events-none absolute left-2 top-2 z-20 rounded-sm bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold text-white"
              title="Preview em velocidade rapida (L volta a 1x)"
              data-velocidade-da-previa
            >
              {velocidade}x
            </div>
          )}
          {/* Na tela cheia, clicar no video toca e pausa, como num player. */}
          {cheio && (
            <button
              type="button"
              aria-label="Tocar ou pausar"
              className="absolute inset-0 z-10 cursor-default"
              onClick={() => useProject.getState().togglePlay()}
            />
          )}
          {/*
            A narracao toca por fora da composicao porque o Remotion entrega
            video puro e o audio so entra no mux -- ver Video.tsx.
          */}
          <SyncedAudio url={audio.url} />
          {music && <SyncedAudio url={music.url} volume={musicVolume} loop />}
          <SfxPreview />
          <TrilhasPreview />
          <Sincronia player={player} plan={plan} images={images} />
        </>
      ) : (
        <div className="grid h-full place-items-center px-6 text-center text-[11px] text-ink-3">
          {images.length === 0 ? 'Solte imagens para ver o preview' : 'Solte a narração'}
        </div>
      )}

    </div>
    {!cheio && <BarraDoVisor largura={caixa.w} ativo={images.length > 0 && !!audio} />}
    </div>
    {cheio && <BarraDaTelaCheia duracaoSec={durationInFrames / VIDEO_FPS} />}
    </div>
  )
}

/**
 * A BARRA DE BAIXO da tela cheia: tocar/pausar, o tempo, a agulha (arrastar
 * anda no video) e sair. O teclado continua valendo: espaco, setas, Esc.
 */
function BarraDaTelaCheia({ duracaoSec }: { duracaoSec: number }) {
  const playing = useProject((s) => s.playing)
  const playhead = useProject((s) => s.playhead)
  const relogio = (t: number): string => {
    const s = Math.max(0, Math.floor(t))
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
  }
  return (
    <div className="flex w-full max-w-[720px] shrink-0 items-center gap-3 text-white/80">
      <button
        type="button"
        onClick={() => useProject.getState().togglePlay()}
        aria-label={playing ? 'Pausar' : 'Tocar'}
        className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/20"
      >
        {playing ? <Pause size={14} strokeWidth={1.75} /> : <Play size={14} strokeWidth={1.75} />}
      </button>
      <span className="tnum w-[88px] shrink-0 text-[12px]">
        {relogio(playhead)} / {relogio(duracaoSec)}
      </span>
      <input
        type="range"
        min={0}
        max={duracaoSec}
        step={1 / VIDEO_FPS}
        value={Math.min(playhead, duracaoSec)}
        onChange={(e) => useProject.getState().setPlayhead(Number(e.target.value))}
        aria-label="Agulha"
        className="dangai-range min-w-0 flex-1"
      />
      <button
        type="button"
        onClick={() => useVisorCheio.getState().fechar()}
        title="Sair da tela cheia (Esc ou F)"
        className="flex shrink-0 items-center gap-1.5 rounded-sm bg-white/10 px-2.5 py-1.5 text-[12px] hover:bg-white/20"
      >
        <Minimize2 size={12} strokeWidth={1.75} />
        Sair
      </button>
    </div>
  )
}

/** A altura da barra do visor com a folga de cima, em px. */
const ALTURA_DA_BARRA_DO_VISOR = 40

/**
 * (2.21) A BARRA DO VISOR, embaixo do video, como no DaVinci e no CapCut:
 * andar por corte e por quadro e tocar no meio; as guias, o zoom e a tela
 * cheia na direita. O zoom e a tela cheia moravam por cima da imagem, nos
 * cantos -- cobriam justo onde a legenda e a marca d'agua ficam.
 */
function BarraDoVisor({ largura, ativo }: { largura: number; ativo: boolean }) {
  const playing = useProject((s) => s.playing)
  const rendering = useProject((s) => s.render !== null)
  const formato = useProject((s) => s.formato)
  const q = medidasDo(formato)
  const pode = ativo && !rendering
  const dica = (acao: Parameters<typeof dicaDoAtalho>[0]): string => {
    const d = dicaDoAtalho(acao)
    return d ? ` (${d})` : ''
  }
  const botao =
    'grid size-7 shrink-0 place-items-center rounded-sm text-ink-2 transition-colors hover:bg-white/[0.06] hover:text-ink disabled:opacity-30'
  const larga = largura >= 460
  return (
    <div
      className="mt-2 flex h-8 shrink-0 items-center justify-between gap-1"
      style={{ width: Math.max(largura, 0) }}
      data-barra-do-visor
    >
      {/*
        (2.22) O RELOGIO mora aqui, junto do play -- um lugar so para tocar e
        ver o tempo (a barra da linha do tempo nao repete mais). As medidas do
        video ficam no tooltip.
      */}
      <div className="flex min-w-0 flex-1 items-center gap-1" title={`Vídeo ${q.width} x ${q.height}`}>
        <RelogioDoVisor completo={larga} />
      </div>
      <div className="flex shrink-0 items-center">
        <button type="button" className={botao} disabled={!pode} onClick={() => andar('corteAnterior')} title={`Corte anterior${dica('corteAnterior')}`} aria-label="Corte anterior">
          <ChevronFirst size={15} strokeWidth={1.5} />
        </button>
        <button type="button" className={botao} disabled={!pode} onClick={() => andar('quadroAnterior')} title={`Um quadro para trás${dica('quadroAnterior')}`} aria-label="Um quadro para trás">
          <StepBack size={14} strokeWidth={1.5} />
        </button>
        <button
          type="button"
          disabled={!pode}
          onClick={() => useProject.getState().togglePlay()}
          aria-label={playing ? 'Pausar' : 'Reproduzir'}
          title={`${playing ? 'Pausar' : 'Reproduzir'}${dica('tocar')}`}
          className="mx-1 grid size-8 shrink-0 place-items-center rounded-full bg-white/[0.07] text-ink transition-colors hover:bg-white/[0.12] disabled:opacity-30"
        >
          {playing ? (
            <Pause size={13} strokeWidth={1.5} fill="currentColor" />
          ) : (
            <Play size={13} strokeWidth={1.5} fill="currentColor" className="ml-0.5" />
          )}
        </button>
        <button type="button" className={botao} disabled={!pode} onClick={() => andar('quadroSeguinte')} title={`Um quadro para frente${dica('quadroSeguinte')}`} aria-label="Um quadro para frente">
          <StepForward size={14} strokeWidth={1.5} />
        </button>
        <button type="button" className={botao} disabled={!pode} onClick={() => andar('corteSeguinte')} title={`Próximo corte${dica('corteSeguinte')}`} aria-label="Próximo corte">
          <ChevronLast size={15} strokeWidth={1.5} />
        </button>
      </div>
      <div className="flex min-w-0 flex-1 items-center justify-end gap-0.5">
        <MenuDasGuias emPe={q.height > q.width} />
        <ZoomDoVisor />
        <button
          type="button"
          disabled={!ativo}
          onClick={() => useVisorCheio.getState().alternar()}
          title={`Assistir em tela cheia${dica('visorCheio')}`}
          aria-label="Assistir em tela cheia"
          className={botao}
        >
          <Maximize2 size={13} strokeWidth={1.5} />
        </button>
      </div>
    </div>
  )
}

/** O tempo da agulha (e o total, com espaco). So ele se redesenha a cada quadro tocado. */
function RelogioDoVisor({ completo }: { completo: boolean }) {
  const playhead = useProject((s) => s.playhead)
  const total = useProject((s) => s.audio?.durationSec ?? 0)
  return (
    <span className="tnum flex min-w-0 items-baseline gap-1 truncate">
      <span className="text-[13px] font-medium text-ink">{formatTimecode(playhead)}</span>
      {completo && total > 0 && <span className="text-[10px] text-ink-3">/ {formatTimecode(total)}</span>}
    </span>
  )
}

/** O menu das guias: cada uma liga e desliga sozinha. */
function MenuDasGuias({ emPe }: { emPe: boolean }) {
  const guias = useGuias()
  const [aberto, setAberto] = useState(false)
  const alguma = guias.segura || guias.grade || guias.centro
  const opcoes: { qual: keyof Guias; nome: string; dica: string }[] = [
    {
      qual: 'segura',
      nome: emPe ? 'Área do app (Shorts/TikTok/Reels)' : 'Margens de segurança',
      dica: emPe
        ? 'Escurece onde o título, a descrição e os botões do app cobrem o vídeo'
        : 'Título dentro dos 90% do meio, ação dentro dos 95%',
    },
    { qual: 'grade', nome: 'Grade (terços)', dica: 'As linhas dos terços, para compor' },
    { qual: 'centro', nome: 'Centro', dica: 'A cruz do meio, para alinhar texto e insert' },
  ]
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        title="Guias do visor: área do app, grade, centro (só no preview, nunca no vídeo)"
        aria-label="Guias do visor"
        className={[
          'grid size-7 shrink-0 place-items-center rounded-sm transition-colors hover:bg-white/[0.06]',
          alguma ? 'text-accent' : 'text-ink-2 hover:text-ink',
        ].join(' ')}
      >
        <Grid3x3 size={14} strokeWidth={1.5} />
      </button>
      {aberto && (
        <>
          <div className="fixed inset-0 z-40" onPointerDown={() => setAberto(false)} />
          <div className="glass enter absolute bottom-[calc(100%+6px)] right-0 z-50 flex w-[250px] flex-col gap-0.5 rounded-md p-1.5">
            <span className="px-2 pt-1 pb-1.5 text-[10px] font-medium uppercase tracking-wide text-ink-3">Guias do visor</span>
            {opcoes.map((o) => (
              <button
                key={o.qual}
                type="button"
                onClick={() => guias.alternar(o.qual)}
                title={o.dica}
                className="flex items-center gap-2 rounded-sm px-2 py-1.5 text-left text-[12px] text-ink-2 hover:bg-white/[0.05] hover:text-ink"
              >
                <span
                  className={[
                    'grid size-3.5 shrink-0 place-items-center rounded-[3px] border text-[9px]',
                    guias[o.qual] ? 'border-accent bg-accent text-white' : 'border-line-strong',
                  ].join(' ')}
                >
                  {guias[o.qual] ? '✓' : ''}
                </span>
                {o.nome}
              </button>
            ))}
            <p className="px-2 pt-1 pb-0.5 text-[10px] leading-relaxed text-ink-3">Aparecem só aqui no preview. O vídeo sai sem elas.</p>
          </div>
        </>
      )}
    </div>
  )
}

/*
 * A AREA QUE O APP COBRE no em pe, em fracao do quadro 9:16. Medida nas tres
 * interfaces (Shorts, TikTok, Reels) e somada pela pior de cada lado: o titulo
 * e a descricao embaixo, a coluna de botoes (curtir, comentar...) na direita, a
 * barra de cima com a busca e o "Seguindo/Para voce".
 */
const AREA_DO_APP = { topo: 0.08, base: 0.2, direita: 0.15, botoesDe: 0.42 } as const

/** As guias por cima do video (so no preview). */
function GuiasDoVisor({ emPe }: { emPe: boolean }) {
  const { segura, grade, centro } = useGuias()
  if (!segura && !grade && !centro) return null
  const sombra = 'absolute bg-black/45'
  return (
    <div className="pointer-events-none absolute inset-0 z-10" data-guias-do-visor>
      {segura && emPe && (
        <>
          <div className={`${sombra} inset-x-0 top-0`} style={{ height: `${AREA_DO_APP.topo * 100}%` }} />
          <div className={`${sombra} inset-x-0 bottom-0`} style={{ height: `${AREA_DO_APP.base * 100}%` }} />
          <div
            className={`${sombra} right-0`}
            style={{
              top: `${AREA_DO_APP.botoesDe * 100}%`,
              bottom: `${AREA_DO_APP.base * 100}%`,
              width: `${AREA_DO_APP.direita * 100}%`,
            }}
          />
          <div
            className="absolute border border-dashed border-white/60"
            style={{
              top: `${AREA_DO_APP.topo * 100}%`,
              bottom: `${AREA_DO_APP.base * 100}%`,
              left: '4%',
              right: '4%',
            }}
          />
        </>
      )}
      {segura && !emPe && (
        <>
          <div className="absolute inset-[2.5%] border border-dashed border-white/40" />
          <div className="absolute inset-[5%] border border-dashed border-white/70" />
        </>
      )}
      {grade && (
        <>
          <div className="absolute inset-y-0 left-1/3 w-px bg-white/40" />
          <div className="absolute inset-y-0 left-2/3 w-px bg-white/40" />
          <div className="absolute inset-x-0 top-1/3 h-px bg-white/40" />
          <div className="absolute inset-x-0 top-2/3 h-px bg-white/40" />
        </>
      )}
      {centro && (
        <>
          <div className="absolute left-1/2 top-1/2 h-6 w-px -translate-x-1/2 -translate-y-1/2 bg-white/80" />
          <div className="absolute left-1/2 top-1/2 h-px w-6 -translate-x-1/2 -translate-y-1/2 bg-white/80" />
        </>
      )}
    </div>
  )
}

/**
 * O ZOOM DO VISOR, na barra embaixo do preview: menos, o valor (clique volta
 * a 100%) e mais. Ctrl+roda faz o mesmo.
 */
function ZoomDoVisor() {
  const zoom = useVisor((s) => s.zoom)
  const definir = useVisor((s) => s.definir)
  // Le o zoom de AGORA (e nao o do render): cliques seguidos somam todos.
  const passo = (sinal: 1 | -1): void => definir(Math.round((useVisor.getState().zoom + sinal * 0.1) * 10) / 10)
  const botao = 'grid h-6 w-5 place-items-center text-ink-3 hover:text-ink disabled:opacity-30'
  return (
    <div
      className="flex items-center rounded-sm text-[10px]"
      title="Zoom do visor (Ctrl+roda): menor, sobra espaço em volta para as alças de um insert grande"
    >
      <button type="button" className={botao} disabled={zoom <= ZOOM_DO_VISOR_MIN} onClick={() => passo(-1)} aria-label="Diminuir o zoom do visor">
        −
      </button>
      <button type="button" className="tnum w-9 text-center text-ink-2 hover:text-ink" onClick={() => definir(1)} title="Voltar a 100%">
        {Math.round(zoom * 100)}%
      </button>
      <button type="button" className={botao} disabled={zoom >= 1} onClick={() => passo(1)} aria-label="Aumentar o zoom do visor">
        +
      </button>
    </div>
  )
}

/**
 * Os SFX postos a mao, tocando no preview.
 *
 * Sem isto ele posicionava no escuro: o som so existia no MP4, entao conferir
 * se o whoosh caiu na silaba certa exigia renderizar. Palavras dele: "como q eu
 * vou saber se ta certo".
 *
 * Cada som e um DISPARO, e nao uma faixa sincronizada como a narracao: ele nao
 * acompanha o playhead, ele toca do inicio quando a agulha CRUZA o instante
 * dele. Quem decide isso e `sfxParaDisparar`, em @shared/sfx -- ela vive fora
 * daqui porque o Player pausa a cada seek externo, e sem isso nao haveria como
 * PROVAR a regra sem um par de olhos e um par de ouvidos na frente da tela.
 *
 * Os automaticos ficam de fora de proposito: eles sao decididos na hora do
 * render, a partir dos cortes, e nao existem como objeto ate la.
 */
function SfxPreview() {
  const sfxManual = useProject((s) => s.sfxManual)
  const sfxEnabled = useProject((s) => s.sfxEnabled)
  const playing = useTocando()
  const playhead = useProject((s) => s.playhead)

  const elementos = useRef(new Map<string, HTMLAudioElement>())
  const anterior = useRef(playhead)
  const vel = useVelocidadeDaPrevia((s) => s.vel)

  useEffect(() => {
    const antes = anterior.current
    anterior.current = playhead

    if (!playing || !sfxEnabled) return

    // A regra de quem dispara mora em @shared/sfx, onde ela e testada -- aqui
    // sobra so ligar o resultado nos elementos.
    for (const id of sfxParaDisparar(sfxManual, antes, playhead)) {
      const el = elementos.current.get(id)
      if (!el) continue
      el.currentTime = 0
      el.playbackRate = vel
      void el.play().catch(() => undefined)
    }
  }, [playhead, playing, sfxEnabled, sfxManual, vel])

  // Pausar o video cala o que estiver tocando -- senao o som continua sozinho
  // depois que a imagem parou.
  useEffect(() => {
    if (playing) return
    for (const el of elementos.current.values()) {
      el.pause()
      el.currentTime = 0
    }
  }, [playing])

  return (
    <>
      {sfxManual.map((som) =>
        som.url ? (
          <audio
            key={som.id}
            ref={(el) => {
              if (el) elementos.current.set(som.id, el)
              else elementos.current.delete(som.id)
            }}
            src={som.url}
            preload="auto"
            className="hidden"
          />
        ) : null,
      )}
    </>
  )
}

/**
 * Acima disto so um salto recupera -- travada de verdade, nao deriva.
 *
 * Fica ACIMA da tolerancia velha de 0,25s de proposito: ali ela era o unico
 * mecanismo e deixava passar tudo que fosse menor; aqui ela e a ultima linha,
 * porque a deriva pequena ja e corrigida pela velocidade.
 */
const SALTO_SEC = 0.35

/** Quanto a velocidade pode desviar de 1. Dois por cento nao se ouve numa voz. */
const DESVIO_MAX = 0.02

/**
 * A ZONA MORTA da correcao, com histerese.
 *
 * A agulha anda em quadros (1/24 s) e o audio anda continuo, entao a deriva
 * medida treme uns 40 ms o tempo todo -- e a correcao proporcional mexia na
 * velocidade a CADA quadro. Com a velocidade diferente de 1, o Chrome liga o
 * esticador de tempo (que preserva o tom), e ligado sem parar ele deixa a voz
 * chiada e com "glitch de leve". Agora a velocidade fica em 1 exato ate a
 * deriva passar de ENTRA_SEC, corrige com o desvio fixo, e volta a 1 quando
 * cai abaixo de SAI_SEC.
 */
const ENTRA_SEC = 0.06
const SAI_SEC = 0.015

/**
 * Elemento de audio cru, sincronizado com o playhead do store.
 *
 * Serve a narracao e a musica. A musica repete (`loop`) porque a faixa costuma
 * ser mais curta que o video -- o mesmo que o -stream_loop faz no render.
 */
function SyncedAudio({
  url,
  volume = 1,
  loop = false,
}: {
  url: string
  volume?: number
  loop?: boolean
}) {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const playing = useTocando()
  const playhead = useProject((s) => s.playhead)
  const corrigindo = useRef(false)
  // (01/12) O preview em 2x: a faixa vai na mesma velocidade (a correcao fica em cima dela).
  const vel = useVelocidadeDaPrevia((s) => s.vel)

  useEffect(() => {
    const element = audioRef.current
    if (!element) return
    if (playing) {
      /*
       * COMECAR TOCANDO DE ONDE A AGULHA ESTA, e nao de onde a faixa parou.
       *
       * Sem esta linha o play retomava do proprio `currentTime` do elemento,
       * que a tolerancia abaixo deixava ficar para tras -- entao a narracao
       * comecava dessincronizada e assim seguia, porque nada dentro da
       * tolerancia corrigia.
       */
      // So se estiver fora do lugar: parado (e esperando o video) a faixa ja
      // fica na agulha -- ver o efeito abaixo --, e reposicionar de novo aqui
      // atrasava o som uns 100-180ms em relacao a imagem.
      const alvo = useProject.getState().playhead
      if (!loop && Math.abs(element.currentTime - alvo) > 0.03) element.currentTime = alvo
      element.playbackRate = vel
      void element.play().catch(() => undefined)
    } else {
      element.pause()
      element.playbackRate = 1
    }
  }, [playing, loop, vel])

  useEffect(() => {
    const element = audioRef.current
    if (!element) return
    element.volume = Math.min(Math.max(volume, 0), 1)
  }, [volume])

  /*
   * A NARRACAO PERSEGUE A AGULHA. Antes ela so era reposicionada quando passava
   * de 250ms de diferenca -- seis frames -- e dentro disso ninguem corrigia
   * nada. Era o bastante para ouvir uma palavra e ver a onda de outra, e
   * julgar corte por ouvido virava adivinhacao: "o audio no preview as vezes
   * nao bate com a waveform".
   *
   * A tolerancia existia por um motivo real: escrever `currentTime` a cada
   * frame durante a reproducao pica o som. A saida e nao usar a mesma ferramenta
   * para os dois casos.
   *
   * Com loop ligado o currentTime volta para zero sozinho a cada repeticao, e
   * comparar com o playhead traria a faixa de volta ao inicio do video --
   * entao a musica continua fora desta conta.
   */
  useEffect(() => {
    const element = audioRef.current
    if (!element || loop) return

    const deriva = element.currentTime - playhead

    /*
     * PARADO, a posicao e exata. Nao ha reproducao para picar, e e justamente
     * aqui que ele arrasta a agulha procurando a palavra -- errar por 200ms
     * neste momento e errar no unico momento que importa.
     */
    if (!playing) {
      if (Math.abs(deriva) > 0.005) element.currentTime = playhead
      return
    }

    // Saiu de vez (travou, o sistema engasgou): so um salto recupera.
    if (Math.abs(deriva) > SALTO_SEC) {
      element.currentTime = playhead
      element.playbackRate = vel
      return
    }

    /*
     * TOCANDO, a correcao e pela VELOCIDADE e nao por salto.
     *
     * Dois por cento em cima ou embaixo nao se ouve numa voz -- e um salto, em
     * compensacao, se ouve sempre. Assim a faixa volta ao lugar sozinha, sem um
     * clique no meio da narracao.
     */
    if (Math.abs(deriva) > ENTRA_SEC) corrigindo.current = true
    else if (Math.abs(deriva) < SAI_SEC) corrigindo.current = false
    const rate = vel * (corrigindo.current ? (deriva > 0 ? 1 - DESVIO_MAX : 1 + DESVIO_MAX) : 1)
    if (element.playbackRate !== rate) element.playbackRate = rate
  }, [playhead, playing, loop, vel])

  return <audio ref={audioRef} src={url} preload="auto" loop={loop} className="hidden" />
}

/**
 * Tudo que depende do PLAYHEAD, fora do componente que segura o Player.
 *
 * O Preview assinava o playhead direto, e com isso re-renderizava trinta vezes
 * por segundo -- arrastando o <Player> junto na reconciliacao a cada frame que
 * o video andava. Ele so precisava do playhead para duas coisas: mandar o
 * player pular quando a agulha e arrastada, e escolher a janela de cenas a
 * preparar. Nenhuma das duas desenha nada.
 *
 * Entao as duas moram aqui, num componente que retorna null. Ele re-renderiza
 * a cada frame como antes, mas re-renderizar nada e barato -- e o Player parou
 * de ser tocado.
 */
function Sincronia({
  player,
  plan,
  images,
}: {
  player: PlayerRef | null
  plan: ScenePlan | null
  images: readonly ImageAsset[]
}) {
  const playhead = useProject((s) => s.playhead)
  // O play APERTADO (e nao o "tocando de verdade"): e ele que manda no player.
  const playing = useProject((s) => s.playing)
  const setPlayhead = useProject((s) => s.setPlayhead)
  const setPlaying = useProject((s) => s.setPlaying)

  /*
   * Prepara as proximas cenas -- print e clipe -- antes de elas entrarem.
   *
   * Medido: TODA <img> nasce dentro do player com complete=false. O player, ao
   * contrario do render, nao espera imagem nenhuma -- entao no primeiro frame
   * do bloco novo a imagem ainda nao pintou e o preto do fundo aparece. E o
   * piscar que so existe no preview.
   *
   * A janela e curta de proposito. Uma imagem de 1242x2208 decodificada ocupa
   * ~11MB; segurar as 46 de um projeto seriam 500MB de bitmap so para evitar um
   * frame preto. Cinco a frente cobrem qualquer corte com folga.
   */
  const decodificadas = useRef(new Map<string, HTMLImageElement | HTMLVideoElement>())
  const blocoAtual = plan
    ? Math.max(
        plan.scenes.findIndex((scene) => playhead >= scene.start && playhead < scene.end),
        0,
      )
    : 0

  useEffect(() => {
    if (!plan) return

    /*
     * O CLIPE TAMBEM PRECISA DISTO, e por muito mais tempo que o print.
     *
     * Ate aqui a janela so preparava <img>, e nos projetos feitos de clipes o
     * preto continuava aparecendo a cada troca de bloco -- um <video> que nasce
     * na hora ainda tem que baixar, abrir e procurar o quadro certo antes de
     * pintar qualquer coisa, e ate la o que se ve e o fundo.
     *
     * Um print e uma URL so; um clipe precisa tambem do instante em que o bloco
     * entra, porque e ESSE quadro que tem que estar pronto -- deixar o
     * decodificador parado no segundo zero de um clipe que comeca aos 4s nao
     * adianta nada.
     */
    /*
     * A janela do CLIPE e um pouco mais curta que a do print.
     *
     * Um print preparado custa memoria e nada mais: decodifica uma vez e fica
     * quieto. Um clipe preparado e um decodificador de video ABERTO, e muitos
     * deles disputam com o player o mesmo hardware.
     *
     * Ja esteve em dois, o que era apertado demais: junto com a cama limitada,
     * foi o que trouxe o flash de volta. A razao dada era um travamento de 24
     * quadros por segundo -- que depois se revelou a taxa CHEIA da composicao.
     * Quatro cobrem as proximas trocas com folga sem abrir meia duzia de
     * decodificadores de uma vez.
     */
    const CLIPES_A_FRENTE = 4
    const PRINTS_A_FRENTE = 6

    const janela = plan.scenes.slice(blocoAtual, blocoAtual + PRINTS_A_FRENTE).flatMap((scene, i) => {
      const asset = images[scene.imageIndex]
      if (!asset?.url) return []
      const video = asset.kind === 'video'
      if (video && i > CLIPES_A_FRENTE) return []
      return [{ url: asset.url, video, de: scene.sourceStart ?? 0 }]
    })

    const cache = decodificadas.current
    for (const item of janela) {
      if (cache.has(item.url)) continue

      if (item.video) {
        const clipe = document.createElement('video')
        clipe.preload = 'auto'
        clipe.muted = true
        clipe.src = item.url
        // Fora do DOM e mudo: ninguem ve nem ouve isto. So existe para o
        // decodificador chegar no quadro antes do bloco chegar nele.
        clipe.currentTime = item.de
        cache.set(item.url, clipe)
        continue
      }

      const img = new Image()
      img.src = item.url
      cache.set(item.url, img)
      // decode() rejeita se a imagem for trocada no meio; nao ha o que fazer
      // alem de deixar o player carregar sozinho, como fazia antes.
      void img.decode().catch(() => undefined)
    }

    // Solta o que ficou para tras: manter tudo decodificado estoura a memoria.
    const vivas = new Set(janela.map((item) => item.url))
    for (const [url, elemento] of cache) {
      if (vivas.has(url)) continue
      // O <video> nao basta soltar da lista: sem largar a fonte, o buffer dele
      // fica na memoria ate o coletor passar, e um projeto de clipes tem muitos.
      if (elemento instanceof HTMLVideoElement) {
        elemento.removeAttribute('src')
        elemento.load()
      }
      cache.delete(url)
    }
  }, [plan, images, blocoAtual])

  /*
   * O ultimo frame que o PROPRIO player anunciou.
   *
   * Os dois lados escrevem no playhead: o player avisa cada frame que passa, e
   * o store manda o player pular quando ele arrasta a agulha. Sem saber de onde
   * veio a mexida, os dois entravam em rebote -- o player emitia o frame 90, o
   * store guardava 3,0s, e o efeito abaixo comparava isso com o frame que o
   * player JA estava tocando (91 ou 92) e mandava voltar para 90. Trinta vezes
   * por segundo, e esse puxao para tras que aparece como tremor na imagem.
   *
   * Guardando o numero que o player anunciou, a volta e reconhecida e ignorada.
   * O arraste da agulha traz um numero que o player nao anunciou, entao continua
   * fazendo o player pular -- inclusive com o video tocando.
   */
  const frameDoPlayer = useRef<number | null>(null)

  // O store e a fonte da verdade do playhead; o player segue.
  useEffect(() => {
    if (!player) return
    const target = Math.round(playhead * VIDEO_FPS)
    if (frameDoPlayer.current === target) return
    if (Math.abs(player.getCurrentFrame() - target) > 1) {
      player.seekTo(target)
    }
  }, [player, playhead])

  useEffect(() => {
    if (!player) return
    if (playing) void player.play()
    else player.pause()
  }, [player, playing])

  // E o player devolve a posicao enquanto toca.
  useEffect(() => {
    if (!player) return

    const onFrame = (event: { detail: { frame: number } }): void => {
      // Anota antes de escrever no store: o efeito de sincronizacao roda logo
      // em seguida e precisa reconhecer este numero como sendo dele.
      frameDoPlayer.current = event.detail.frame
      setPlayhead(event.detail.frame / VIDEO_FPS)
    }
    const onPause = (): void => {
      useEspera.setState({ esperando: false })
      setPlaying(false)
    }
    const onEnded = (): void => {
      useEspera.setState({ esperando: false })
      setPlaying(false)
    }
    // O video pediu espera / ficou pronto: o audio para e volta junto.
    const onWaiting = (): void => useEspera.setState({ esperando: true })
    const onResume = (): void => useEspera.setState({ esperando: false })

    player.addEventListener('frameupdate', onFrame)
    player.addEventListener('pause', onPause)
    player.addEventListener('ended', onEnded)
    player.addEventListener('waiting', onWaiting)
    player.addEventListener('resume', onResume)
    return () => {
      player.removeEventListener('frameupdate', onFrame)
      player.removeEventListener('pause', onPause)
      player.removeEventListener('ended', onEnded)
      player.removeEventListener('waiting', onWaiting)
      player.removeEventListener('resume', onResume)
      useEspera.setState({ esperando: false })
    }
  }, [player, setPlayhead, setPlaying])

  return null
}

/**
 * O volume de um trecho no instante `local` (segundos desde o comeco dele): o
 * ganho em dB e as rampas de fade, o mesmo envelope do render. O <audio> nao
 * passa de 1 -- ganho positivo so se ouve no MP4.
 */
function volumeDoTrecho(
  t: { gainDb: number; fadeInSec: number; fadeOutSec: number; durationSec: number; inicioSec: number; usarSec: number | null },
  local: number,
  /** Ducking do trecho neste instante + o desconto do nivel do preview (som-do-preview.ts), em dB. */
  extraDb = 0,
): number {
  const toca = duracaoDoTrecho(t)
  const entrada = Math.min(t.fadeInSec, toca)
  const saida = Math.min(t.fadeOutSec, toca)
  let envelope = 1
  if (entrada > 0 && local < entrada) envelope = Math.max(0, local / entrada)
  if (saida > 0 && local > toca - saida) envelope = Math.min(envelope, Math.max(0, (toca - local) / saida))
  return Math.min(1, Math.max(0, 10 ** ((t.gainDb + extraDb) / 20) * envelope))
}

/**
 * As faixas de audio tocando no preview, cada trecho no instante dele.
 *
 * Diferente do SFX, que e um disparo, a musica ACOMPANHA a agulha: pular para
 * o meio de um trecho tem que tocar daquele ponto, e nao do comeco. Cada
 * trecho e um <audio> que segue o tempo do preview -- dentro do trecho ele toca
 * no ponto certo do arquivo (com os fades e o volume), fora dele fica calado.
 */
function TrilhasPreview() {
  const trilhas = useProject((s) => s.trilhas)
  const mudas = useProject((s) => s.faixasMudas.audio)
  const playing = useTocando()
  const playhead = useProject((s) => s.playhead)
  const vel = useVelocidadeDaPrevia((s) => s.vel)
  const elementos = useRef(new Map<string, HTMLAudioElement>())

  // O equilibrio do render (a narracao aqui toca crua, la vai a -14 LUFS) e o
  // mesmo envelope de ducking dele. Ver som-do-preview.ts.
  const vozPath = useProject((s) => s.audio?.path)
  const duracaoDaVoz = useProject((s) => s.audio?.durationSec)
  const words = useProject((s) => s.transcript?.words)
  const ajuste = useAjusteDasFaixas(vozPath, trilhas.map((t) => t.path))
  const ducking = useDucking(trilhas, words, duracaoDaVoz)
  const extraDb = (t: (typeof trilhas)[number], local: number): number => ajuste(t.path) + ducking(t.ducking, t.at + local)

  /*
   * QUEM TOCA E QUANDO segue a agulha; o volume segue o relogio do audio.
   *
   * "Em alguns momentos o audio fica meio chiado, ou da uns glitch de leve."
   * Eram duas coisas: o volume era escrito por dois lados -- pela agulha e por
   * um relogio -- com valores um pouco diferentes durante o fade, e o volume
   * ficava pulando entre eles (o chiado). E qualquer descompasso acima de
   * 0,3 s virava um SALTO no audio (o glitch). Agora so o relogio escreve o
   * volume, e descompasso pequeno se corrige acelerando ou freando o audio uns
   * 4% -- inaudivel --, deixando o salto para quando o player realmente trava.
   */
  useEffect(() => {
    for (const t of trilhas) {
      const el = elementos.current.get(t.id)
      if (!el) continue
      const toca = duracaoDoTrecho(t)
      const dentro = playhead >= t.at && playhead < t.at + toca
      if (!playing || !dentro || mudas.includes(t.faixa)) {
        if (!el.paused) el.pause()
        el.playbackRate = 1
        continue
      }
      const alvo = t.inicioSec + (playhead - t.at)
      if (el.paused) {
        el.currentTime = alvo
        el.playbackRate = vel
        el.volume = volumeDoTrecho(t, playhead - t.at, extraDb(t, playhead - t.at))
        void el.play().catch(() => undefined)
        continue
      }
      const atraso = el.currentTime - alvo
      if (Math.abs(atraso) > 0.5) {
        el.currentTime = alvo
        el.playbackRate = vel
      } else if (Math.abs(atraso) > ENTRA_SEC) {
        // Mesma zona morta da narracao: velocidade em 1 exato quase sempre (vezes o 2x do preview).
        const rate = vel * (atraso > 0 ? 0.97 : 1.03)
        if (el.playbackRate !== rate) el.playbackRate = rate
      } else if (Math.abs(atraso) < SAI_SEC && el.playbackRate !== vel) {
        el.playbackRate = vel
      }
    }
  }, [trilhas, playing, playhead, mudas, ajuste, ducking, vel])

  /*
   * O VOLUME, pelo tempo do proprio <audio>, a cada 40 ms. Tocando do frame 0,
   * o fade de entrada comeca em 0 e a agulha demora a andar enquanto o player
   * carrega -- seguindo a agulha, o som ficava mudo.
   */
  useEffect(() => {
    if (!playing) return
    const id = window.setInterval(() => {
      for (const t of trilhas) {
        const el = elementos.current.get(t.id)
        if (!el || el.paused || mudas.includes(t.faixa)) continue
        const local = el.currentTime - t.inicioSec
        const v = volumeDoTrecho(t, local, extraDb(t, local))
        // Escrever o mesmo valor de novo nao custa, mas escrever um quase igual
        // a cada 40 ms e o que fazia o volume tremer. A folga e RELATIVA (1%,
        // ~0,1 dB): com o desconto do nivel a musica toca perto de 0,03, e a
        // folga fixa de 0,003 la era 1 dB de degrau numa rampa.
        if (Math.abs(el.volume - v) > Math.max(v * 0.01, 0.0002)) el.volume = v
      }
    }, 40)
    return () => window.clearInterval(id)
  }, [playing, trilhas, mudas, ajuste, ducking])

  return (
    <>
      {trilhas.map((t) =>
        t.url ? (
          <audio
            key={t.id}
            ref={(el) => {
              if (el) elementos.current.set(t.id, el)
              else elementos.current.delete(t.id)
            }}
            src={t.url}
            preload="auto"
            className="hidden"
          />
        ) : null,
      )}
    </>
  )
}
