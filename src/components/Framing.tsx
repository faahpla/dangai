import { useCallback, useEffect, useRef } from 'react'
import { travaDeEixo } from './eixo'
import { LocateFixed, ScanFace } from 'lucide-react'
import { medidasDo, type Formato, type ImageAsset } from '@shared/contract'
import { moverAJanela, tamanhoDaInteira, type ZoomDoBloco } from '@shared/mover-imagem'
import { useProject } from '@/store/project'

/**
 * A proporcao do quadro em que esta imagem vai cair.
 *
 * Era constante, e com isso a janela de enquadrar desenhava 9:16 mesmo num
 * projeto horizontal -- mostrando ao usuario um recorte que o render nao faria.
 */
export function proporcaoDoQuadro(formato: Formato): number {
  const { width, height } = medidasDo(formato)
  return width / height
}

/**
 * Escolha do enquadramento: a imagem inteira com a janela 9:16 por cima, que se
 * arrasta ate o pedaco certo aparecer.
 *
 * Um print 16:9 perde 68% da largura ao virar 9:16. Sem este controle o app
 * sempre pegava o terco central -- que e onde o personagem menos costuma estar
 * num frame de anime.
 */
/** Largura/altura da miniatura, que e a imagem como ela e (a inteira guarda as medidas da montagem). */
const proporcoes = new Map<string, number>()
export function proporcaoDaMiniatura(src: string | undefined): number | null {
  if (!src) return null
  const sabida = proporcoes.get(src)
  if (sabida !== undefined) return sabida
  const img = new Image()
  img.onload = () => proporcoes.set(src, img.naturalWidth / Math.max(img.naturalHeight, 1))
  img.src = src
  if (img.complete && img.naturalHeight > 0) return img.naturalWidth / img.naturalHeight
  return null
}

/**
 * A imagem INTEIRA no lugar para onde ele esta levando, enquanto a mao anda: a
 * montagem de verdade (ela sobre ela mesma borrada) e refeita quando ele solta.
 */
export function InteiraNoLugar({ image, quadro, zoom, espelhar = false }: { image: ImageAsset; quadro: number; zoom?: ZoomDoBloco; espelhar?: boolean }) {
  const t = tamanhoDaInteira(proporcaoDaMiniatura(image.thumbnail) ?? quadro, quadro)
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden bg-black" style={{ transform: espelhar ? 'scaleX(-1)' : undefined }}>
      <div
        className="absolute inset-0"
        style={
          zoom && zoom.escala > 1
            ? { transform: `scale(${zoom.escala})`, transformOrigin: `${zoom.origem.x * 100}% ${zoom.origem.y * 100}%` }
            : undefined
        }
      >
        <img src={image.thumbnail} alt="" draggable={false} className="absolute inset-0 h-full w-full scale-110 object-cover opacity-55 blur-lg" />
        <img
          src={image.thumbnail}
          alt=""
          draggable={false}
          className="absolute"
          style={{
            left: `${image.focusX * (1 - t.w) * 100}%`,
            top: `${image.focusY * (1 - t.h) * 100}%`,
            width: `${t.w * 100}%`,
            height: `${t.h * 100}%`,
          }}
        />
      </div>
    </div>
  )
}

/**
 * Onde este bloco cai na linha do tempo, e de que ponto do clipe ele parte.
 *
 * E o que deixa a caixa mostrar o quadro que o preview esta mostrando. Sem
 * isto ela so tem a miniatura -- que sai do MEIO do clipe e raramente e o
 * instante em que ele esta enquadrando.
 */
export interface TrechoNaTimeline {
  inicio: number
  fim: number
  /** `sourceStart` da metade de cima, `sourceStartB` da de baixo. */
  entrada: number
  /** (2.21) A velocidade do bloco: o clipe anda `vel` segundos por segundo do video. */
  vel?: number
}

