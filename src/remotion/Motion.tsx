import { Fragment, useId, useMemo } from 'react'
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion'
import { VIDEO_FPS } from '@shared/contract'
import { kanjiDoCartaz } from '@shared/letras-do-cartaz'
import { ehDeAnime, PAGINA_DO_MODELO, type ModeloDeAnime } from '@shared/anime'
import { CenaDeAnime } from './Anime'
import { cleanTemLugar, ehClean, type ModeloClean } from '@shared/clean'
import { PecaClean } from './Clean'
import { Quadro } from './Quadro'
import type { QuadroNaTela } from '@shared/quadro'
import { Pagina } from './Pagina'
import { PecaSpoiler } from './Spoiler'
import type { Pagina as PaginaDoClipe } from '@shared/pagina'
import {
  circuloAMao,
  corDeCima,
  inicioDoCirculo,
  linhasDeAcao,
  linhasSoltas,
  papelCortado,
  passadaAMao,
  reticulaDeManga,
  riscoAMao,
  sorteio,
  type Entrada,
} from '@shared/estilo-do-motion'
import {
  assenta,
  casasDoNumero,
  corpoQueCabe,
  desvioDoRastro,
  itensDaLista,
  momentoDaPeca,
  palavrasDoMotion,
  type FalaDoMotion,
  type MotionDoClipe,
  type PalavraDoMotion,
  type TempoDaPeca,
} from '@shared/motion'
import { carregarFonte, carregarInter, PILHA_DO_MOTION } from './fonts'
import { FiltroDoRastro } from './Rastro'

/**
 * (2.24) AS CENAS DE MOTION (shared/motion.ts), desenhadas em HTML no proprio
 * Chrome do Remotion: o preview e o MP4 saem iguais.
 *
 * Duas partes. O FUNDO (escurecer o video, o painel do capitulo) cobre o
 * quadro e fica parado; a CAIXA com o texto fica no meio do quadro, e quem a
 * leva para o lugar e o transform do clipe. `data-texto` marca a caixa, como
 * no texto livre: e ela que o preview mede para a moldura de arrastar.
 */

interface Contexto {
  m: MotionDoClipe
  /** Segundos do clipe, e o total. */
  t: number
  total: number
  /** Lado menor / 1080. */
  k: number
  /** A largura que o motion pode usar (a da tela, ou menos ao lado do rosto dele). */
  W: number
  H: number
  /** A da tela mesmo: de onde entra o que vem de fora. */
  telaW: number
  deitado: boolean
  /** A hora de cada palavra, com "na fala" ligado e o texto batendo. */
  fala: FalaDoMotion | null
  /** Para que lado o texto encosta. */
  alinhar: 'center' | 'left' | 'right'
  /** Com a animacao de 2 em 2 quadros nao ha rastro: cada desenho e nitido, como no anime. */
  comRastro: boolean
  /** O peso da letra do titulo e o da linha de apoio. */
  peso: number
  pesoLeve: number
}

const QUADRO = 1 / VIDEO_FPS

interface Lugar2D {
  x?: number
  y?: number
  escala?: number
}

/** Uma peca que entra e sai: de onde vem, para onde vai (em px), e o rastro disso. */
function Peca({
  c,
  atraso,
  dur = 0.75,
  de,
  para,
  some = false,
  mascara = false,
  naHora = false,
  estilo,
  children,
}: {
  c: Contexto
  atraso: number
  naHora?: boolean
  dur?: number
  de: Lugar2D
  /** Sem ele, sai pelo lado oposto ao que entrou. */
  para?: Lugar2D
  /** Alem de andar, aparece e some aos poucos. */
  some?: boolean
  /** Sobe de tras de uma linha: o que esta fora do lugar dela nao aparece. */
  mascara?: boolean
  estilo?: React.CSSProperties
  children: React.ReactNode
}) {
  const id = `peca-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const destino: Lugar2D = para ?? { x: -(de.x ?? 0), y: -(de.y ?? 0), escala: de.escala ?? 1 }
  const em = (t: number): { x: number; y: number; e: number; entra: number; sai: number } => {
    const { entra, sai } = momentoDaPeca(t, c.total, { atraso, dur, naHora }, c.m)
    return {
      x: (de.x ?? 0) * (1 - entra) + (destino.x ?? 0) * sai,
      y: (de.y ?? 0) * (1 - entra) + (destino.y ?? 0) * sai,
      e: (1 + ((de.escala ?? 1) - 1) * (1 - entra)) * (1 + ((destino.escala ?? 1) - 1) * sai),
      entra,
      sai,
    }
  }
  const agora = em(c.t)
  const antes = em(c.t - QUADRO / 2)
  const depois = em(c.t + QUADRO / 2)
  const dx = c.comRastro ? desvioDoRastro(depois.x - antes.x) : 0
  const dy = c.comRastro ? desvioDoRastro(depois.y - antes.y) : 0
  const borra = dx > 0 || dy > 0
  const opacidade = some ? Math.min(1, agora.entra * 1.25) * (1 - agora.sai) : agora.entra <= 0 ? 0 : 1
  const peca = (
    <span
      style={{
        display: 'inline-block',
        transform: `translate(${agora.x.toFixed(2)}px, ${agora.y.toFixed(2)}px) scale(${agora.e.toFixed(4)})`,
        filter: borra ? `url(#${id})` : undefined,
        opacity: opacidade,
        ...estilo,
      }}
    >
      {children}
    </span>
  )
  return (
    <>
      {borra && <FiltroDoRastro id={id} x={dx} y={dy} />}
      {mascara ? (
        // A folga em cima e embaixo e dos acentos e das pernas do "g" e do "ç".
        <span
          style={{
            display: 'inline-block',
            verticalAlign: 'top',
            padding: '0.16em 0 0.22em',
            margin: '-0.16em 0 -0.22em',
            clipPath: 'inset(0 -1em)',
          }}
        >
          {peca}
        </span>
      ) : (
        peca
      )}
    </>
  )
}

/** A palavra da citacao: sai do desfoque e sobe so um pouco. */
function PalavraLida({
  c,
  atraso,
  naHora = false,
  cor,
  corpo,
  children,
}: {
  c: Contexto
  atraso: number
  naHora?: boolean
  cor: string | undefined
  corpo: number
  children: React.ReactNode
}) {
  const { entra, sai } = momentoDaPeca(c.t, c.total, { atraso, dur: naHora ? 0.45 : 0.9, naHora }, c.m)
  const borrao = (1 - entra) * corpo * 0.16 + sai * corpo * 0.12
  return (
    <span
      style={{
        display: 'inline-block',
        color: cor,
        opacity: Math.min(1, entra * 1.1) * (1 - sai),
        transform: `translateY(${((1 - entra) * corpo * 0.22 - sai * corpo * 0.15).toFixed(2)}px)`,
        filter: borrao > 0.3 ? `blur(${borrao.toFixed(2)}px)` : undefined,
      }}
    >
      {children}
    </span>
  )
}

