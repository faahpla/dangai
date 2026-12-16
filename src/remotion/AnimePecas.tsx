import { Fragment, useMemo } from 'react'
import { AbsoluteFill, Img } from 'remotion'
import { canaisDe, limita, misturar, pose, quebradas, type ImagemDoAnime, type ModeloDeAnime } from '@shared/anime'
import { sorteio } from '@shared/estilo-do-motion'
import { caminho, porEmLinha } from '@shared/letra-do-anime'

/**
 * (2.25) AS PECAS DAS CENAS DE ANIME (Anime.tsx). Ver shared/anime.ts.
 *
 * As regras da casa, que sao o que faz parecer anime e nao motion de empresa:
 * - tudo anda de 2 em 2 quadros, em POSES escolhidas a mao, sem curva suave;
 * - entra com um QUADRO DE IMPACTO (a silhueta em duas cores, depois invertida);
 * - tres tintas chapadas: preto, papel e a cor da cena. Nada de degrade;
 * - sombra e contorno sao tinta deslocada, como impressao fora do registro;
 * - a linha e redesenhada a cada poucos desenhos: ela treme, como a mao.
 */

export interface PropsDoAnime {
  modelo: ModeloDeAnime
  titulo: string
  apoio: string
  extra: string
  jp: string
  /** A palavra em kanji (vazia = so o katakana). */
  kanji: string
  aproximar: number
  /** A letra japonesa do PC, para o que a do Dangai nao desenha. */
  fonteJp: string | null
  /** Pagina escura: o papel e a tinta trocam de lugar. */
  escura: boolean
  cor: string
  cor2: string
  tinta: string
  papel: string
  semente: number
  sair: boolean
  a: ImagemDoAnime | null
  b: ImagemDoAnime | null
  /** A hora (s) de cada palavra do titulo, quando entra na fala. */
  fala: readonly number[] | null
}

export interface Cena extends PropsDoAnime {
  W: number
  H: number
  /** Lado menor / 1080. */
  k: number
  /** O desenho atual (12 por segundo) e quantos o clipe tem. */
  d: number
  n: number
  /** A semente do tremor: muda a cada 2 desenhos. */
  linha: number
  deitado: boolean
  id: string
}

export type P = readonly [number, number]
export const poligono = (p: readonly P[]): string => `polygon(${p.map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',')})`
export const caminhoDe = (p: readonly P[], semente = 0, treme = 0): string => caminho([p as [number, number][]], semente, treme)
export const telaToda = (c: Cena): P[] => [[0, 0], [c.W, 0], [c.W, c.H], [0, c.H]]

/** Uma folha de desenho do tamanho do quadro. */
export function Folha({ c, children, estilo }: { c: Cena; children: React.ReactNode; estilo?: React.CSSProperties }) {
  return (
    <svg width={c.W} height={c.H} viewBox={`0 0 ${c.W} ${c.H}`} style={{ position: 'absolute', inset: 0, overflow: 'visible', ...estilo }}>
      {children}
    </svg>
  )
}

/** A largura de um texto com a letra do Dangai, em corpo 100. */
export const larguraDe = (t: string): number => porEmLinha(t, 9).largura + 12

/**
 * UM LETREIRO, com a letra do Dangai. `x`,`y` = o canto de cima (`ancora` diz se
 * x e o comeco, o meio ou o fim). As letras batem uma por desenho; o contorno e
 * a sombra sao a mesma letra em tinta, por baixo.
 */
