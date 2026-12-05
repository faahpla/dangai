import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion'
import { VIDEO_FPS, type TextoDoClipe } from '@shared/contract'
import { carregarFonte, CAPTION_FONT_STACK } from './fonts'

/**
 * (2.21) O TEXTO LIVRE de um clipe da faixa de video -- o "Texto" do CapCut.
 *
 * Desenhado em HTML no proprio Chrome do Remotion, entao o preview e o MP4
 * saem iguais. A caixa do texto fica no MEIO do quadro; quem o leva para o
 * lugar e o transform do clipe (posicao, tamanho, giro), por fora.
 *
 * `data-texto` marca a caixa: o preview mede o tamanho dela para desenhar a
 * moldura de arrastar em volta do texto, e nao do quadro inteiro.
 */

/** Uma letra a cada tanto, no "digitar". */
const SEG_POR_LETRA = 0.035
/** Uma palavra a cada tanto, no "palavras". */
const SEG_POR_PALAVRA = 0.22

function rgba(hex: string, alfa: number): string {
  const n = Number.parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alfa})`
}

/** Quanto do texto ja apareceu (a animacao de entrada dele), em caracteres. */
export function letrasVisiveis(t: Pick<TextoDoClipe, 'animacao' | 'conteudo'>, segundos: number): number {
  const total = t.conteudo.length
  if (t.animacao === 'digitar') return Math.min(total, Math.floor(segundos / SEG_POR_LETRA) + 1)
  if (t.animacao === 'palavras') {
    const palavras = Math.floor(segundos / SEG_POR_PALAVRA) + 1
    // Ate o fim da N-esima palavra (os espacos e quebras contam como separador).
    const re = /\S+/g
    let achadas = 0
    let fim = 0
    let m: RegExpExecArray | null
    while ((m = re.exec(t.conteudo)) !== null) {
      achadas += 1
      fim = m.index + m[0].length
      if (achadas >= palavras) return fim
    }
    return total
  }
  return total
}

export function TextoNoVideo({
  id,
  texto: t,
  fonte,
  negritoSintetico,
  italicoSintetico,
}: {
  id?: string
  texto: TextoDoClipe
  fonte: { family: string; url: string } | null
  negritoSintetico: boolean
  italicoSintetico: boolean
}) {
  const frame = useCurrentFrame()
  const { width: W, height: H, fps } = useVideoConfig()
  if (fonte) carregarFonte(fonte.family, fonte.url)
  const k = Math.min(W, H) / 1080
  const tamanho = t.tamanho * k
  const family = fonte ? `"${fonte.family}", ${CAPTION_FONT_STACK}` : CAPTION_FONT_STACK
  const conteudo = t.maiusculas ? t.conteudo.toLocaleUpperCase('pt-BR') : t.conteudo
  const visiveis = letrasVisiveis(t, frame / VIDEO_FPS)
  const escala =
    t.animacao === 'pop'
      ? spring({ frame, fps, config: { damping: 11, stiffness: 170, mass: 0.6 }, durationInFrames: 14 })
      : 1
  const opacidadePop = t.animacao === 'pop' ? interpolate(frame, [0, 3], [0, 1], { extrapolateRight: 'clamp' }) : 1
  const contorno = t.contorno * k
  const sombra =
    t.sombra > 0 ? `0 ${Math.round(5 * k)}px ${Math.round(14 * k)}px ${rgba('#000000', t.sombra)}` : undefined
  const tarja: React.CSSProperties = t.fundo
    ? {
        backgroundColor: rgba(t.corDoFundo, t.opacidadeDoFundo),
        padding: `${0.12 * tamanho}px ${0.35 * tamanho}px`,
        borderRadius: 0.18 * tamanho,
        WebkitBoxDecorationBreak: 'clone',
        boxDecorationBreak: 'clone',
      }
    : {}
  const alinhar = t.alinhar === 'esquerda' ? 'left' : t.alinhar === 'direita' ? 'right' : 'center'

  const estiloDaLetra: React.CSSProperties = {
    color: t.cor,
    WebkitTextStroke: contorno > 0 ? `${contorno * 2}px ${t.corDoContorno}` : undefined,
    paintOrder: 'stroke fill',
    textShadow: sombra,
  }

  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
      <div
        data-texto={id}
        style={{
          maxWidth: W * t.largura,
          fontFamily: family,
          fontSize: tamanho,
          fontWeight: negritoSintetico ? 700 : 400,
          fontStyle: italicoSintetico ? 'italic' : 'normal',
          lineHeight: t.entrelinha,
          textAlign: alinhar,
          whiteSpace: 'pre-wrap',
          overflowWrap: 'break-word',
          transform: escala !== 1 ? `scale(${escala})` : undefined,
          opacity: opacidadePop,
        }}
      >
        {/*
          A TARJA vai so no que ja apareceu: no "digitando" ela cresce junto com
          as letras, em vez de nascer inteira na frente delas.
        */}
        <span style={{ ...estiloDaLetra, ...tarja }}>{conteudo.slice(0, visiveis)}</span>
        {/*
          O RESTO, invisivel mas no lugar: a caixa ja nasce do tamanho final,
          e o texto nao pula de linha enquanto as letras aparecem.
        */}
        {visiveis < conteudo.length && (
          <span style={{ ...estiloDaLetra, visibility: 'hidden' }}>{conteudo.slice(visiveis)}</span>
        )}
      </div>
    </AbsoluteFill>
  )
}