/** A borda grossa do titulo de manga, por fora da letra. */
const CONTORNO = (c: Contexto): React.CSSProperties => ({ WebkitTextStroke: `0.15em ${c.m.corDoFundo}`, paintOrder: 'stroke fill', letterSpacing: '0' })

/** O TRANCO: cada palavra que cai empurra o texto todo, e ele volta em dois ou tres quadros. */
function tranco(c: Contexto, tempos: readonly TempoDaPeca[]): string | undefined {
  let x = 0
  let y = 0
  let g = 0
  tempos.forEach((q, i) => {
    const desde = c.t - q.atraso / (q.naHora ? 1 : c.m.ritmo) - 0.05
    if (desde < 0 || desde > 0.4) return
    const r = sorteio(c.m.semente * 31 + i, 13)
    const forca = Math.exp(-desde * 13) * Math.cos(desde * 55)
    x += (r() - 0.5) * 26 * c.k * forca
    y += (8 + r() * 14) * c.k * forca
    g += (r() - 0.5) * 1.6 * forca
  })
  return x === 0 && y === 0 ? undefined : `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${g.toFixed(3)}deg)`
}

/** A ultima palavra dita: o que vem depois do texto (o apoio) espera por ela. */
function depoisDaFala(c: Contexto, atraso: number): TempoDaPeca & { naHora: boolean } {
  const f = c.fala?.titulo
  return f && f.length > 0 ? { atraso: Math.max(...f) + 0.22, dur: 0.8, naHora: true } : { atraso, dur: 0.8, naHora: false }
}

/**
 * A MARCA DA PALAVRA DE DESTAQUE, feita a mao: a passada de caneta por tras, o
 * risco embaixo, o circulo em volta. Corre depois que a palavra chegou.
 */