export function Letreiro({
  c,
  texto,
  x,
  y,
  altura,
  cor,
  contorno = 0,
  corDoContorno = c.tinta,
  sombra,
  desde = 0,
  cada = 1,
  ancora = 'inicio',
  emPe = false,
  torto = 0,
  corte = null,
  entrada = 'bate',
  destaque,
  reto = false,
}: {
  c: Cena
  texto: string
  x: number
  y: number
  altura: number
  cor: string
  /** Em fracao da altura da letra. */
  contorno?: number
  corDoContorno?: string
  sombra?: { x: number; y: number; cor: string }
  /** Em que desenho comeca, e quantos desenhos entre uma letra e outra (0 = todas juntas). */
  desde?: number
  cada?: number
  ancora?: 'inicio' | 'meio' | 'fim'
  emPe?: boolean
  torto?: number
  /** O desenho em que a lamina passa: a metade de baixo escorrega. */
  corte?: number | null
  entrada?: 'bate' | 'aparece'
  /** As palavras que saem em outra cor. */
  destaque?: { palavras: ReadonlySet<string>; cor: string } | undefined
  /** Sem inclinar nem balancar: a letra de cartaz. */
  reto?: boolean
}) {
  const { letras, largura, altura: alto } = useMemo(() => porEmLinha(texto, 9, emPe), [texto, emPe])
  // De que palavra e cada letra: so as marcadas mudam de cor.
  const marcadas = useMemo(() => {
    if (!destaque) return null
    return texto.split(' ').flatMap((w) => [...w, ' '].map(() => destaque.palavras.has(w)))
  }, [texto, destaque])
  const e = altura / 100
  const x0 = ancora === 'meio' ? x - (largura * e) / 2 : ancora === 'fim' ? x - largura * e : x
  const uma = (modo: 'sombra' | 'contorno' | 'cor'): React.ReactNode =>
    letras.map((l, i) => {
      const s = pose(c.d - desde - Math.floor(i * cada), entrada === 'bate' ? [1.75, 0.9, 1.05, 1] : [1])
      if (s === null || l.formas.length === 0) return null
      const r = sorteio(c.semente * 7 + i, 3)
      const giro = emPe || reto ? 0 : (r() - 0.5) * 5
      const sobe = emPe || reto ? 0 : (r() - 0.5) * 7
      const tinta = modo === 'sombra' ? sombra!.cor : modo === 'contorno' ? corDoContorno : marcadas?.[i] ? destaque!.cor : cor
      return (
        <path
          key={i}
          d={caminho(l.formas, reto ? 0 : c.linha * 13 + i, reto ? 0 : 0.8)}
          transform={`translate(${l.x + l.largura / 2} ${(l.y + 50 + sobe).toFixed(2)}) rotate(${giro.toFixed(2)}) scale(${s}) translate(${-l.largura / 2} -50)`}
          fill={tinta}
          {...(modo !== 'cor' && contorno > 0 ? { stroke: tinta, strokeWidth: contorno * 200, strokeLinejoin: 'miter' as const, strokeMiterlimit: 3 } : {})}
        />
      )
    })
  const pilha = (
    <>
      {sombra && <g transform={`translate(${sombra.x / e} ${sombra.y / e})`}>{uma('sombra')}</g>}
      {contorno > 0 && uma('contorno')}
      {uma('cor')}
    </>
  )
  const base = `translate(${x0.toFixed(2)} ${y.toFixed(2)}) rotate(${torto} ${(largura * e) / 2} ${altura / 2}) scale(${e.toFixed(5)}) ${emPe || reto ? '' : 'translate(8 0) skewX(-9)'}`
  if (corte === null || c.d < corte) return <g transform={base}>{pilha}</g>
  // O CORTE: a palavra inteira partida numa diagonal, e a metade de baixo que escorrega.
  const anda = pose(c.d - corte, [0, 7, 5]) ?? 0
  const L = largura + 400
  const id = `corte-${c.id}-${texto.length}-${Math.round(x)}-${Math.round(y)}`
  return (
    <g transform={base}>
      <clipPath id={`${id}-a`}>
        <path d={`M-200 -300H${L}V36L-200 62Z`} />
      </clipPath>
      <clipPath id={`${id}-b`}>
        <path d={`M-200 62L${L} 36V${alto + 300}H-200Z`} />
      </clipPath>
      <g transform={`translate(${-anda} 0)`}>
        <g clipPath={`url(#${id}-a)`}>{pilha}</g>
      </g>
      <g transform={`translate(${anda} ${anda * 0.55})`}>
        <g clipPath={`url(#${id}-b)`}>{pilha}</g>
      </g>
    </g>
  )
}

/** O lugar do personagem no quadro. */
export interface Posto {
  x: number
  y: number
  w: number
  h: number
  espelho: boolean
  /** O alto da cabeca veio cortado e apareceria reto na tela: ele some aos poucos ali. */
  some: boolean
}