export function Framing({
  image,
  trecho,
  alturaMax = 150,
  zoom,
  parte = 1,
}: {
  image: ImageAsset
  trecho?: TrechoNaTimeline
  /**
   * O zoom fixo do bloco: com ele acima de 100%, um retangulo tracejado dentro
   * do recorte mostra o que fica no quadro -- e arrastar o retangulo escolhe
   * para onde o zoom aponta.
   */
  zoom?: ZoomDoBloco & { onOrigem: (o: { x: number; y: number }) => void; onZoom: (z: ZoomDoBloco) => void }
  /**
   * A caixa nunca passa desta altura. Na largura da coluna, um clipe deitado
   * dava uns 230px e um print em pe passava de 600 -- o painel inteiro so para
   * mirar um retangulo.
   */
  alturaMax?: number
  /**
   * A proporcao do pedaco da tela em que a imagem cai, dividida pela da tela
   * (2 = a metade de cima ou de baixo). O recorte desenhado e o que aparece.
   */
  parte?: number
}) {
  const setImageFocus = useProject((s) => s.setImageFocus)
  const commitImageFocus = useProject((s) => s.commitImageFocus)
  const formato = useProject((s) => s.formato)
  const boxRef = useRef<HTMLDivElement | null>(null)

  const TARGET_RATIO = proporcaoDoQuadro(formato) * parte

  const ratio = image.width / image.height
  // Fracao da imagem que sobra dentro do quadro vertical. Um dos dois eixos e
  // sempre 1: o corte acontece so no lado que sobra.
  const cropWidth = ratio > TARGET_RATIO ? TARGET_RATIO / ratio : 1
  const cropHeight = ratio > TARGET_RATIO ? 1 : ratio / TARGET_RATIO

  const slackX = 1 - cropWidth
  const slackY = 1 - cropHeight
  const adjustable = slackX > 0.001 || slackY > 0.001

  /*
   * SHIFT ANDA RETO (ver ./eixo): com Shift o recorte anda pelo QUANTO a mao
   * andou, a partir de onde ele estava quando o Shift entrou -- e nao pula
   * para o ponteiro. Sem Shift, o ponteiro continua marcando o centro.
   */
  const inicio = useRef<{ x: number; y: number; fx: number; fy: number; shift: boolean } | null>(null)
  const trava = useRef(travaDeEixo())

  const focusFromPointer = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const box = boxRef.current
      if (!box) return

      const rect = box.getBoundingClientRect()
      // O ponteiro marca o centro do recorte; a conta desconta meia janela e
      // normaliza pela folga que existe naquele eixo.
      const x = (event.clientX - rect.left) / rect.width
      const y = (event.clientY - rect.top) / rect.height

      let i = inicio.current
      // O Shift entrou ou saiu no meio do arraste: recomeca a conta dali, sem pulo.
      if (i && i.shift !== event.shiftKey) {
        const atual = useProject.getState().images.find((m) => m.id === image.id)
        i = { x: event.clientX, y: event.clientY, fx: atual?.focusX ?? image.focusX, fy: atual?.focusY ?? image.focusY, shift: event.shiftKey }
        inicio.current = i
        trava.current = travaDeEixo()
      }
      if (event.shiftKey && i) {
        const d = trava.current(event.clientX - i.x, event.clientY - i.y, true)
        const preso = (v: number): number => Math.min(Math.max(v, 0), 1)
        setImageFocus(
          image.id,
          slackX > 0 ? preso(i.fx + d.dx / rect.width / slackX) : 0.5,
          slackY > 0 ? preso(i.fy + d.dy / rect.height / slackY) : 0.5,
        )
        return
      }
      setImageFocus(
        image.id,
        slackX > 0 ? (x - cropWidth / 2) / slackX : 0.5,
        slackY > 0 ? (y - cropHeight / 2) / slackY : 0.5,
      )
    },
    [image.id, cropWidth, cropHeight, slackX, slackY, setImageFocus],
  )

  if (!adjustable && !zoom) {
    return (
      <p className="text-[11px] leading-relaxed text-ink-3">
        {image.kind === 'video' ? 'Este clipe' : 'Esta imagem'} já tem o formato do vídeo. Use o zoom
        abaixo para aproximar.
      </p>
    )
  }
  if (!adjustable && zoom) return <SemFolga image={image} zoom={zoom} quadro={TARGET_RATIO} alturaMax={alturaMax} trecho={trecho} />

  return (
    <div className="flex flex-col gap-1">
      <div
        ref={boxRef}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          inicio.current = { x: event.clientX, y: event.clientY, fx: image.focusX, fy: image.focusY, shift: event.shiftKey }
          trava.current = travaDeEixo()
          // Com Shift o clique nao pula o recorte para o ponteiro: so o arrastar move, num eixo.
          if (!event.shiftKey) focusFromPointer(event)
        }}
        onPointerMove={(event) => {
          if (event.buttons === 1) focusFromPointer(event)
        }}
        onPointerUp={() => void commitImageFocus(image.id)}
        onPointerCancel={() => void commitImageFocus(image.id)}
        style={{
          aspectRatio: `${image.width} / ${image.height}`,
          width: `min(100%, ${Math.round((alturaMax * image.width) / image.height)}px)`,
        }}
        className="relative mx-auto cursor-move select-none overflow-hidden rounded-sm border border-line bg-black"
      >
        {/*
          O QUADRO DA AGULHA, e nao a miniatura.

          A miniatura sai do meio do clipe e fica parada. Enquadrar olhando para
          ela era enquadrar outro instante: no clipe dele o personagem estava
          do lado direito na miniatura e do esquerdo no quadro que o preview
          mostrava -- "quero que o negocio pra eu centralizar manualmente
          acompanhe o preview".

          Usa o arquivo ORIGINAL (`urlSource`), e nao o recortado: a caixa e a
          fonte inteira com a janela por cima, e o recortado ja e so a janela.
        */}
        {image.kind === 'video' && image.urlSource && trecho ? (
          <QuadroDaAgulha src={image.urlSource} trecho={trecho} />
        ) : (
          <img src={image.thumbnail} alt="" className="h-full w-full" draggable={false} />
        )}

        {/* O que fica de fora escurece; o que entra no video fica limpo. */}
        <div
          style={{
            left: `${image.focusX * slackX * 100}%`,
            top: `${image.focusY * slackY * 100}%`,
            width: `${cropWidth * 100}%`,
            height: `${cropHeight * 100}%`,
            boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.62)',
          }}
          className="pointer-events-none absolute border border-accent"
        >
          {zoom && zoom.escala > 1.001 && (
            <div
              title="O que fica no quadro com o zoom. Arraste para escolher para onde ele aponta (com Shift, anda reto)."
              onPointerDown={(event) => {
                event.stopPropagation()
                const caixa = event.currentTarget.parentElement?.getBoundingClientRect()
                if (!caixa) return
                const sobra = 1 - 1 / zoom.escala
                const x0 = event.clientX
                const y0 = event.clientY
                const o0 = zoom.origem
                const travaDoZoom = travaDeEixo()
                const mover = (e: PointerEvent): void => {
                  // Shift: anda reto, num lado so (ver ./eixo).
                  const d = travaDoZoom(e.clientX - x0, e.clientY - y0, e.shiftKey)
                  const nx = o0.x + d.dx / caixa.width / sobra
                  const ny = o0.y + d.dy / caixa.height / sobra
                  zoom.onOrigem({
                    x: Math.round(Math.min(Math.max(nx, 0), 1) * 1000) / 1000,
                    y: Math.round(Math.min(Math.max(ny, 0), 1) * 1000) / 1000,
                  })
                }
                const fim = (): void => {
                  window.removeEventListener('pointermove', mover)
                  window.removeEventListener('pointerup', fim)
                }
                window.addEventListener('pointermove', mover)
                window.addEventListener('pointerup', fim)
              }}
              style={{
                left: `${zoom.origem.x * (1 - 1 / zoom.escala) * 100}%`,
                top: `${zoom.origem.y * (1 - 1 / zoom.escala) * 100}%`,
                width: `${100 / zoom.escala}%`,
                height: `${100 / zoom.escala}%`,
              }}
              className="pointer-events-auto absolute cursor-move border border-dashed border-white/90 bg-white/5"
            />
          )}
        </div>
      </div>

      <div className="flex items-baseline justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            setImageFocus(image.id, 0.5, 0.5)
            void commitImageFocus(image.id)
          }}
          title="Volta o enquadramento para o meio da imagem"
          className="-ml-1.5 flex items-center gap-1 rounded-sm px-1.5 py-0.5 text-[11px] text-ink-3 transition-colors duration-150 hover:bg-white/[0.05] hover:text-ink-2"
        >
          <LocateFixed size={11} strokeWidth={1.5} />
          Centralizar
        </button>

        {/* Dizer que mexeu importa mais que ter mexido: sem isto o usuario
            descobriria o enquadramento novo so no video pronto. */}
        {image.focusAuto && (
          <span
            title="O app achou um rosto e enquadrou por ele. Arraste para assumir o controle."
            className="flex items-center gap-1 text-[11px] text-accent"
          >
            <ScanFace size={11} strokeWidth={1.5} />
            pelo rosto
          </span>
        )}
      </div>
    </div>
  )
}