function Marca({ c, tempo, semente, atras }: { c: Contexto; tempo: TempoDaPeca; semente: number; atras: boolean }) {
  const marca = c.m.marca
  if (marca === 'cor' || c.m.acabamento === 'papel' || (marca === 'marca-texto') !== atras) return null
  const { entra, sai } = momentoDaPeca(c.t, c.total, { atraso: tempo.atraso + 0.16, dur: marca === 'circulo' ? 0.75 : 0.5, naHora: tempo.naHora ?? false }, c.m)
  if (entra <= 0) return null
  // A mao corre quase igual do comeco ao fim: a expo pura pularia o traco.
  const p = 1 - (1 - entra) ** 0.35
  const cor = c.m.corDeDestaque
  if (marca === 'marca-texto')
    return (
      <svg
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        style={{
          position: 'absolute', left: '-0.14em', right: '-0.14em', top: '0.08em', bottom: '-0.02em', width: 'calc(100% + 0.28em)', height: 'calc(100% - 0.06em)',
          zIndex: -1, overflow: 'visible', clipPath: `inset(-10% ${((1 - p) * 104).toFixed(2)}% -10% -4%)`, opacity: 1 - sai,
        }}
      >
        <path d={passadaAMao(semente)} fill={cor} />
      </svg>
    )
  /*
   * O traco aparece por RECORTE, e nao por tracejado: com a caixa esticada no
   * tamanho da palavra, o Chrome mede o tracejado na tela e o circulo saia pela
   * metade. O risco abre da esquerda para a direita; o circulo, em volta.
   */
  const circulo = marca === 'circulo'
  const volta = `conic-gradient(from ${((inicioDoCirculo(semente) * 180) / Math.PI + 90).toFixed(1)}deg, #000 ${(p * 360).toFixed(1)}deg, transparent ${(p * 360).toFixed(1)}deg)`
  return (
    <svg
      viewBox={circulo ? '-12 -12 124 124' : '0 0 100 20'}
      preserveAspectRatio="none"
      style={{
        position: 'absolute', overflow: 'visible', opacity: 1 - sai,
        ...(circulo
          ? { left: '-0.42em', top: '-0.26em', width: 'calc(100% + 0.84em)', height: 'calc(100% + 0.5em)', ...(p < 1 ? { maskImage: volta, WebkitMaskImage: volta } : {}) }
          : { left: '-0.04em', bottom: '-0.2em', width: 'calc(100% + 0.08em)', height: '0.3em', clipPath: `inset(-60% ${((1 - p) * 106 - 6).toFixed(2)}% -60% -6%)` }),
      }}
    >
      <path
        d={circulo ? circuloAMao(semente) : riscoAMao(semente)}
        fill="none"
        stroke={cor}
        strokeWidth={(circulo ? 7 : 8) * c.k * Math.max(0.7, c.m.tamanho)}
        vectorEffect="non-scaling-stroke"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Letra por letra. O texto inteiro ja ocupa o lugar: nada anda enquanto ele escreve. */
function Datilografado({ c, tempo, texto }: { c: Contexto; tempo: TempoDaPeca; texto: string }) {
  const { entra, sai } = momentoDaPeca(c.t, c.total, tempo, c.m)
  const letras = [...texto]
  // `entra` e a curva de assentar: desfeita, as letras saem no mesmo compasso.
  const p = entra >= 1 ? 1 : -Math.log2(1 - entra * (1 - 2 ** -10)) / 10
  const n = sai > 0 ? Math.round(letras.length * (1 - sai)) : Math.ceil(p * letras.length - 1e-6)
  return (
    <>
      {letras.map((l, i) => (
        <span key={i} style={{ opacity: i < n ? 1 : 0 }}>
          {l}
        </span>
      ))}
    </>
  )
}

/** Uma palavra com a entrada escolhida, o papel por baixo e a marca da mao. */
function Palavra({
  c,
  p,
  i,
  tempo,
  corpo,
  entrada,
}: {
  c: Contexto
  p: PalavraDoMotion
  /** Qual palavra do texto: o sorteio dela. */
  i: number
  tempo: TempoDaPeca
  corpo: number
  entrada: Entrada
}) {
  const papel = c.m.acabamento === 'papel'
  const semente = c.m.semente * 31 + i
  // Com o marca-texto a tinta e a cor de destaque, e a letra por cima dela contrasta.
  const tinta = p.destaque && c.m.marca === 'marca-texto' && !papel
  const riscada = p.destaque && (c.m.marca === 'risco' || c.m.marca === 'circulo') && !papel
  const fundo = papel ? (p.destaque ? c.m.corDeDestaque : sorteio(semente, 3)() < 0.28 ? c.m.corDoFundo : c.m.cor) : null
  const cor = fundo ? corDeCima(fundo) : tinta ? corDeCima(c.m.corDeDestaque) : riscada ? undefined : p.destaque ? c.m.corDeDestaque : undefined
  const torta = papel ? (sorteio(semente, 5)() - 0.5) * 7 : 0

  const conteudo: React.ReactNode = entrada === 'maquina' ? <Datilografado c={c} tempo={tempo} texto={p.texto} /> : p.texto
  const miolo = (
    <span
      style={{
        position: 'relative',
        display: 'inline-block',
        isolation: 'isolate',
        ...(cor ? { color: cor } : {}),
        ...(c.m.acabamento === 'contorno' ? CONTORNO(c) : {}),
        ...(tinta ? { textShadow: 'none' } : {}),
        ...(fundo
          ? {
              backgroundColor: fundo,
              clipPath: papelCortado(semente, i),
              padding: '0.1em 0.24em 0.14em',
              margin: '0.03em -0.06em',
              transform: `rotate(${torta.toFixed(2)}deg)`,
              textShadow: 'none',
              // O pedaco de papel aparece com a palavra; na maquina de escrever ele ja esta la.
            }
          : {}),
      }}
    >
      {p.destaque && <Marca c={c} tempo={tempo} semente={semente} atras />}
      {conteudo}
      {p.destaque && <Marca c={c} tempo={tempo} semente={semente} atras={false} />}
    </span>
  )

  if (entrada === 'foco')
    return (
      <PalavraLida c={c} atraso={tempo.atraso} naHora={tempo.naHora ?? false} cor={cor} corpo={corpo}>
        {miolo}
      </PalavraLida>
    )
  if (entrada === 'modelo')
    return (
      <Peca c={c} atraso={tempo.atraso} naHora={tempo.naHora ?? false} dur={tempo.dur} de={{ y: corpo * 1.25 }} mascara={!riscada} some={riscada}>
        {miolo}
      </Peca>
    )

  const { entra, sai } = momentoDaPeca(c.t, c.total, tempo, c.m)
  if (entrada === 'maquina') return <span style={{ display: 'inline-block', opacity: fundo && entra <= 0 ? 0 : 1 }}>{miolo}</span>
  if (entrada === 'varrer') {
    const corte = `inset(-30% ${((1 - entra) * 112 - 12).toFixed(2)}% -30% ${(sai * 112 - 12).toFixed(2)}%)`
    return <span style={{ display: 'inline-block', clipPath: entra >= 1 && sai <= 0 ? undefined : corte }}>{miolo}</span>
  }
  // Na saida, as palavras do corte e do impacto somem fora de ordem, uma a uma.
  const fora = sai > 0.02 + sorteio(semente, 11)() * 0.5
  const visivel = entra > 0 && !fora
  const escala = entrada === 'impacto' ? 1 + (1 - entra) * 0.85 : 1 + (1 - entra) * 0.12
  return (
    <span style={{ display: 'inline-block', opacity: visivel ? 1 : 0, transform: `scale(${escala.toFixed(4)})` }}>{miolo}</span>
  )
}

/** Quanto cada entrada leva para assentar, e o espaco entre uma palavra e a outra. */
const COMPASSO: Record<Entrada, { dur: number; passo: number }> = {
  modelo: { dur: 0.75, passo: 0.07 },
  impacto: { dur: 0.34, passo: 0.14 },
  corte: { dur: 0.2, passo: 0.12 },
  maquina: { dur: 0.3, passo: 0.3 },
  varrer: { dur: 0.6, passo: 0.12 },
  foco: { dur: 0.9, passo: 0.1 },
}

/** Quando cada palavra entra: na fala dele, ou em fila, com o compasso um pouco solto. */
function temposDasPalavras(c: Contexto, palavras: readonly PalavraDoMotion[], entrada: Entrada, atraso: number, passo: number | undefined): TempoDaPeca[] {
  const { dur, passo: padrao } = COMPASSO[entrada]
  const fala = c.fala?.titulo
  const r = sorteio(c.m.semente, 17)
  let quando = atraso
  return palavras.map((p, i) => {
    // A maquina leva o tempo das letras; o resto, o da entrada.
    const leva = entrada === 'maquina' ? Math.max(0.08, p.texto.length * 0.045) : dur
    if (fala && fala[i] !== undefined) return { atraso: fala[i]!, dur: Math.min(leva, 0.45), naHora: true }
    const t = { atraso: quando, dur: leva }
    const solto = c.m.semente > 0 ? 0.55 + r() * 0.9 : 1
    quando += entrada === 'maquina' ? leva + 0.05 : (passo ?? padrao) * solto
    return t
  })
}

/** As palavras de um texto, na entrada e na composicao escolhidas. */
function Palavras({
  c,
  linhas,
  corpo,
  atraso = 0,
  passo,
  jeito = 'subir',
  soltar = false,
}: {
  c: Contexto
  linhas: readonly (readonly PalavraDoMotion[])[]
  corpo: number
  atraso?: number
  passo?: number
  /** A entrada do modelo. 'ler': aparece do desfoque, para frase comprida. */
  jeito?: 'subir' | 'ler'
  /** Este texto aceita a composicao solta. */
  soltar?: boolean
}) {
  const propria: Entrada = jeito === 'ler' ? 'foco' : 'modelo'
  // Papel nao sobe de tras de uma linha: um pedaco de papel e posto em cima.
  const entrada: Entrada = c.m.entrada !== 'modelo' ? c.m.entrada : c.m.acabamento === 'papel' ? 'corte' : propria
  const todas = linhas.flat()
  const tempos = temposDasPalavras(c, todas, entrada, atraso, entrada === propria ? passo : undefined)
  const treme = entrada === 'impacto' ? tranco(c, tempos) : undefined
  const uma = (i: number, tam = 1): React.ReactNode => <Palavra c={c} p={todas[i]!} i={i} tempo={tempos[i]!} corpo={corpo * tam} entrada={entrada} />

  if (soltar && c.m.composicao === 'solta' && todas.length > 1) {
    const soltas = linhasSoltas(todas, c.m.semente)
    const util = c.W * 0.9
    // A largura media de uma letra, com folga: a fonte do recorte e a mais larga, o contorno soma a borda.
    const gorda = (c.m.maiusculas ? 0.76 : 0.62) + (c.m.acabamento === 'papel' ? 0.16 : c.m.acabamento === 'contorno' ? 0.06 : 0)
    // Muitas linhas: a pilha inteira encolhe para caber na altura.
    const pilha = soltas.reduce((s, l) => s + l.tamanho, 0) * corpo * 1.1
    const cabe = Math.min(1, (c.H * 0.62) / pilha)
    return (
      <span style={{ display: 'block', transform: treme }}>
        {soltas.map((l, n) => {
          const letras = l.palavras.reduce((s, i) => s + todas[i]!.texto.length + (c.m.acabamento === 'papel' ? 1 : 0.4), 0)
          // A linha grande enche a largura; nenhuma passa dela.
          const tam = Math.min(l.tamanho * cabe, util / (letras * gorda * corpo))
          // A linha so sai do lugar ate onde a tela deixa: a comprida quase nao anda.
          const folga = Math.max(0, (c.W * 0.94 - letras * gorda * corpo * tam) / 2)
          const fora = Math.max(-folga, Math.min(folga, l.fora * util))
          return (
            <span
              key={n}
              style={{ display: 'block', margin: c.alinhar === 'center' ? '0 -30%' : undefined, whiteSpace: 'nowrap', fontSize: `${tam.toFixed(4)}em`, lineHeight: c.m.acabamento === 'papel' ? 1.12 : 0.98, transform: `translateX(${fora.toFixed(1)}px)` }}
            >
              {l.palavras.map((i, j) => (
                <Fragment key={i}>
                  {j > 0 && ' '}
                  {uma(i, tam)}
                </Fragment>
              ))}
            </span>
          )
        })}
      </span>
    )
  }

  let n = 0
  return (
    <span style={{ display: 'block', transform: treme }}>
      {linhas.map((linha, i) => (
        <span key={i} style={{ display: 'block' }}>
          {linha.length === 0 && ' '}
          {linha.map((_, j) => (
            <Fragment key={j}>
              {j > 0 && ' '}
              {uma(n++)}
            </Fragment>
          ))}
        </span>
      ))}
    </span>
  )
}

/** As palavras paradas, so com a cor de destaque no lugar. */
function Corrido({ c, texto }: { c: Contexto; texto: string }) {
  return (
    <>
      {palavrasDoMotion(texto, c.m.maiusculas).map((linha, i) => (
        <span key={i} style={{ display: 'block' }}>
          {linha.map((p, j) => (
            <Fragment key={j}>
              {j > 0 && ' '}
              <span style={p.destaque ? { color: c.m.corDeDestaque } : undefined}>{p.texto}</span>
            </Fragment>
          ))}
        </span>
      ))}
    </>
  )
}

/** Um traco que cresce a partir de uma ponta (ou do meio) e some pela outra. */
function Traco({
  c,
  atraso,
  largura,
  altura,
  deOnde,
  cor,
  dur = 0.7,
  naHora = false,
}: {
  naHora?: boolean
  c: Contexto
  atraso: number
  largura: number | string
  altura: number | string
  deOnde: 'baixo' | 'esquerda' | 'meio'
  cor: string
  dur?: number
}) {
  const { entra, sai } = momentoDaPeca(c.t, c.total, { atraso, dur, naHora }, c.m)
  const v = (entra * (1 - sai)).toFixed(4)
  const saindo = sai > 0
  const origem =
    deOnde === 'meio'
      ? 'center'
      : deOnde === 'baixo'
        ? saindo
          ? 'center top'
          : 'center bottom'
        : saindo
          ? 'right center'
          : 'left center'
  return (
    <span
      style={{
        display: 'block',
        flexShrink: 0,
        width: largura,
        height: altura,
        backgroundColor: cor,
        transform: deOnde === 'baixo' ? `scaleY(${v})` : `scaleX(${v})`,
        transformOrigin: origem,
      }}
    />
  )
}

/** A linha menor, que sobe de tras dela mesma. */
function Apoio({ c, atraso, corpo, estilo, vem = 1, antes = false }: { c: Contexto; atraso: number; corpo: number; estilo?: React.CSSProperties; vem?: 1 | -1; antes?: boolean }) {
  if (c.m.apoio.trim() === '') return null
  // O que vem em cima do titulo entra antes dele; o de baixo espera a ultima palavra dita.
  const quando = antes ? { atraso, naHora: false } : depoisDaFala(c, atraso)
  return (
    <span style={{ display: 'block', fontSize: corpo, fontWeight: c.pesoLeve, letterSpacing: '-0.01em', lineHeight: 1.28, ...(c.m.acabamento === 'contorno' ? CONTORNO(c) : {}), ...estilo }}>
      <Peca c={c} atraso={quando.atraso} naHora={quando.naHora} dur={0.8} de={{ y: vem * corpo * 1.5 }} para={vem < 0 ? { y: -corpo * 1.5 } : undefined} mascara>
        <Corrido c={c} texto={c.m.apoio} />
      </Peca>
    </span>
  )
}

/** A caixa do modelo: no meio, do tamanho do texto; encostada num lado, da largura util inteira. */
function encostado(c: Contexto, util: number): React.CSSProperties {
  return c.alinhar === 'center' ? { textAlign: 'center', maxWidth: util } : { textAlign: c.alinhar, width: util }
}
const PONTA = { center: 'center', left: 'flex-start', right: 'flex-end' } as const

// --- Os modelos ------------------------------------------------------------------

function Ficha({ c }: { c: Contexto }) {
  const linhas = palavrasDoMotion(c.m.titulo, c.m.maiusculas)
  const util = c.W * (c.deitado ? 0.6 : 0.78)
  const corpo = corpoQueCabe(112 * c.k * c.m.tamanho, linhas, util, c.m.maiusculas)
  return (
    <div style={{ display: 'flex', alignItems: 'stretch', gap: 30 * c.k, width: c.W * (c.deitado ? 0.86 : 0.84), textAlign: 'left' }}>
      <span style={{ flexShrink: 0, display: 'flex' }}>
        <Traco c={c} atraso={0} largura={10 * c.k} altura="auto" deOnde="baixo" cor={c.m.corDeDestaque} />
      </span>
      <span style={{ display: 'block', maxWidth: util }}>
        <span style={{ display: 'block', fontSize: corpo, lineHeight: 1.02 }}>
          <Palavras c={c} linhas={linhas} corpo={corpo} atraso={0.12} />
        </span>
        <Apoio c={c} atraso={0.38} corpo={50 * c.k * c.m.tamanho} estilo={{ marginTop: 14 * c.k }} />
      </span>
    </div>
  )
}

function Titulo({ c }: { c: Contexto }) {
  const linhas = palavrasDoMotion(c.m.titulo, c.m.maiusculas)
  const util = c.W * 0.84
  const corpo = corpoQueCabe((c.deitado ? 168 : 150) * c.k * c.m.tamanho, linhas, util, c.m.maiusculas)
  return (
    <div style={encostado(c, util)}>
      <span style={{ display: 'block', fontSize: corpo, lineHeight: 1 }}>
        <Palavras c={c} linhas={linhas} corpo={corpo} soltar />
      </span>
      <Apoio c={c} atraso={0.2 + linhas.flat().length * 0.07} corpo={54 * c.k * c.m.tamanho} estilo={{ marginTop: 30 * c.k }} />
    </div>
  )
}

/** Um algarismo que roda ate parar no valor, com o rastro vertical da velocidade. */
function Algarismo({ c, valor, ordem, corpo }: { c: Contexto; valor: number; ordem: number; corpo: number }) {
  const id = `casa-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  // As casas da direita dao mais voltas e param por ultimo, como um hodometro.
  const alvo = (1 + Math.min(ordem, 4)) * 10 + valor
  const dur = 1.1 + Math.min(ordem, 6) * 0.14
  const atraso = 0.05 + ordem * 0.03
  const em = (t: number): number => alvo * momentoDaPeca(t, c.total, { atraso, dur }, c.m).entra
  const pos = em(c.t)
  const desvio = !c.comRastro ? 0 : Math.min(desvioDoRastro((em(c.t + QUADRO / 2) - em(c.t - QUADRO / 2)) * corpo), corpo * 0.16)
  const base = Math.floor(pos)
  const { entra, sai } = momentoDaPeca(c.t, c.total, { atraso, dur: 0.5 }, c.m)
  const some = 'linear-gradient(transparent, #000 14%, #000 86%, transparent)'
  return (
    <span style={{ position: 'relative', display: 'inline-block', opacity: Math.min(1, entra * 1.2) * (1 - sai) }}>
      {desvio > 0 && <FiltroDoRastro id={id} x={0} y={desvio} />}
      <span style={{ visibility: 'hidden' }}>{valor}</span>
      {/* A janela: some em cima e embaixo, em vez de cortar o algarismo reto. */}
      <span style={{ position: 'absolute', inset: '-0.1em', overflow: 'hidden', maskImage: some, WebkitMaskImage: some }}>
        <span style={{ position: 'absolute', inset: 0, filter: desvio > 0 ? `url(#${id})` : undefined }}>
          {[-1, 0, 1, 2].map((d) => (
            <span
              key={d}
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: '0.1em',
                textAlign: 'center',
                transform: `translateY(${((base + d - pos) * corpo * 1.3).toFixed(2)}px)`,
              }}
            >
              {(base + d + 10) % 10}
            </span>
          ))}
        </span>
      </span>
    </span>
  )
}