/**
 * Poe o recorte numa area. Quem foi cortado pela borda do quadro original tem
 * de encostar na borda da tela: senao ele flutua sem perna. `rostoAte` e a
 * altura (fracao da tela) de que o rosto nao passa: abaixo dela mora o letreiro.
 */
export function porNaTela(c: Cena, img: ImagemDoAnime, area: { x: number; y: number; w: number; h: number }, zoom = 1, espelho = false, rostoAte = 1): Posto {
  const asp = (img.caixa.w * img.largura) / (img.caixa.h * img.altura)
  const { c: alto, b, e, d } = img.toca
  const [esq, dir] = espelho ? [d, e] : [e, d]
  const folga = 30 * c.k
  // Cortado no alto (a testa encosta na borda): comeca fora da tela, se a area chega la em cima.
  const y0 = alto && area.y < c.H * 0.14 ? -folga : area.y
  const ate = area.y + area.h + (b ? folga : 0)
  // A altura manda. Inteiro, ele cabe na largura; cortado pela borda, pode passar dela: o rosto fica no meio.
  const inteiro = !alto && !esq && !dir
  const w = limita((ate - y0) * zoom * asp, esq && dir ? area.w * 1.06 : area.w * 0.72, area.w * (inteiro ? 1.3 : 2.5))
  const h = w / asp
  const rx = limita((img.rosto.x - img.caixa.x) / img.caixa.w, 0, 1)
  const fx = espelho ? 1 - rx : rx
  const mira = limita(0.6 + (w / area.w - 1) * 0.8, 0.6, 1)
  let x = area.x + area.w / 2 - w * (mira * fx + (1 - mira) * 0.5)
  if (esq) x = Math.min(x, area.x - folga)
  if (dir) x = Math.max(x, area.x + area.w - w + folga)
  if (esq && dir) x = limita(x, area.x + area.w - w + folga, area.x - folga)
  const solto = b ? ate - h : alto ? y0 : area.y + (area.h - h) / 2
  const rostoY = solto + ((img.rosto.y - img.caixa.y) / img.caixa.h) * h
  const y = solto - limita(rostoY - c.H * rostoAte, 0, c.H * 0.2)
  return { x, y, w, h, espelho, some: alto && y > 0 }
}

/** Onde o rosto dele cai na tela. */
export function rostoNaTela(img: ImagemDoAnime, p: Posto): P {
  const fx = (img.rosto.x - img.caixa.x) / img.caixa.w
  return [p.x + (p.espelho ? 1 - fx : fx) * p.w, p.y + ((img.rosto.y - img.caixa.y) / img.caixa.h) * p.h]
}

const dissolve = (ate: number): string => `linear-gradient(transparent 2%, #000 ${ate}%)`

export type Filtro = 'cel' | 'tinta' | 'duo' | 'silhueta' | 'pb' | 'banho'

export function Personagem({
  c,
  img,
  p,
  contorno = c.papel,
  sombra,
  filtro = 'cel',
  desde = 0,
  de = [0, 0],
  vida = 1,
  calmo = false,
  fino = false,
  some = 11,
}: {
  c: Cena
  img: ImagemDoAnime
  p: Posto
  contorno?: string | null
  sombra?: { x: number; y: number; cor: string }
  filtro?: Filtro
  desde?: number
  /** De onde ele vem, em px. */
  de?: P
  /** Quanto ele segue andando depois de assentar. */
  vida?: number
  /** Pousa, em vez de bater. */
  calmo?: boolean
  /** O contorno encostado nele, fino. */
  fino?: boolean
  /** Ate onde (%) a testa cortada se dissolve. */
  some?: number
}) {
  const i = c.d - desde
  const s = pose(i, calmo ? [1.03, 1.012, 1.004, 1] : [1.22, 1.04, 0.985, 1])
  if (s === null || !img.recorte) return null
  const vem = pose(i, calmo ? [1, 0.5, 0.2, 0.06, 0] : [1, 0.18, -0.05, 0]) ?? 0
  const devagar = 1 + Math.max(0, i - 3) * 0.0022 * vida
  const vira = p.espelho ? 'scaleX(-1)' : ''
  const mancha = (cor: string, dx = 0, dy = 0): React.ReactNode => (
    <div
      style={{
        position: 'absolute', inset: 0, transform: `translate(${dx}px, ${dy}px) ${vira}`, backgroundColor: cor,
        maskImage: `url("${img.contorno}")`, WebkitMaskImage: `url("${img.contorno}")`, maskSize: '100% 100%', WebkitMaskSize: '100% 100%',
      }}
    />
  )
  return (
    <div
      style={{
        position: 'absolute', left: p.x, top: p.y, width: p.w, height: p.h, transformOrigin: '50% 62%',
        ...(p.some ? { maskImage: dissolve(some), WebkitMaskImage: dissolve(some) } : {}),
        transform: `translate(${(de[0] * vem).toFixed(1)}px, ${(de[1] * vem).toFixed(1)}px) scale(${(s * devagar).toFixed(4)})`,
      }}
    >
      {/* A imagem de verdade garante que a mascara ja carregou antes de o quadro sair. */}
      <Img src={img.contorno} style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }} />
      {sombra && mancha(sombra.cor, sombra.x, sombra.y)}
      {contorno && !fino && mancha(contorno)}
      <Img src={img.recorte} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', maxWidth: 'none', transform: vira || undefined, filter: `url(#${filtro}-${c.id})${contorno && fino ? ` drop-shadow(0 0 ${1.6 * c.k}px ${contorno}) drop-shadow(0 0 ${1.6 * c.k}px ${contorno})` : ''}`, ...(calmo && i < 2 ? { opacity: [0.35, 0.8][i] } : {}) }} />
    </div>
  )
}