/**
 * (2.30) O QUE JA TEM O FORMATO DO VIDEO: "eu nao tenho a liberdade de ajustar
 * manualmente por que?". Aqui se arrasta o retangulo do que fica no quadro, e
 * ele encolhe so o necessario (e a imagem que cresce, no video). A imagem
 * inteira muda de lugar sobre o fundo dela.
 */
function SemFolga({
  image,
  zoom,
  quadro,
  alturaMax,
  trecho,
}: {
  image: ImageAsset
  zoom: ZoomDoBloco & { onZoom: (z: ZoomDoBloco) => void }
  quadro: number
  alturaMax: number
  trecho?: TrechoNaTimeline
}) {
  const setImageFocus = useProject((s) => s.setImageFocus)
  const commitImageFocus = useProject((s) => s.commitImageFocus)
  const inteira = image.inteira === true
  const lado = 1 / zoom.escala
  const mexido = zoom.escala > 1.001 || (inteira && (image.focusX !== 0.5 || image.focusY !== 0.5))

  const pegar = (event: React.PointerEvent<HTMLDivElement>): void => {
    if (event.button !== 0) return
    event.preventDefault()
    const caixa = event.currentTarget.getBoundingClientRect()
    const x0 = event.clientX
    const y0 = event.clientY
    const inicio: ZoomDoBloco = { escala: zoom.escala, origem: zoom.origem }
    const [fx0, fy0] = [image.focusX, image.focusY]
    const t = tamanhoDaInteira(proporcaoDaMiniatura(image.thumbnail) ?? quadro, quadro)
    const trava = travaDeEixo()
    let moveu = false
    const mover = (e: PointerEvent): void => {
      if (!moveu && Math.hypot(e.clientX - x0, e.clientY - y0) < 3) return
      moveu = true
      const d = trava(e.clientX - x0, e.clientY - y0, e.shiftKey)
      const dx = d.dx / caixa.width
      const dy = d.dy / caixa.height
      if (inteira) setImageFocus(image.id, t.w < 0.999 ? fx0 + dx / (1 - t.w) : fx0, t.h < 0.999 ? fy0 + dy / (1 - t.h) : fy0)
      else zoom.onZoom(moverAJanela(inicio, dx, dy))
    }
    const fim = (): void => {
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', fim)
      window.removeEventListener('pointercancel', fim)
      if (inteira && moveu) void commitImageFocus(image.id)
    }
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', fim)
    window.addEventListener('pointercancel', fim)
  }

  return (
    <div className="flex flex-col gap-1">
      <div
        onPointerDown={pegar}
        data-sem-folga
        title={inteira ? 'Arraste a imagem para o lugar dela no quadro (com Shift, anda reto)' : 'Arraste o retângulo: ele encolhe só o necessário, e a imagem cresce no vídeo (com Shift, anda reto)'}
        style={{ aspectRatio: `${quadro}`, width: `min(100%, ${Math.round(alturaMax * quadro)}px)` }}
        className="relative mx-auto cursor-move select-none overflow-hidden rounded-sm border border-line bg-black"
      >
        {inteira ? (
          <InteiraNoLugar image={image} quadro={quadro} />
        ) : image.kind === 'video' && image.urlSource && trecho ? (
          <QuadroDaAgulha src={image.urlSource} trecho={trecho} />
        ) : (
          <img src={image.thumbnail} alt="" className="pointer-events-none h-full w-full" draggable={false} />
        )}
        <div
          className="pointer-events-none absolute border border-accent"
          style={{
            left: `${zoom.origem.x * (1 - lado) * 100}%`,
            top: `${zoom.origem.y * (1 - lado) * 100}%`,
            width: `${lado * 100}%`,
            height: `${lado * 100}%`,
            boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.62)',
          }}
        />
      </div>
      <button
        type="button"
        disabled={!mexido}
        onClick={() => {
          zoom.onZoom({ escala: 1, origem: { x: 0.5, y: 0.5 } })
          if (inteira && (image.focusX !== 0.5 || image.focusY !== 0.5)) {
            setImageFocus(image.id, 0.5, 0.5)
            void commitImageFocus(image.id)
          }
        }}
        title="Volta ao meio, em 100%"
        className="-ml-1.5 flex items-center gap-1 self-start rounded-sm px-1.5 py-0.5 text-[11px] text-ink-3 transition-colors duration-150 hover:bg-white/[0.05] hover:text-ink-2 disabled:opacity-40"
      >
        <LocateFixed size={11} strokeWidth={1.5} />
        Centralizar
      </button>
    </div>
  )
}