function Numero({ c }: { c: Contexto }) {
  const texto = c.m.titulo.replace(/\*/g, '').replace(/\s+/g, ' ')
  const valor = c.m.maiusculas ? texto.toLocaleUpperCase('pt-BR') : texto
  // Ponto e virgula sao estreitos: contam menos na conta da largura.
  const largura = [...valor].reduce((s, x) => s + (/[.,\s]/.test(x) ? 0.3 : 0.68), 0)
  const corpo = Math.min((c.deitado ? 330 : 290) * c.k * c.m.tamanho, (c.W * 0.84) / Math.max(largura, 1))
  return (
    <div style={encostado(c, c.W * 0.84)}>
      <span
        style={{
          display: 'block',
          fontSize: corpo,
          lineHeight: 1,
          whiteSpace: 'nowrap',
          ...(c.m.acabamento === 'contorno' ? CONTORNO(c) : {}),
          fontVariantNumeric: 'tabular-nums',
          color: c.m.corDeDestaque,
          letterSpacing: '-0.045em',
        }}
      >
        {casasDoNumero(valor).map((x, i) =>
          'algarismo' in x ? (
            <Algarismo key={i} c={c} valor={x.algarismo} ordem={x.ordem} corpo={corpo} />
          ) : (
            <Peca key={i} c={c} atraso={0.1 + i * 0.04} de={{ y: corpo * 0.25 }} some estilo={{ whiteSpace: 'pre' }}>
              {x.texto}
            </Peca>
          ),
        )}
      </span>
      <Apoio c={c} atraso={0.45} corpo={62 * c.k * c.m.tamanho} estilo={{ marginTop: 18 * c.k, maxWidth: c.W * 0.84 }} />
    </div>
  )
}