/** A cena num recorte de qualquer forma: a placa cobre o poligono, mirando `foco`. */
export function Quadro({
  c,
  img,
  forma,
  foco,
  zoom = 1,
  filtro = 'cel',
  borda = 0,
  corDaBorda,
  reticula = false,
  desloca = [0, 0],
}: {
  c: Cena
  img: ImagemDoAnime
  forma: readonly P[]
  foco?: { x: number; y: number }
  zoom?: number
  filtro?: Filtro
  borda?: number
  corDaBorda?: string
  reticula?: boolean
  desloca?: P
}) {
  const xs = forma.map((p) => p[0])
  const ys = forma.map((p) => p[1])
  const x = Math.min(...xs)
  const y = Math.min(...ys)
  const w = Math.max(...xs) - x
  const h = Math.max(...ys) - y
  const e = Math.max(w / img.largura, h / img.altura) * zoom
  const iw = img.largura * e
  const ih = img.altura * e
  const f = foco ?? img.rosto
  const clarear = limita(0.42 / Math.max(0.05, img.luz), 0.85, 3.2)
  const ix = limita(x + w / 2 - f.x * iw, x + w - iw, x)
  const iy = limita(y + h / 2 - f.y * ih, y + h - ih, y)
  return (
    <>
      <AbsoluteFill style={{ clipPath: poligono(forma), backgroundColor: c.tinta }}>
        <AbsoluteFill style={{ filter: reticula ? `url(#limiar-${c.id})` : `url(#${filtro}-${c.id})` }}>
          <Img
            src={img.placa}
            style={{ position: 'absolute', left: ix + desloca[0], top: iy + desloca[1], width: iw, height: ih, maxWidth: 'none', filter: reticula ? `grayscale(1) brightness(${(clarear * 1.42).toFixed(2)}) contrast(1.1)` : filtro === 'cel' ? undefined : `brightness(${clarear.toFixed(2)})` }}
          />
          {reticula && <Pontos c={c} />}
        </AbsoluteFill>
        {/* O traco do desenho por cima dos pontos: sem ele a reticula come o contorno dos olhos. */}
        {reticula && <Img src={img.placa} style={{ position: 'absolute', left: ix + desloca[0], top: iy + desloca[1], width: iw, height: ih, maxWidth: 'none', filter: `brightness(${clarear.toFixed(2)}) url(#traco-${c.id})` }} />}
      </AbsoluteFill>
      {borda > 0 && (
        <Folha c={c}>
          <path d={caminhoDe(forma, c.linha, 2 * c.k)} fill="none" stroke={corDaBorda ?? c.tinta} strokeWidth={borda} strokeLinejoin="miter" />
        </Folha>
      )}
    </>
  )
}