/**
 * Um <video> que anda junto com a agulha, dentro do trecho deste bloco.
 *
 * PARADO, o quadro e exato: e parado que ele enquadra, e errar o instante ali
 * e mostrar outro quadro. TOCANDO, o video toca por conta propria e so e
 * reposicionado quando se afasta mais de 150ms -- buscar a cada quadro num
 * arquivo em resolucao cheia engasga, e o que ele precisa ver durante a
 * reproducao e o movimento, nao o quadro exato.
 *
 * Fora do trecho a caixa para na borda dele (o primeiro ou o ultimo quadro que
 * o bloco usa), porque e so esse pedaco do clipe que o enquadramento afeta.
 */
function QuadroDaAgulha({ src, trecho }: { src: string; trecho: TrechoNaTimeline }) {
  const ref = useRef<HTMLVideoElement | null>(null)
  const playhead = useProject((s) => s.playhead)
  const playing = useProject((s) => s.playing)

  const duracao = Math.max(trecho.fim - trecho.inicio, 0)
  const noTrecho = playhead >= trecho.inicio && playhead < trecho.fim
  const alvo = trecho.entrada + Math.min(Math.max(playhead - trecho.inicio, 0), duracao) * (trecho.vel ?? 1)

  // O video pode terminar de carregar depois que a agulha ja se moveu.
  const alvoAtual = useRef(alvo)
  alvoAtual.current = alvo

  const posicionar = useCallback((video: HTMLVideoElement, t: number, folga: number) => {
    // Um quadro antes do fim: pedir o instante exato do fim deixa a tela preta.
    const limite = Number.isFinite(video.duration) ? Math.max(video.duration - 0.05, 0) : t
    const destino = Math.min(t, limite)
    if (Math.abs(video.currentTime - destino) > folga) video.currentTime = destino
  }, [])

  useEffect(() => {
    const video = ref.current
    if (!video) return
    if (playing && noTrecho) {
      posicionar(video, alvo, 0.15)
      if (video.paused) void video.play().catch(() => undefined)
    } else {
      if (!video.paused) video.pause()
      posicionar(video, alvo, 0.01)
    }
  }, [alvo, playing, noTrecho, posicionar])

  return (
    <video
      ref={ref}
      src={src}
      muted
      playsInline
      preload="auto"
      onLoadedMetadata={(event) => posicionar(event.currentTarget, alvoAtual.current, 0.01)}
      // object-fill, como a <img>: a caixa ja tem a proporcao da fonte, e a
      // janela rosa e medida contra ela -- qualquer outro encaixe a desalinharia.
      className="pointer-events-none h-full w-full object-fill"
    />
  )
}