function Citacao({ c }: { c: Contexto }) {
  const linhas = palavrasDoMotion(c.m.titulo, c.m.maiusculas)
  // Frase comprida pede corpo menor: de 104 px (curta) a 62 px (perto de 200 letras).
  const base = Math.max(62, Math.min(104, 118 - c.m.titulo.length * 0.3))
  const util = c.W * (c.deitado ? 0.66 : 0.82)
  const corpo = corpoQueCabe(base * c.k * c.m.tamanho, linhas, util, c.m.maiusculas)
  const n = Math.max(1, linhas.flat().length)
  const aspa = c.k * c.m.tamanho
  return (
    <div style={{ textAlign: c.m.composicao === 'direita' ? 'right' : 'left', width: util }}>
      {/* A aspa e desenhada (dois blocos inclinados), para nao depender da letra escolhida. */}
      <Peca c={c} atraso={0} dur={0.9} de={{ y: 40 * c.k }} some>
        <svg width={92 * aspa} height={64 * aspa} viewBox="0 0 92 64" style={{ display: 'inline-block', marginBottom: 30 * c.k }}>
          <path d="M18 0H40L28 64H0Z M68 0H90L78 64H50Z" fill={c.m.corDeDestaque} />
        </svg>
      </Peca>
      <span style={{ display: 'block', fontSize: corpo, lineHeight: 1.12, letterSpacing: '-0.025em' }}>
        <Palavras c={c} linhas={linhas} corpo={corpo} atraso={0.15} passo={Math.min(0.11, (c.total * 0.45 * c.m.ritmo) / n)} jeito="ler" />
      </span>
      {c.m.apoio.trim() !== '' && (
        <span style={{ display: 'flex', alignItems: 'center', justifyContent: c.m.composicao === 'direita' ? 'flex-end' : undefined, gap: 20 * c.k, marginTop: 40 * c.k }}>
          <Traco c={c} atraso={0.5} largura={64 * c.k} altura={4 * c.k} deOnde="esquerda" cor={c.m.corDeDestaque} />
          <Apoio c={c} atraso={0.6} corpo={48 * c.k * c.m.tamanho} />
        </span>
      )}
    </div>
  )
}

