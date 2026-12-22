import { useMemo } from 'react'
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion'
import { VIDEO_FPS, type TextoDoClipe } from '@shared/contract'
import { caminho } from '@shared/letra-do-anime'
import { letrasDaPalavra, montarGigante } from '@shared/letra-gigante'
import { horaDasPalavras, letrasVisiveis, palavraAcesa, partesDoTexto, seguePalavra, type PalavraDoTexto } from '@shared/texto'
import { carregarFonte, carregarInter, CAPTION_FONT_STACK, PILHA_DO_MOTION } from './fonts'

/**
 * (2.21) O TEXTO LIVRE de um clipe da faixa de video -- o "Texto" do CapCut.
 *
 * Desenhado em HTML no proprio Chrome do Remotion, entao o preview e o MP4
 * saem iguais. A caixa do texto fica no MEIO do quadro; quem o leva para o
 * lugar e o transform do clipe (posicao, tamanho, giro), por fora.
 *
 * `data-texto` marca a caixa: o preview mede o tamanho dela para desenhar a
 * moldura de arrastar em volta do texto, e nao do quadro inteiro.
 *
 * (2.31) O TEXTO NA PALAVRA: a letra gigante, o brilho, a cor de destaque e as
 * entradas que seguem a voz (`fala` = a hora de cada palavra no clipe).
 */