/**
 * A RETICULA DE VERDADE: a cena em cinza misturada com uma grade de pontos
 * borrados, e tudo cortado no meio -- o ponto cresce onde a cena e escura,
 * como na impressao do manga.
 */
function Pontos({ c }: { c: Cena }) {
  const g = 11 * c.k
  return (
    <div
      style={{
        position: 'absolute', left: '-50%', top: '-50%', width: '200%', height: '200%', transform: 'rotate(45deg)', opacity: 0.42,
        backgroundImage: 'radial-gradient(circle, #000 0%, #555 34%, #fff 72%)', backgroundSize: `${g}px ${g}px`,
      }}
    />
  )
}

/** Os filtros de tinta. As tabelas vao do escuro para o claro. */
export function Tintas({ c }: { c: Cena }) {
  const cinza = '0.30 0.59 0.11 0 0  0.30 0.59 0.11 0 0  0.30 0.59 0.11 0 0  0 0 0 1 0'
  const tabela = (cores: readonly string[], tipo: 'discrete' | 'table'): React.ReactNode => {
    const v = cores.map(canaisDe)
    const col = (i: number): string => v.map((x) => x[i]!.toFixed(3)).join(' ')
    return (
      <feComponentTransfer>
        <feFuncR type={tipo} tableValues={col(0)} />
        <feFuncG type={tipo} tableValues={col(1)} />
        <feFuncB type={tipo} tableValues={col(2)} />
      </feComponentTransfer>
    )
  }
  const comum = { x: '0%', y: '0%', width: '100%', height: '100%', colorInterpolationFilters: 'sRGB' } as const
  const contraste = { type: 'table', tableValues: '0 0.2 0.5 0.79 1' } as const
  const [r, g, b] = canaisDe(c.tinta)
  const soma = (h: string): number => canaisDe(h).reduce((s, v) => s + v, 0)
  const escura = soma(c.tinta) < soma(c.papel) ? c.tinta : c.papel
  const pagina = c.escura
  return (
    <svg width={0} height={0} style={{ position: 'absolute' }} aria-hidden>
      <defs>
        <filter id={`cel-${c.id}`} {...comum}>
          <feColorMatrix type="saturate" values="1.28" />
          <feComponentTransfer>
            <feFuncR {...contraste} />
            <feFuncG {...contraste} />
            <feFuncB {...contraste} />
          </feComponentTransfer>
        </filter>
        <filter id={`tinta-${c.id}`} {...comum}>
          <feGaussianBlur stdDeviation={1.2 * c.k} />
          <feColorMatrix type="matrix" values={cinza} />
          {tabela([c.tinta, c.tinta, misturar(c.tinta, c.cor, 0.5), c.cor, c.cor, c.papel, c.papel, c.papel], 'discrete')}
        </filter>
        <filter id={`duo-${c.id}`} {...comum}>
          <feColorMatrix type="matrix" values={cinza} />
          {tabela([c.tinta, misturar(c.tinta, c.cor, 0.75), c.cor, misturar(c.cor, c.papel, 0.8), c.papel], 'table')}
        </filter>
        <filter id={`pb-${c.id}`} {...comum}>
          <feColorMatrix type="matrix" values={cinza} />
          {tabela(pagina ? ['#050506', '#1d1c20', '#76737a', '#c9c5c4', '#f7f4ef'] : ['#111013', '#3a383d', '#8f8b8f', '#d9d5d0', '#fbf8f2'], 'table')}
        </filter>
        {/* O banho de cor: a cena continua ali, mergulhada na tinta da pagina. */}
        <filter id={`banho-${c.id}`} {...comum}>
          <feColorMatrix type="matrix" values={cinza} result="g" />
          <feComponentTransfer in="g" result="cor">
            {(['R', 'G', 'B'] as const).map((n, i) => {
              const v = [escura, misturar(escura, c.cor, 0.55), misturar(c.cor, escura, 0.12), misturar(c.cor, '#ffffff', 0.35), '#fff3e6'].map((h) => canaisDe(h)[i]!.toFixed(3)).join(' ')
              return n === 'R' ? <feFuncR key={n} type="table" tableValues={v} /> : n === 'G' ? <feFuncG key={n} type="table" tableValues={v} /> : <feFuncB key={n} type="table" tableValues={v} />
            })}
          </feComponentTransfer>
          <feComposite in="cor" in2="SourceGraphic" operator="arithmetic" k1="0" k2="0.68" k3="0.34" k4="0" />
        </filter>
        <filter id={`traco-${c.id}`} {...comum}>
          {/* Onde a cena e mais escura que a vizinhanca dela: o risco preto do desenho, sem as sombras grandes. */}
          <feColorMatrix type="matrix" values={cinza} result="g" />
          <feGaussianBlur in="g" stdDeviation={7 * c.k} result="b" />
          <feColorMatrix in="g" type="matrix" values="-1 0 0 0 1  0 -1 0 0 1  0 0 -1 0 1  0 0 0 1 0" result="neg" />
          <feComposite in="b" in2="neg" operator="arithmetic" k1="0" k2="0.5" k3="0.5" k4="0" result="dif" />
          <feColorMatrix in="dif" type="matrix" values={`0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 44 0 0 0 -22.9`} />
        </filter>
        <filter id={`limiar-${c.id}`} {...comum}>
          <feColorMatrix type="matrix" values={cinza} />
          {tabela([...Array<string>(9).fill(c.tinta), misturar(c.tinta, c.papel, 0.5), ...Array<string>(13).fill(c.papel)], 'discrete')}
        </filter>
        <filter id={`silhueta-${c.id}`} {...comum}>
          <feColorMatrix type="matrix" values={`0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 0 0 0 1 0`} />
        </filter>
      </defs>
    </svg>
  )
}