function Versus({ c }: { c: Contexto }) {
  const a = palavrasDoMotion(c.m.titulo, c.m.maiusculas)
  const b = palavrasDoMotion(c.m.apoio, c.m.maiusculas)
  const util = c.W * (c.deitado ? 0.4 : 0.84)
  const base = (c.deitado ? 150 : 168) * c.k * c.m.tamanho
  const corpo = Math.min(corpoQueCabe(base, a, util, c.m.maiusculas), corpoQueCabe(base, b, util, c.m.maiusculas))
  const nome = (texto: string, lado: -1 | 1): React.ReactNode => (
    <Peca c={c} atraso={0.04} dur={0.7} de={{ x: lado * c.telaW * 0.9 }} para={{ x: lado * c.telaW * 0.9 }}>
      <span style={{ display: 'block', fontSize: corpo, lineHeight: 1, maxWidth: util, color: lado > 0 ? c.m.corDeDestaque : undefined }}>
        <Corrido c={c} texto={texto} />
      </span>
    </Peca>
  )
  const risco = momentoDaPeca(c.t, c.total, { atraso: 0.22, dur: 0.6 }, c.m)
  const abre = (risco.entra * (1 - risco.sai)).toFixed(4)
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: c.deitado ? 'row' : 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: (c.deitado ? 60 : 40) * c.k,
        width: c.deitado ? c.W * 0.92 : undefined,
      }}
    >
      <span style={{ flex: c.deitado ? 1 : undefined, textAlign: c.deitado ? 'right' : 'center' }}>{nome(c.m.titulo, -1)}</span>
      {/* O risco no meio: um traco inclinado que abre do centro quando os dois batem. */}
      <span
        style={{
          flexShrink: 0,
          display: 'block',
          width: c.deitado ? 8 * c.k : c.W * 0.62,
          height: c.deitado ? c.H * 0.42 : 8 * c.k,
          backgroundColor: c.m.cor,
          transform: c.deitado ? `rotate(12deg) scaleY(${abre})` : `rotate(-4deg) scaleX(${abre})`,
        }}
      />
      <span style={{ flex: c.deitado ? 1 : undefined, textAlign: c.deitado ? 'left' : 'center' }}>{nome(c.m.apoio, 1)}</span>
    </div>
  )
}

function Lugar({ c }: { c: Contexto }) {
  const util = c.W * 0.8
  const corpo = corpoQueCabe(86 * c.k * c.m.tamanho, palavrasDoMotion(c.m.titulo), util * 0.8, c.m.maiusculas)
  // As letras comecam afastadas e vao fechando devagar.
  const abre = momentoDaPeca(c.t, c.total, { atraso: 0.2, dur: 1.6 }, c.m)
  const espaco = 0.08 + 0.16 * (1 - abre.entra) + 0.1 * abre.sai
  return (
    <div style={{ ...encostado(c, util), display: 'flex', flexDirection: 'column', alignItems: PONTA[c.alinhar], gap: 24 * c.k }}>
      <span style={{ display: 'block', fontSize: corpo, lineHeight: 1.15, fontWeight: Math.min(c.peso, 700) }}>
        <Peca c={c} atraso={0.28} dur={1} de={{ y: corpo * 1.5 }} para={{ y: corpo * 1.5 }} mascara>
          {/* O ultimo espaco entre letras sobraria na direita e descentraria a linha. */}
          <span style={{ display: 'block', letterSpacing: `${espaco.toFixed(4)}em`, marginRight: `-${espaco.toFixed(4)}em` }}>
            <Corrido c={c} texto={c.m.titulo} />
          </span>
        </Peca>
      </span>
      <Traco c={c} atraso={0} largura={Math.min(util, 520 * c.k * c.m.tamanho)} altura={3 * c.k} deOnde={c.alinhar === 'left' ? 'esquerda' : 'meio'} cor={c.m.corDeDestaque} dur={1} />
      <Apoio c={{ ...c, m: { ...c.m, maiusculas: false } }} atraso={0.42} corpo={50 * c.k * c.m.tamanho} vem={-1} />
    </div>
  )
}

function Ranking({ c }: { c: Contexto }) {
  const linhas = palavrasDoMotion(c.m.titulo, c.m.maiusculas)
  const util = c.W * 0.84
  const corpo = corpoQueCabe(122 * c.k * c.m.tamanho, linhas, util, c.m.maiusculas)
  const casas = Math.max(1, c.m.extra.length)
  const gigante = Math.min((c.deitado ? 520 : 640) * c.k * c.m.tamanho, (util * 1.3) / casas)
  return (
    <div style={{ ...encostado(c, util), display: 'flex', flexDirection: 'column', alignItems: PONTA[c.alinhar] }}>
      <Peca c={c} atraso={0} dur={1.1} de={{ y: gigante * 0.35, escala: 1.25 }} para={{ y: -gigante * 0.2, escala: 0.96 }} some>
        {/* Contorno por fora da letra (paint-order): numa fonte variavel o traco por dentro mostraria as emendas. */}
        <span
          style={{
            display: 'block',
            fontSize: gigante,
            lineHeight: 0.8,
            fontWeight: 800,
            letterSpacing: '-0.06em',
            color: 'transparent',
            WebkitTextStroke: `${Math.max(2, 6 * c.k)}px ${c.m.corDeDestaque}`,
            textShadow: 'none',
          }}
        >
          {c.m.extra}
        </span>
      </Peca>
      <span style={{ display: 'block', position: 'relative', fontSize: corpo, lineHeight: 1.02, marginTop: -corpo * 0.3 }}>
        <Palavras c={c} linhas={linhas} corpo={corpo} atraso={0.28} />
      </span>
      <Apoio c={c} atraso={0.55} corpo={52 * c.k * c.m.tamanho} estilo={{ marginTop: 20 * c.k }} />
    </div>
  )
}

function Lista({ c }: { c: Contexto }) {
  const titulo = palavrasDoMotion(c.m.titulo, c.m.maiusculas)
  const itens = itensDaLista(c.m.apoio)
  const util = c.W * (c.deitado ? 0.6 : 0.82)
  const corpo = corpoQueCabe(104 * c.k * c.m.tamanho, titulo, util, c.m.maiusculas)
  const item = Math.min(64, 78 - itens.length * 4) * c.k * c.m.tamanho
  // Os itens se espalham pelo comeco do clipe: cada um tem a sua vez.
  const passo = Math.min(0.9, (c.total * c.m.ritmo * 0.6) / Math.max(itens.length, 1))
  return (
    <div style={{ textAlign: c.m.composicao === 'direita' ? 'right' : 'left', width: util }}>
      {c.m.titulo.trim() !== '' && (
        <span style={{ display: 'block', fontSize: corpo, lineHeight: 1.02, marginBottom: 34 * c.k }}>
          <Palavras c={c} linhas={titulo} corpo={corpo} />
        </span>
      )}
      {itens.map((x, i) => {
        // Na fala dele, ou espalhados pelo comeco do clipe.
        const dito = c.fala?.itens?.[i]
        const naHora = dito !== undefined
        const quando = dito ?? 0.35 + i * passo
        return (
        <span key={i} style={{ display: 'block' }}>
          <Traco c={c} atraso={quando} naHora={naHora} largura="100%" altura={Math.max(1, 2 * c.k)} deOnde="esquerda" cor={c.m.corDeDestaque} dur={0.9} />
          <span
            style={{
              display: 'block',
              fontSize: item,
              fontWeight: c.pesoLeve,
              letterSpacing: '-0.02em',
              lineHeight: 1.2,
              padding: `${18 * c.k}px 0`,
            }}
          >
            <Peca c={c} atraso={quando + 0.08} naHora={naHora} de={{ y: item * 1.5 }} mascara>
              <Corrido c={c} texto={x} />
            </Peca>
          </span>
        </span>
        )
      })}
    </div>
  )
}

