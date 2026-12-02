import { useCallback, useEffect, useRef } from 'react'
import { travaDeEixo } from './eixo'
import { CAMERA_SCALE_MAX, medidasDo, type CameraFrame, type ImageAsset } from '@shared/contract'
import { folgaDaCamera, fonteDaCamera, janelaDaCamera } from '@shared/camera'
import { useProject } from '@/store/project'

/**
 * A midia do bloco, parada, para enquadrar em cima dela.
 *
 * Print e clipe chegam os dois em `image.url`, mas um e imagem e o outro e um
 * mp4 -- e `<img src="...mp4">` nao desenha nada, so o icone de arquivo
 * quebrado. Foi o que apareceu na primeira versao disto, num projeto feito
 * inteiro de clipes: "consigo nem ver oq vou fazer".
 *
 * O CLIPE ACOMPANHA A AGULHA. Ate a v1.27 ele parava no instante em que o bloco
 * comeca e ficava la: as duas pontas mostravam o mesmo quadro, e andar na
 * timeline para ver onde a cena termina nao mudava nada aqui. Enquadrar o fim
 * de um movimento olhando o comeco dele e enquadrar no escuro -- "nao consigo
 * ver exatamente onde eu tenho que colocar pois nao acompanho o preview".
 */
function Midia({
  image,
  url,
  instante,
  style,
}: {
  image: ImageAsset
  /** Pode ser o ORIGINAL, e nao o recorte 9:16 -- quem decide e fonteDaCamera. */
  url: string
  /** Segundo do CLIPE que este quadro mostra. */
  instante: number
  style: React.CSSProperties
}) {
  const ref = useRef<HTMLVideoElement | null>(null)

  /*
   * Procurar o quadro so depois que o navegador sabe a duracao.
   *
   * Antes dos metadados, atribuir `currentTime` nao faz nada e o pedido se
   * perde em silencio -- por isso o mesmo ajuste acontece no `onLoadedMetadata`
   * e aqui, a cada mudanca de instante.
   */
  useEffect(() => {
    const video = ref.current
    if (!video || video.readyState === 0) return
    // Um quadro de folga: a agulha anda em passos menores que o frame, e pedir
    // um seek para o mesmo lugar so faz o decodificador trabalhar a toa.
    if (Math.abs(video.currentTime - instante) < 0.02) return
    video.currentTime = instante
  }, [instante])

  if (image.kind === 'video') {
    return (
      <video
        ref={ref}
        src={url}
        muted
        playsInline
        preload="metadata"
        onLoadedMetadata={(event) => {
          event.currentTarget.currentTime = instante
        }}
        style={style}
      />
    )
  }
  return <img src={url} alt="" draggable={false} style={style} />
}

/**
 * O enquadramento de uma das pontas da camera livre.
 *
 * Mostra o quadro 9:16 inteiro, escurecido, e por cima o RETANGULO do que vai
 * aparecer naquele instante -- com a midia em brilho normal dentro dele.
 * Arrastar move; o slider aproxima.
 *
 * A conta que liga o retangulo ao video:
 *
 *   o render aplica `scale(s) translate(x%, y%)`, entao um ponto p da imagem
 *   aparece em s * (p + x/100). Fica visivel quem cai dentro do quadro, ou
 *   seja |s * (p + x/100)| <= 0.5. Isolando p:
 *
 *     lado do retangulo = 1/s
 *     canto esquerdo    = 0.5 - x/100 - 0.5/s
 *
 * Desenhar o retangulo e aplicar essa formula; arrastar e resolve-la ao
 * contrario. Por isso ela mora aqui e em mais lugar nenhum -- duas contas
 * parecidas divergem, e ai o retangulo passa a mentir sobre o video.
 */