/** A reticula que cresce de um canto: bolinhas de tinta cada vez maiores. */
export function Degrade({ c, cor, de, ate, opacidade = 1 }: { c: Cena; cor: string; de: P; ate: P; opacidade?: number }) {
  const [ax, ay] = de
  const [bx, by] = ate
  const d = useMemo(() => {
    const g = 30 * c.k
    const vx = bx - ax
    const vy = by - ay
    const n2 = vx * vx + vy * vy
    let s = ''
    for (let j = -1; j * g * 0.5 < c.H + g; j++)
      for (let i = -1; i * g < c.W + g; i++) {
        const x = i * g + (j % 2 ? g / 2 : 0)
        const y = j * g * 0.5
        const q = limita(1 - ((x - ax) * vx + (y - ay) * vy) / n2, 0, 1.2) * g * 0.46
        if (q > 1.2 * c.k) s += `M${(x - q).toFixed(1)} ${y.toFixed(1)}a${q.toFixed(1)} ${q.toFixed(1)} 0 1 0 ${(2 * q).toFixed(1)} 0a${q.toFixed(1)} ${q.toFixed(1)} 0 1 0 ${(-2 * q).toFixed(1)} 0`
      }
    return s
  }, [c.W, c.H, c.k, ax, ay, bx, by])
  return (
    <Folha c={c} estilo={{ opacity: opacidade }}>
      <path d={d} fill={cor} />
    </Folha>
  )
}

/** As linhas de acao: cunhas da borda para o alvo, outro desenho a cada dois. */
export function Linhas({ c, cor, alvo, vazio = 0.34, quantas = 70, opacidade = 1 }: { c: Cena; cor: string; alvo: P; vazio?: number; quantas?: number; opacidade?: number }) {
  const r = sorteio(c.linha * 31 + 5, 7)
  const raio = Math.hypot(c.W, c.H)
  const alto = c.deitado ? 1 : 1.25
  let d = ''
  for (let i = 0; i < quantas; i++) {
    const a = ((i + r() * 0.9) / quantas) * Math.PI * 2
    const grossa = 0.004 + r() ** 3 * 0.03
    const fim = (vazio + r() * 0.22) * Math.min(c.W, c.H) * (c.deitado ? 1.1 : 1.25)
    const p = (ang: number, l: number): string => `${(alvo[0] + Math.cos(ang) * l).toFixed(0)} ${(alvo[1] + Math.sin(ang) * l * alto).toFixed(0)}`
    d += `M${p(a - grossa, raio)}L${p(a, fim)}L${p(a + grossa, raio)}Z`
  }
  return (
    <Folha c={c} estilo={{ opacity: opacidade }}>
      <path d={d} fill={cor} />
    </Folha>
  )
}