function Capitulo({ c }: { c: Contexto }) {
  const linhas = palavrasDoMotion(c.m.titulo, c.m.maiusculas)
  const util = c.W * 0.84
  const corpo = corpoQueCabe((c.deitado ? 176 : 150) * c.k * c.m.tamanho, linhas, util, c.m.maiusculas)
  return (
    <div style={encostado(c, util)}>
      <Apoio c={c} antes atraso={0.36} corpo={54 * c.k * c.m.tamanho} estilo={{ color: c.m.corDeDestaque, marginBottom: 24 * c.k }} />
      <span style={{ display: 'block', fontSize: corpo, lineHeight: 1 }}>
        <Palavras c={c} linhas={linhas} corpo={corpo} atraso={0.42} soltar />
      </span>
    </div>
  )
}

const MODELO: Record<Exclude<MotionDoClipe['modelo'], ModeloDeAnime | ModeloClean | 'quadro' | 'pagina' | 'spoiler'>, (p: { c: Contexto }) => React.ReactNode> = {
  ficha: Ficha,
  titulo: Titulo,
  numero: Numero,
  citacao: Citacao,
  versus: Versus,
  lugar: Lugar,
  ranking: Ranking,
  lista: Lista,
  capitulo: Capitulo,
}

/** O quadro em que a animacao esta: de 2 em 2 ou de 3 em 3, cada desenho fica parado esse tanto. */
const quadroDoDesenho = (frame: number, passos: number): number => (passos > 1 ? Math.floor(frame / passos) * passos : frame)

/**
 * O que fica ATRAS do texto, do tamanho do quadro. `x` e `y` sao o lugar do
 * clipe (em % a partir do centro): so escurece em volta do texto, e as linhas
 * de acao apontam para ele -- o rosto dele, na outra metade, fica claro.
 */
export function FundoDoMotion({ motion: m, quadro = null, pagina = null, duracao, x = 0, y }: { motion: MotionDoClipe; quadro?: QuadroNaTela | null; pagina?: PaginaDoClipe | null; duracao: number; x?: number; y: number }) {
  const frame = useCurrentFrame()
  const { width: W, height: H } = useVideoConfig()
  const total = duracao / VIDEO_FPS
  const t = quadroDoDesenho(frame, m.passos) / VIDEO_FPS
  const cx = W * (0.5 + x / 100)
  const cy = H * (0.5 + y / 100)
  const pontos = useMemo(() => (m.fundo === 'reticula' ? reticulaDeManga(W, H, cx, cy) : ''), [m.fundo, W, H, cx, cy])
  // A cena de anime ja e a tela inteira.
  if (ehDeAnime(m.modelo)) return null
  if (m.modelo === 'quadro') return quadro ? <Quadro quadro={quadro} duracao={duracao} /> : null
  if (m.modelo === 'pagina') return pagina ? <Pagina pagina={pagina} duracao={duracao} /> : null
  if (m.modelo === 'spoiler') return <PecaSpoiler motion={m} duracao={duracao} y={y} />
  if (ehClean(m.modelo)) return <PecaClean motion={{ ...m, modelo: m.modelo }} duracao={duracao} x={x} y={y} />
  if (m.modelo === 'capitulo') {
    /*
     * DOIS PAINEIS: o da cor de destaque passa na frente, e o do fundo vem logo
     * atras dele. Na saida os dois sobem, e a cena aparece por baixo.
     */
    const painel = (atraso: number, cor: string, dentro?: React.ReactNode): React.ReactNode => {
      const { entra, sai } = momentoDaPeca(t, total, { atraso, dur: 0.6 }, { ...m, sair: true })
      return (
        <AbsoluteFill
          style={{
            backgroundColor: cor,
            clipPath: `inset(${((1 - entra) * 100).toFixed(3)}% 0 ${(sai * 100).toFixed(3)}% 0)`,
          }}
        >
          {dentro}
        </AbsoluteFill>
      )
    }
    return (
      <AbsoluteFill style={{ pointerEvents: 'none' }}>
        {painel(0, m.corDeDestaque)}
        {painel(0.09, m.corDoFundo, m.fundo === 'escuro' ? null : <Desenhos m={m} frame={frame} W={W} H={H} cx={cx} cy={cy} pontos={pontos} cor={m.corDeDestaque} opacidade={0.5} />)}
      </AbsoluteFill>
    )
  }
  const { entra, sai } = momentoDaPeca(t, total, { atraso: 0, dur: m.fundo === 'linhas' ? 0.3 : 0.9 }, m)
  const meio = 50 + y
  const forca = Math.min(1, entra) * (1 - sai)
  const fundo =
    Math.abs(x) > 8
      ? `linear-gradient(${x > 0 ? '90deg' : '270deg'}, transparent 34%, rgba(0,0,0,0.92) 62%, #000)`
      : m.modelo === 'ficha' || Math.abs(y) > 8
        ? `linear-gradient(transparent ${meio - 34}%, rgba(0,0,0,0.95) ${meio - 4}%, rgba(0,0,0,0.95) ${meio + 10}%, transparent ${meio + 44}%)`
        : 'radial-gradient(120% 90% at 50% 50%, rgba(0,0,0,0.82), #000)'
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      {m.escurecer > 0 && <AbsoluteFill style={{ background: fundo, opacity: m.escurecer * forca }} />}
      {m.fundo !== 'escuro' && (
        <Desenhos m={m} frame={frame} W={W} H={H} cx={cx} cy={cy} pontos={pontos} cor={m.fundo === 'linhas' ? m.cor : m.corDoFundo} opacidade={(m.fundo === 'linhas' ? 0.92 : 0.6) * forca} />
      )}
    </AbsoluteFill>
  )
}

/** As linhas de acao (outro desenho a cada 3 quadros: e o que as faz vibrar) ou a reticula. */
function Desenhos({ m, frame, W, H, cx, cy, pontos, cor, opacidade }: { m: MotionDoClipe; frame: number; W: number; H: number; cx: number; cy: number; pontos: string; cor: string; opacidade: number }) {
  const d = m.fundo === 'linhas' ? linhasDeAcao(m.semente * 97 + Math.floor(frame / Math.max(3, m.passos)), W, H, cx, cy) : pontos
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{ position: 'absolute', inset: 0, opacity: opacidade }}>
      <path d={d} fill={cor} />
    </svg>
  )
}