export function Camera({
  image,
  camera,
  instante,
  value,
  onChange,
  label,
  aoMexer,
  aspectoDoQuadro: aspectoPedido,
}: {
  image: ImageAsset
  /** A camera inteira, so para saber se ela enquadra o original ou o recorte. */
  camera: { source?: boolean }
  /** Segundo do CLIPE que este quadro mostra -- segue a agulha quando ela esta neste bloco. */
  instante: number
  value: CameraFrame
  onChange: (frame: CameraFrame) => void
  label: string
  /**
   * Leva a agulha para o instante que ESTE quadro descreve.
   *
   * Sem isto o preview discordava do retangulo, e com razao: "Comeca em" e o
   * primeiro frame do bloco, mas a agulha costuma estar no meio dele, onde o
   * enquadramento ja avancou parte do caminho ate a outra ponta. Os dois nao
   * tinham como concordar, e nada na tela dizia por que.
   *
   * O "Trecho do clipe" ja fazia isso a cada arrasto, pelo mesmo motivo.
   */
  aoMexer: () => void
  /**
   * O quadro que esta camera preenche, quando nao e o do video inteiro. Na tela
   * dividida cada metade e um quadro proprio (1080x960).
   */
  aspectoDoQuadro?: number
}) {
  /* O quadro em que este enquadramento vai cair -- vertical ou horizontal. */
  const formato = useProject((s) => s.formato)
  const quadro = medidasDo(formato)
  const aspectoDoQuadro = aspectoPedido ?? quadro.width / quadro.height

  const caixaRef = useRef<HTMLDivElement | null>(null)
  const arrasto = useRef<{ x: number; y: number; de: CameraFrame } | null>(null)
  const trava = useRef(travaDeEixo())

  /*
   * O QUADRO MOSTRADO E A FONTE INTEIRA, e nao mais o recorte 9:16.
   *
   * Era ali que estava o limite que ele descreveu: com um personagem na ponta
   * esquerda e outro na direita de um clipe 16:9, nao havia como ir de um ao
   * outro porque a tela nunca mostrou nada alem do terco central. Mostrando o
   * arquivo como ele e, o retangulo passeia pelo quadro todo.
   */
  const fonte = fonteDaCamera(image, camera, aspectoDoQuadro)
  const janela = janelaDaCamera(value, fonte.aspecto, aspectoDoQuadro)

  /**
   * O quanto a camera pode sair do centro sem deixar entrar borda preta.
   *
   * Com escala 1 o retangulo ocupa o quadro todo e nao ha folga nenhuma -- por
   * isso o limite e zero ali, e cresce conforme ele aproxima.
   */
  const folga = folgaDaCamera(value.scale, fonte.aspecto, aspectoDoQuadro)
  const preso = (n: number, limite: number): number =>
    Math.min(Math.max(n, -limite), limite)

  const mover = useCallback(
    (clientX: number, clientY: number, reto = false) => {
      const caixa = caixaRef.current
      const inicio = arrasto.current
      if (!caixa || !inicio) return

      const rect = caixa.getBoundingClientRect()
      /*
       * Sinal trocado de proposito: o que se arrasta e a JANELA, e o numero
       * guardado desloca a IMAGEM. Puxar a janela para a direita e mostrar o
       * que esta a direita, o que em transform significa empurrar a imagem
       * para a esquerda.
       */
      // Shift: anda reto, num lado so (ver ./eixo).
      const d = trava.current(clientX - inicio.x, clientY - inicio.y, reto)
      const dx = (d.dx / rect.width) * 100
      const dy = (d.dy / rect.height) * 100

      onChange({
        scale: inicio.de.scale,
        x: preso(inicio.de.x - dx, folga.x),
        y: preso(inicio.de.y - dy, folga.y),
      })
    },
    [onChange, folga.x, folga.y],
  )

  /* A midia ocupando o quadro inteiro. O retangulo repete isto por dentro. */
  const cobrindo: React.CSSProperties = {
    width: '100%',
    height: '100%',
    objectFit: 'cover',
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[10px] font-medium text-ink-2">{label}</span>

      <div
        ref={caixaRef}
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId)
          arrasto.current = { x: event.clientX, y: event.clientY, de: value }
          trava.current = travaDeEixo()
          aoMexer()
        }}
        onPointerMove={(event) => {
          if (arrasto.current) mover(event.clientX, event.clientY, event.shiftKey)
        }}
        onPointerUp={() => {
          arrasto.current = null
        }}
        onPointerCancel={() => {
          arrasto.current = null
        }}
        /*
         * O ASPECTO VEM DA FONTE, e o quadro cabe nos DOIS limites.
         *
         * A conta do retangulo le esse mesmo aspecto, entao um quadro achatado
         * por fora com uma conta que segue achando 9:16 e exatamente como o
         * retangulo passa a apontar para o lugar errado. Por isso a proporcao
         * nunca e forcada: `aspectRatio` manda, e quem cede e a largura.
         *
         * Dois tetos, porque cada um resolve um estrago diferente:
         *
         *  - ALTURA: com `w-full` puro, uma fonte em pe crescia ate 390px e
         *    empurrava a Intensidade e o Ritmo para fora da vista -- e o ritmo
         *    e o que da sentido ao movimento desenhado aqui;
         *  - LARGURA: uma fonte deitada a 240px de altura mede 427px, e duas
         *    delas lado a lado estouravam a coluna e passavam por cima do
         *    painel de Transicao.
         *
         * `min(100%, altura x aspecto)` atende os dois sem achatar nada: o
         * quadro para de crescer no primeiro limite que alcancar. Um `max-h`
         * por cima de `w-full` nao serviria -- ele cortaria a altura sem tirar
         * largura, e e ai que a proporcao se perde.
         */
        style={{
          aspectRatio: String(fonte.aspecto),
          width: `min(100%, ${Math.round(190 * fonte.aspecto)}px)`,
        }}
        className="relative mx-auto cursor-move select-none overflow-hidden rounded-sm border border-line bg-black"
      >
        {/*
          UMA MIDIA SO, e o escurecimento com um furo.

          A primeira versao desenhava a midia duas vezes -- apagada ao fundo e
          de novo, recortada, dentro do retangulo. Com clipe isso virava DOIS
          <video> independentes, cada um procurando o proprio quadro: quando um
          terminava o seek antes do outro, o miolo mostrava um instante
          diferente do fundo. Na tela, isso se lia como retangulo cortado e como
          enquadramento que nao bate com o preview.

          Agora o escuro e uma sombra que se espalha para FORA do retangulo,
          entao ha uma imagem so embaixo de tudo e nada pode divergir.
        */}
        <Midia image={image} url={fonte.url} instante={instante} style={cobrindo} />

        <div
          style={{
            left: `${janela.left * 100}%`,
            top: `${janela.top * 100}%`,
            width: `${janela.width * 100}%`,
            height: `${janela.height * 100}%`,
            boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.6)',
          }}
          className="pointer-events-none absolute border border-accent"
        />
      </div>

      <div className="flex items-center gap-2">
        <input
          type="range"
          min={1}
          max={CAMERA_SCALE_MAX}
          step={0.05}
          value={value.scale}
          aria-label={`Aproximacao -- ${label}`}
          onChange={(event) => {
            aoMexer()
            const scale = Number(event.target.value)
            // Reaperta o deslocamento na folga NOVA: afastar encolhe a margem,
            // e um x que era valido em 2x poe borda preta em 1.2x.
            const nova = folgaDaCamera(scale, fonte.aspecto, aspectoDoQuadro)
            onChange({
              scale,
              x: preso(value.x, nova.x),
              y: preso(value.y, nova.y),
            })
          }}
          className="dangai-range min-w-0 flex-1"
        />
        <span className="tnum w-9 shrink-0 text-right text-[11px] text-ink-3">
          {value.scale.toFixed(2)}x
        </span>
      </div>
    </div>
  )
}