/** Uma faixa de tinta inclinada, que entra correndo. `y` = a altura dela no meio da tela. */
export function Faixa({ c, y, h, torto = -7, cor, desde = 0, lado = 1 }: { c: Cena; y: number; h: number; torto?: number; cor: string; desde?: number; lado?: 1 | -1 }) {
  const u = pose(c.d - desde, [0.34, 0.86, 1])
  if (u === null) return null
  const t = Math.tan((torto * Math.PI) / 180)
  const de = -80 * c.k
  const ate = de + (c.W + 160 * c.k) * u
  const X = (x: number): number => (lado > 0 ? x : c.W - x)
  const em = (x: number): number => y + (X(x) - c.W / 2) * t
  const bico = u < 1 ? h * 0.8 : 0
  const forma: P[] = [
    [X(de), em(de) - h / 2],
    [X(ate + bico), em(ate) - h / 2],
    [X(ate), em(ate) + h / 2],
    [X(de), em(de) + h / 2],
  ]
  return <path d={caminhoDe(forma, c.linha + 3, 2.5 * c.k)} fill={cor} />
}

/** O texto de apoio em tiras de papel, uma por linha. */
export function Tiras({
  c,
  texto,
  x,
  y,
  altura,
  cor,
  fundo,
  desde,
  max = 30,
  torto = -7,
}: {
  c: Cena
  texto: string
  x: number
  y: number
  altura: number
  cor: string
  fundo: string
  desde: number
  max?: number
  torto?: number
}) {
  const linhas = quebradas(texto, max, 4)
  return (
    <g transform={`rotate(${torto} ${x} ${y})`}>
      {linhas.map((l, i) => {
        const u = pose(c.d - desde - i * 2, [0.3, 1.05, 1])
        if (u === null) return null
        const pad = altura * 0.42
        const w = (larguraDe(l) * altura) / 100 + pad * 2
        const yy = y + i * altura * 1.78
        const r = sorteio(c.semente * 3 + i, 21)
        const forma: P[] = [
          [x - r() * 8 * c.k, yy - pad],
          [x + w * u + r() * 14 * c.k, yy - pad * (1 + r() * 0.2)],
          [x + w * u - r() * 14 * c.k, yy + altura + pad],
          [x - 12 * c.k, yy + altura + pad * (0.9 + r() * 0.2)],
        ]
        return (
          <Fragment key={i}>
            <path d={caminhoDe(forma, c.linha + i, 1.5 * c.k)} fill={fundo} />
            {u <= 1 && u > 0.5 && <Letreiro c={c} texto={l} x={x + pad * 0.9} y={yy} altura={altura} cor={cor} entrada="aparece" cada={0} />}
          </Fragment>
        )
      })}
    </g>
  )
}

/**
 * O QUADRO DE IMPACTO: dois desenhos em duas cores so, antes de tudo. E o soco
 * no olho do anime de luta, e o que tira a cara de "apareceu um texto".
 */
export function Impacto({ c, p, img }: { c: Cena; p: Posto | null; img: ImagemDoAnime | null }) {
  if (c.d > 1) return null
  const claro = c.d === 0
  const alvo: P = p ? [p.x + p.w / 2, p.y + p.h * 0.35] : [c.W / 2, c.H * 0.42]
  const maior = p && { ...p, x: p.x - p.w * 0.06, y: p.y - p.h * 0.05, w: p.w * 1.12, h: p.h * 1.12 }
  return (
    <AbsoluteFill style={{ backgroundColor: claro ? c.papel : c.tinta }}>
      <Linhas c={{ ...c, linha: c.linha + c.d * 5 }} cor={claro ? c.tinta : c.cor} alvo={alvo} vazio={0.3} quantas={46} />
      {maior && img?.recorte ? (
        <Personagem c={{ ...c, d: 3 }} img={img} p={maior} contorno={claro ? null : c.papel} filtro={claro ? 'silhueta' : 'tinta'} vida={0} />
      ) : (
        img && (
          <AbsoluteFill style={{ filter: claro ? undefined : 'invert(1)' }}>
            <Quadro c={c} img={img} forma={telaToda(c)} filtro="tinta" zoom={1.15} />
          </AbsoluteFill>
        )
      )}
    </AbsoluteFill>
  )
}