/** A TINTA FALHADA: a borda da letra ondula e faltam pontinhos, como carimbo ou serigrafia. */
function FiltroDaTinta({ id, k, semente }: { id: string; k: number; semente: number }) {
  return (
    <svg width={0} height={0} style={{ position: 'absolute' }} aria-hidden>
      <defs>
        <filter id={id} x="-15%" y="-25%" width="130%" height="150%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency={(0.045 / k).toFixed(5)} numOctaves={2} seed={semente % 1000} result="onda" />
          <feDisplacementMap in="SourceGraphic" in2="onda" scale={(6.5 * k).toFixed(2)} xChannelSelector="R" yChannelSelector="G" result="torta" />
          <feTurbulence type="fractalNoise" baseFrequency={(0.16 / k).toFixed(5)} numOctaves={3} seed={(semente % 1000) + 7} result="grao" />
          <feColorMatrix in="grao" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  -13 0 0 0 9.4" result="furos" />
          <feComposite in="torta" in2="furos" operator="in" />
        </filter>
      </defs>
    </svg>
  )
}

/** O motion na tela: a cena de anime (que cobre o quadro todo) ou o texto por cima do video. */
export function MotionNoVideo(p: PropsDoMotion) {
  const m = p.motion
  const { width, height } = useVideoConfig()
  // (2.26) O clean e desenhado no FundoDoMotion, do tamanho do quadro: aqui fica so a caixa que ele arrasta.
  if (ehClean(m.modelo)) {
    const k = Math.min(width, height) / 1080
    const lado = 410 * m.tamanho * k
    return (
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
        {cleanTemLugar(m.modelo) && <div data-texto={p.id} style={{ width: lado, height: lado }} />}
      </AbsoluteFill>
    )
  }
  if (m.modelo === 'quadro' || m.modelo === 'pagina' || m.modelo === 'spoiler') return null
  if (!ehDeAnime(m.modelo)) return <MotionDeTexto {...p} />
  if (p.fonte) carregarFonte(p.fonte.family, p.fonte.url)
  return (
    <AbsoluteFill data-texto={p.id}>
      <CenaDeAnime
        duracao={p.duracao} modelo={m.modelo} titulo={m.titulo} apoio={m.apoio} extra={m.extra} jp={m.jp} kanji={kanjiDoCartaz(m)} aproximar={m.aproximar} fonteJp={p.fonte?.family ?? null} escura={(m.pagina ?? PAGINA_DO_MODELO[m.modelo]) === 'escura'} cor={m.corDeDestaque} cor2={m.cor2} tinta={m.corDoFundo} papel={m.cor}
        semente={m.semente} sair={m.sair} a={m.imagemA} b={m.imagemB} fala={p.fala?.titulo ?? null}
      />
    </AbsoluteFill>
  )
}

interface PropsDoMotion {
  id?: string
  motion: MotionDoClipe
  /** A hora de cada palavra na narracao (falaDoMotion), com "na fala" ligado. */
  fala?: FalaDoMotion | null
  /** Quadros do clipe. */
  duracao: number
  fonte: { family: string; url: string } | null
  negritoSintetico: boolean
  italicoSintetico: boolean
}

function MotionDeTexto({
  id,
  motion,
  fala = null,
  duracao,
  fonte,
  negritoSintetico,
  italicoSintetico,
}: PropsDoMotion) {
  const frame = useCurrentFrame()
  const { width: W, height: H } = useVideoConfig()
  const idDaTinta = `tinta-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  if (fonte) carregarFonte(fonte.family, fonte.url)
  carregarInter()
  const k = Math.min(W, H) / 1080
  const total = duracao / VIDEO_FPS
  // Na fala, a ultima palavra chega perto do fim do clipe: sem tempo de ler e sair, ela fica ate o corte.
  const semSaida = fala?.titulo != null && total - Math.max(...fala.titulo) < 0.9
  const m = semSaida ? { ...motion, sair: false } : motion
  const desenho = quadroDoDesenho(frame, m.passos)
  const t = desenho / VIDEO_FPS
  const c: Contexto = {
    m,
    t,
    total,
    k,
    W: W * m.largura,
    H,
    telaW: W,
    deitado: W > H,
    fala,
    // Solta, sem um lado escolhido, parte do meio: quem sai do lugar e cada linha.
    alinhar: m.composicao === 'esquerda' ? 'left' : m.composicao === 'direita' ? 'right' : 'center',
    comRastro: m.passos === 1,
    // A Inter tem todos os pesos; a fonte escolhida so tem o arquivo que veio.
    peso: fonte ? (negritoSintetico ? 700 : 400) : m.negrito ? 820 : 600,
    pesoLeve: fonte ? 400 : 560,
  }
  const Modelo = MODELO[m.modelo as keyof typeof MODELO]
  // O RESPIRO: depois de assentar, a caixa segue crescendo quase nada -- parado de todo, o texto morre.
  const respiro = 1 + 0.028 * assenta(t / 0.9) * Math.min(1, t / Math.max(total, 1))
  // Letra desenhada nao sai reta da mao: um grau ou dois para um lado, sempre o mesmo neste clipe.
  const torto = m.acabamento === 'limpo' || m.semente === 0 || m.modelo === 'versus' ? 0 : (sorteio(m.semente, 23)() - 0.5) * 5
  const impresso = m.acabamento === 'impresso'
  // Animando por desenhos, a tinta tambem e redesenhada: quatro versoes em roda.
  const daTinta = m.semente + (m.passos > 1 ? Math.floor(desenho / (m.passos * 2)) % 4 : 0)
  const semSombra = m.modelo === 'capitulo' || m.acabamento === 'papel'
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center' }}>
      {impresso && <FiltroDaTinta id={idDaTinta} k={k} semente={daTinta} />}
      <div
        data-texto={id}
        style={{
          fontFamily: fonte ? `"${fonte.family}", ${PILHA_DO_MOTION}` : PILHA_DO_MOTION,
          fontWeight: c.peso,
          fontStyle: m.italico && (!fonte || italicoSintetico) ? 'italic' : 'normal',
          fontOpticalSizing: 'auto',
          letterSpacing: fonte ? '-0.01em' : '-0.035em',
          color: m.cor,
          textShadow: semSombra ? undefined : `0 ${3 * k}px ${30 * k}px rgba(0,0,0,0.42)`,
          transform: `scale(${respiro.toFixed(5)}) rotate(${torto.toFixed(3)}deg)`,
          textWrap: 'balance',
          filter: impresso ? `url(#${idDaTinta})` : undefined,
        }}
      >
        <Modelo c={c} />
      </div>
    </AbsoluteFill>
  )
}
