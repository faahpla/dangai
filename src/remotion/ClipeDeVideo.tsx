import type { CSSProperties } from 'react'
import { OffthreadVideo, getRemotionEnvironment } from 'remotion'
import { Video } from '@remotion/media'

/**
 * Um clipe de video da composicao: o mesmo no preview e no render, por caminhos
 * diferentes.
 *
 * NO RENDER, o <Video> do @remotion/media: o proprio Chrome do render decodifica
 * o clipe (WebCodecs) e desenha o quadro. O <OffthreadVideo> pedia cada quadro
 * a um extrator de fora, que devolvia uma imagem de 6 MB por quadro (1080p) por
 * HTTP -- metade do tempo do render ia nisso (04/12: o mesmo trecho de 20 s
 * levava 34 s com os clipes e 17 s com fotos no lugar deles).
 *
 * O <Video> cai sozinho no <OffthreadVideo> quando o Chrome nao decodifica o
 * arquivo (codec que o WebCodecs nao tem), entao nada deixa de sair.
 *
 * NO JEITO ANTIGO DO RENDER (o plano B de render.ts, `DANGAI_CLIPE=extrator`),
 * o <OffthreadVideo> de sempre.
 *
 * NO PREVIEW continua o <OffthreadVideo>, que no player e um <video> comum, com
 * o `pauseWhenBuffering` que segura o audio enquanto o clipe abre.
 */
export function ClipeDeVideo({
  src,
  trimBefore,
  style,
  transparent = false,
  esperarNoPlayer = true,
  velocidade = 1,
}: {
  src: string
  trimBefore: number | undefined
  style: CSSProperties
  transparent?: boolean
  esperarNoPlayer?: boolean
  /** (2.21) A velocidade do clipe: 0,5 = camera lenta. */
  velocidade?: number
}) {
  if (getRemotionEnvironment().isRendering && !peloExtrator()) {
    decodificarNoProcessador()
    const { objectFit, ...resto } = style
    return (
      <Video
        src={src}
        muted
        trimBefore={trimBefore}
        playbackRate={velocidade}
        objectFit={objectFit as 'cover' | 'contain' | undefined}
        style={resto}
        fallbackOffthreadVideoProps={{ transparent, toneMapped: true }}
      />
    )
  }
  /*
   * NO PLAYER, O MEIO DO QUADRO. Parado, o <video> vai para o instante exato em
   * que o quadro comeca -- e uma conta que da 1,99999 em vez de 2 mostra o quadro
   * de tras. Meio quadro adiante cai sempre dentro do certo.
   * (2.31) Em camera lenta os instantes caem no meio dos quadros, e meio quadro a mais
   * punha a previa um desenho na frente do MP4: ali vai so o bastante para a conta.
   */
  const meio = getRemotionEnvironment().isRendering ? 0 : velocidade === 1 ? 0.5 : 0.05
  return (
    <OffthreadVideo
      src={src}
      muted
      transparent={transparent}
      trimBefore={meio ? (trimBefore ?? 0) + meio : trimBefore}
      playbackRate={velocidade}
      // No player: espera o clipe abrir em vez de deixar o audio
      // correr na frente (ver useEspera no Preview). O render ignora.
      pauseWhenBuffering={esperarNoPlayer}
      style={style}
    />
  )
}

/**
 * O render pediu o jeito antigo? As `envVariables` do renderMedia chegam no
 * Chrome do render como `window.process.env` -- lidas na hora, e nao pelo
 * `process.env` que o webpack troca por constante no build.
 */
function peloExtrator(): boolean {
  const env = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env
  return env?.['DANGAI_CLIPE'] === 'extrator'
}

/*
 * DECODIFICAR NO PROCESSADOR, e nao na placa, durante o render.
 *
 * O render roda varios Chromes ao mesmo tempo (ver render.ts), cada um com os
 * proprios decodificadores. Com seis Chromes, um clipe perfeito (1202.mp4 do
 * Enrolados, que decodifica limpo sozinho) deu "EncodingError: Decoding error"
 * no meio do video de 10 min (04/12) -- com a memoria da maquina no fim, entao
 * nao deu para separar a culpa da placa da culpa da memoria. No processador
 * cada decodificador e independente, nao disputa nada com os outros Chromes, e
 * custou pouco: 13,2 s contra 12,1 s no mesmo trecho de 20 s.
 */
let noProcessador = false
function decodificarNoProcessador(): void {
  if (noProcessador || typeof VideoDecoder === 'undefined') return
  noProcessador = true
  const configurar = VideoDecoder.prototype.configure
  VideoDecoder.prototype.configure = function (config: VideoDecoderConfig) {
    return configurar.call(this, { ...config, hardwareAcceleration: 'prefer-software' })
  }
}