function rgba(hex: string, alfa: number): string {
  const n = Number.parseInt(hex.slice(1), 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alfa.toFixed(3)})`
}

const limita = (v: number): number => Math.min(1, Math.max(0, v))
/** Chega rapido e assenta. */
const assenta = (u: number): number => 1 - (1 - limita(u)) ** 3
/** Quanto a palavra leva para entrar, em quadros. */
const ENTRA = 4
const BATE = 6

/** A cena apagada atras do texto: do tamanho do quadro, e nao do clipe (que ele move e gira). */
export function FundoDoTexto({ texto: t }: { texto: TextoDoClipe }) {
  return t.tela > 0 ? <AbsoluteFill style={{ backgroundColor: '#000000', opacity: t.tela, pointerEvents: 'none' }} /> : null
}

interface PropsDoTexto {
  id?: string
  texto: TextoDoClipe
  /** A hora de cada palavra no clipe (falaDoTexto), quando ele segue a voz. */
  fala?: readonly number[] | null
  /** Quadros do clipe. */
  duracao: number
  fonte: { family: string; url: string } | null
  negritoSintetico: boolean
  italicoSintetico: boolean
}

export function TextoNoVideo(p: PropsDoTexto) {
  const { texto: t, duracao } = p
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const total = duracao / VIDEO_FPS
  const seg = frame / VIDEO_FPS
  const { limpo, palavras } = useMemo(() => partesDoTexto(t), [t])
  const horas = seguePalavra(t.animacao) ? horaDasPalavras(t.animacao, palavras.length, p.fala ?? null, total) : null
  const acesa = horas ? palavraAcesa(horas, seg) : -1
  // Quantos quadros faz que a palavra da vez entrou.
  const desde = horas && acesa >= 0 ? frame - Math.round(horas[acesa]! * VIDEO_FPS) : 0

  let escala = 1
  let opacidade = 1
  if (t.animacao === 'pop') {
    escala = spring({ frame, fps, config: { damping: 11, stiffness: 170, mass: 0.6 }, durationInFrames: 14 })
    opacidade = interpolate(frame, [0, 3], [0, 1], { extrapolateRight: 'clamp' })
  } else if (t.animacao === 'batida' || t.animacao === 'uma') {
    // Entra maior que o lugar dela e assenta; depois segue chegando, quase nada.
    const q = t.animacao === 'uma' ? desde : frame
    const forte = t.animacao === 'uma' ? 0.1 : 0.26
    escala = 1 + forte * (1 - assenta((q + 1) / BATE)) + 0.025 * limita(frame / Math.max(1, duracao))
    opacidade = t.animacao === 'uma' ? 1 : limita((q + 1) / 2)
  }
  const caixa: React.CSSProperties = { transform: escala !== 1 ? `scale(${escala.toFixed(5)})` : undefined, opacity: opacidade }
  const na: NaTela = { ...p, limpo, palavras, acesa, desde, seg, caixa }
  return t.letra === 'alta' ? <Gigante {...na} /> : <EmLetras {...na} />
}

interface NaTela extends PropsDoTexto {
  limpo: string
  palavras: PalavraDoTexto[]
  acesa: number
  desde: number
  seg: number
  caixa: React.CSSProperties
}

const corDa = (t: TextoDoClipe, p: PalavraDoTexto): string => (p.destaque && t.corDoDestaque ? t.corDoDestaque : t.cor)

/** O brilho: tres halos, do justo ao largo, na cor da letra. */
const halos = (cor: string, brilho: number, tamanho: number): string[] =>
  brilho > 0 ? [[0.06, 0.85], [0.2, 0.6], [0.55, 0.42]].map(([r, a]) => `0 0 ${(r! * tamanho).toFixed(1)}px ${rgba(cor, a! * brilho)}`) : []

function EmLetras({ id, texto: t, fonte, negritoSintetico, italicoSintetico, limpo, palavras, acesa, desde, seg, caixa }: NaTela) {
  const { width: W, height: H } = useVideoConfig()
  const limpa = t.letra === 'limpa'
  if (limpa) carregarInter()
  else if (fonte) carregarFonte(fonte.family, fonte.url)
  const k = Math.min(W, H) / 1080
  const tamanho = t.tamanho * k
  const family = limpa ? PILHA_DO_MOTION : fonte ? `"${fonte.family}", ${CAPTION_FONT_STACK}` : CAPTION_FONT_STACK
  const conteudo = t.maiusculas ? limpo.toLocaleUpperCase('pt-BR') : limpo
  const segue = seguePalavra(t.animacao)
  const visiveis = segue ? (acesa < 0 ? 0 : palavras[acesa]!.fim) : letrasVisiveis({ animacao: t.animacao, conteudo: limpo }, seg)
  const contorno = t.contorno * k
  const sombraDe = (cor: string): string | undefined => {
    const s = [...halos(cor, t.brilho, tamanho), ...(t.sombra > 0 ? [`0 ${Math.round(5 * k)}px ${Math.round(14 * k)}px ${rgba('#000000', t.sombra)}`] : [])]
    return s.length > 0 ? s.join(', ') : undefined
  }
  const tarja: React.CSSProperties = t.fundo
    ? {
        backgroundColor: rgba(t.corDoFundo, t.opacidadeDoFundo),
        padding: `${0.12 * tamanho}px ${0.35 * tamanho}px`,
        borderRadius: 0.18 * tamanho,
        WebkitBoxDecorationBreak: 'clone',
        boxDecorationBreak: 'clone',
      }
    : {}
  const estiloDaLetra: React.CSSProperties = {
    color: t.cor,
    WebkitTextStroke: contorno > 0 ? `${contorno * 2}px ${t.corDoContorno}` : undefined,
    paintOrder: 'stroke fill',
    textShadow: sombraDe(t.cor),
  }

  /*
   * PALAVRA POR PALAVRA so quando precisa (segue a voz, ou alguma tem outra
   * cor): o texto comum continua uma peca so, como sempre foi desenhado.
   */
  const porPalavra = segue || palavras.some((p) => p.destaque)
  const pedaco = (de: number, ate: number): React.ReactNode => {
    if (!porPalavra) return conteudo.slice(de, ate)
    const nos: React.ReactNode[] = []
    let em = de
    palavras.forEach((p, i) => {
      if (p.fim <= de || p.inicio >= ate) return
      if (p.inicio > em) nos.push(conteudo.slice(em, p.inicio))
      const entra = t.animacao === 'fala' && i === acesa && desde < ENTRA ? assenta((desde + 1) / ENTRA) : 1
      const cor = corDa(t, p)
      nos.push(
        <span
          key={i}
          style={{
            display: segue ? 'inline-block' : undefined,
            ...(cor !== t.cor ? { color: cor, textShadow: sombraDe(cor) } : {}),
            ...(entra < 1 ? { opacity: entra, transform: `translateY(${((1 - entra) * 0.16 * tamanho).toFixed(2)}px)` } : {}),
          }}
        >
          {conteudo.slice(Math.max(de, p.inicio), Math.min(ate, p.fim))}
        </span>,
      )
      em = Math.min(ate, p.fim)
    })
    if (em < ate) nos.push(conteudo.slice(em, ate))
    return nos
  }
  const uma = t.animacao === 'uma' ? palavras[Math.max(0, acesa)] : undefined

  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
      <div
        data-texto={id}
        style={{
          maxWidth: W * t.largura,
          fontFamily: family,
          fontSize: tamanho,
          fontWeight: limpa ? (t.negrito ? 800 : 600) : negritoSintetico ? 700 : 400,
          fontStyle: (limpa ? t.italico : italicoSintetico) ? 'italic' : 'normal',
          ...(limpa ? { letterSpacing: '-0.03em', fontOpticalSizing: 'auto' as const, textWrap: 'balance' as const } : {}),
          lineHeight: t.entrelinha,
          textAlign: t.alinhar === 'esquerda' ? 'left' : t.alinhar === 'direita' ? 'right' : 'center',
          whiteSpace: 'pre-wrap',
          overflowWrap: 'break-word',
          ...caixa,
        }}
      >
        {uma ? (
          <span style={{ ...estiloDaLetra, ...tarja }}>{pedaco(uma.inicio, uma.fim)}</span>
        ) : (
          <>
            {/*
              A TARJA vai so no que ja apareceu: no "digitando" ela cresce junto com
              as letras, em vez de nascer inteira na frente delas.
            */}
            <span style={{ ...estiloDaLetra, ...tarja }}>{pedaco(0, visiveis)}</span>
            {/*
              O RESTO, invisivel mas no lugar: a caixa ja nasce do tamanho final,
              e o texto nao pula de linha enquanto as letras aparecem.
            */}
            {visiveis < conteudo.length && <span style={{ ...estiloDaLetra, visibility: 'hidden' }}>{pedaco(visiveis, conteudo.length)}</span>}
          </>
        )}
      </div>
    </AbsoluteFill>
  )
}

/** A LETRA GIGANTE: enche a largura e a altura pedidas. Palavra que entra na voz cresce do pe. */
function Gigante({ id, texto: t, limpo, palavras, acesa, desde, seg, caixa }: NaTela) {
  const { width: W, height: H } = useVideoConfig()
  const k = Math.min(W, H) / 1080
  const soUma = t.animacao === 'uma' ? Math.max(0, acesa) : null
  const g = useMemo(() => {
    const linhas: string[][] = soUma !== null ? [[palavras[soUma]?.texto ?? '']] : limpo.split(/\r?\n/).map((l) => l.split(/\s+/).filter(Boolean)).filter((l) => l.length > 0)
    return montarGigante(linhas, W * t.largura, H * t.altura)
  }, [limpo, palavras, soUma, W, H, t.largura, t.altura])
  if (palavras.length === 0) return null
  const visiveis = letrasVisiveis({ animacao: t.animacao, conteudo: limpo }, seg)
  const w = g.largura * g.escala
  const h = g.altura * g.escala
  // Dentro do desenho, 1 px vale `escala` px do video. O halo cresce com a letra, mas nao vira nevoa.
  const px = 1 / g.escala
  const corpo = Math.min(g.h, 420 * k * px)
  const filtro = (cor: string): string | undefined => {
    const s = [...halos(cor, t.brilho, corpo * 0.6), ...(t.sombra > 0 ? [`0 ${(8 * k * px).toFixed(2)}px ${(26 * k * px).toFixed(2)}px ${rgba('#000000', t.sombra)}`] : [])]
    return s.length > 0 ? s.map((x) => `drop-shadow(${x})`).join(' ') : undefined
  }
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
      <div data-texto={id} style={{ width: w, height: h, ...caixa }}>
        <svg width={w} height={h} viewBox={`0 0 ${g.largura} ${g.altura}`} style={{ overflow: 'visible', display: 'block' }}>
          {g.palavras.map(({ i, x, y }) => {
            const n = soUma ?? i
            const p = palavras[n]
            if (!p) return null
            if (t.animacao === 'fala' && n > acesa) return null
            const cresce = t.animacao === 'fala' && n === acesa ? 0.45 + 0.55 * assenta((desde + 1) / ENTRA) : 1
            const alto = g.h * cresce
            const cor = corDa(t, p)
            const letras = letrasDaPalavra(p.texto, alto)
            const d = letras.filter((_, j) => p.inicio + j < visiveis).flatMap((l) => l.formas.map((f) => f.map(([a, b]) => [a + l.x, b] as [number, number])))
            if (d.length === 0) return null
            return (
              <g key={n} transform={`translate(${x.toFixed(2)} ${(y - alto).toFixed(2)})`} style={{ filter: filtro(cor) }}>
                <path
                  d={caminho(d)}
                  fill={cor}
                  stroke={t.contorno > 0 ? t.corDoContorno : undefined}
                  strokeWidth={t.contorno > 0 ? (t.contorno * 2 * k) / g.escala : undefined}
                  strokeLinejoin="round"
                  style={{ paintOrder: 'stroke fill' }}
                />
              </g>
            )
          })}
        </svg>
      </div>
    </AbsoluteFill>
  )
}
