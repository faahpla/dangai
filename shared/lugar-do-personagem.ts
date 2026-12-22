import { limita, type ImagemDoAnime } from './anime'

/**
 * (2.31) O PERSONAGEM CORTADO NUNCA APARECE CORTADO.
 *
 * O quadro do anime quase sempre corta alguem: a testa no alto, o ombro do lado, o
 * corpo embaixo. Recortado e posto em outro lugar, esse corte vira uma linha reta no
 * meio da tela. A regra, para TODA peca que usa recorte: o lado que veio cortado sai
 * pela borda da janela onde ele e desenhado. Se nao da, a peca usa a cena inteira,
 * sem recorte (null). Nao ha terceiro caminho: desbotar o corte tambem aparece.
 */

/** A margem transparente em volta do recorte, em pixels da placa (e onde o contorno de tinta cabe). */
export const FOLGA_DO_RECORTE = 26

export interface Retangulo {
  x: number
  y: number
  w: number
  h: number
}

type Imagem = Pick<ImagemDoAnime, 'largura' | 'altura' | 'caixa' | 'toca' | 'rosto'>

/** Os lados cortados como aparecem na tela: espelhado, a esquerda vira a direita. */
export const ladosCortados = (img: Pick<ImagemDoAnime, 'toca'>, espelho = false): ImagemDoAnime['toca'] => (espelho ? { ...img.toca, e: img.toca.d, d: img.toca.e } : img.toca)

/** O personagem de verdade dentro do arquivo do recorte, sem a margem transparente. */
export function corpoNaTela(img: Imagem, p: Retangulo): Retangulo {
  const fx = (FOLGA_DO_RECORTE / (img.caixa.w * img.largura)) * p.w
  const fy = (FOLGA_DO_RECORTE / (img.caixa.h * img.altura)) * p.h
  return { x: p.x + fx, y: p.y + fy, w: p.w - 2 * fx, h: p.h - 2 * fy }
}

/** Algum corte ficou a mostra dentro da janela? `tapado` = os lados que a propria peca cobre (o pe que some no degrade). */
export function corteAVista(img: Imagem, p: Retangulo, janela: Retangulo, { espelho = false, tapado = [] as readonly ('c' | 'b' | 'e' | 'd')[] } = {}): ('c' | 'b' | 'e' | 'd')[] {
  const t = ladosCortados(img, espelho)
  const o = corpoNaTela(img, p)
  const erro = 0.01
  return (
    [
      ['c', t.c && o.y > janela.y + erro],
      ['b', t.b && o.y + o.h < janela.y + janela.h - erro],
      ['e', t.e && o.x > janela.x + erro],
      ['d', t.d && o.x + o.w < janela.x + janela.w - erro],
    ] as const
  )
    .filter(([lado, aparece]) => aparece && !tapado.includes(lado))
    .map(([lado]) => lado)
}

export interface ComoEsconder {
  espelho?: boolean
  tapado?: readonly ('c' | 'b' | 'e' | 'd')[]
  /** Quanto passa da borda: cobre o tranco da entrada (fracao do tamanho dele). */
  margem?: number
  /** Ate quanto ele pode crescer, e andar (em pixels), para o corte sair da janela. */
  cresce?: number
  andaX?: number
  andaY?: number
}

/**
 * O lugar pedido, mexido o minimo para nenhum corte aparecer: cresce em volta do
 * rosto e anda ate a borda. null = so com estrago na composicao; quem chama usa a cena.
 */
export function esconderCortes(img: Imagem, p: Retangulo, janela: Retangulo, como: ComoEsconder = {}): Retangulo | null {
  const { espelho = false, tapado = [], margem = 0, cresce = 1.6, andaX = Infinity, andaY = Infinity } = como
  const lados = ladosCortados(img, espelho)
  const corta = (l: 'c' | 'b' | 'e' | 'd'): boolean => lados[l] && !tapado.includes(l)
  const fx = (img.rosto.x - img.caixa.x) / img.caixa.w
  const rx = Math.min(1, Math.max(0, espelho ? 1 - fx : fx))
  const ry = Math.min(1, Math.max(0, (img.rosto.y - img.caixa.y) / img.caixa.h))
  for (let s = 1; s <= cresce + 1e-6; s += 0.01) {
    const q = { x: p.x - p.w * (s - 1) * rx, y: p.y - p.h * (s - 1) * ry, w: p.w * s, h: p.h * s }
    const o = corpoNaTela(img, q)
    const mx = margem * q.w
    const my = margem * q.h
    // Embaixo a beirada e irregular (o manto na pedra): afunda ate a parte mais alta dela sair.
    const fundo = my + (0.03 * q.h) / img.caixa.h
    // Quanto precisa andar: de `de` ate `ate`, e o mais perto de zero ganha.
    const andar = (inicio: number, tamanho: number, j0: number, j1: number, m: number, antes: boolean, depois: boolean, limite: number, n = m): number | null => {
      const ate = antes ? j0 - m - inicio : Infinity
      const de = depois ? j1 + n - (inicio + tamanho) : -Infinity
      if (de > ate) return null
      const v = Math.min(ate, Math.max(de, 0))
      return Math.abs(v) <= limite ? v : null
    }
    const dx = andar(o.x, o.w, janela.x, janela.x + janela.w, mx, corta('e'), corta('d'), andaX)
    const dy = andar(o.y, o.h, janela.y, janela.y + janela.h, my, corta('c'), corta('b'), andaY, fundo)
    if (dx !== null && dy !== null) return { ...q, x: q.x + dx, y: q.y + dy }
  }
  return null
}

/**
 * Ele cabe entre dois lados, com o contorno e o quanto ainda cresce? Quem passa da
 * moldura por cima so passa se couber: senao a moldura corta o cabelo em linha reta.
 */
export function cabeDosLados(p: Retangulo, x0: number, x1: number, cresce = 0): boolean {
  const m = (p.w * cresce) / 2
  return p.x - m >= x0 && p.x + p.w + m <= x1
}

/** O degrade que apaga quem foi cortado embaixo: ele ja sumiu quando o corte chega. */
export function sumirNoPe(img: Imagem, p: Retangulo, H: number, ate = H, longo = 0.18): string | null {
  const o = corpoNaTela(img, p)
  const pe = Math.min(img.toca.b ? o.y + o.h : Infinity, ate)
  if (pe >= H) return null
  const fim = (pe / H) * 100 - 0.6
  return `linear-gradient(#000 ${(fim - longo * 100).toFixed(1)}%, transparent ${fim.toFixed(1)}%)`
}

// ------------------------------------------------------- os lugares das pecas

/** O lugar do personagem no quadro. */
export interface Posto extends Retangulo {
  espelho: boolean
}

/**
 * Poe o recorte numa area. `rostoAte` e a altura (fracao da tela) de que o rosto nao
 * passa: abaixo dela mora o letreiro. Quem foi cortado pela borda do quadro original
 * sai pela borda da `janela` (a tela, se nao disser): o corte NUNCA fica a mostra. Se
 * nao da sem estragar a composicao, volta null, e a peca usa a cena sem recorte.
 */
export function porNaTela(
  c: { W: number; H: number; k: number },
  img: ImagemDoAnime,
  area: Retangulo,
  zoom = 1,
  espelho = false,
  rostoAte = 1,
  { janela = { x: 0, y: 0, w: c.W, h: c.H }, tapado = [] }: { janela?: Retangulo; tapado?: readonly ('c' | 'b' | 'e' | 'd')[] } = {},
): Posto | null {
  const asp = (img.caixa.w * img.largura) / (img.caixa.h * img.altura)
  const { c: alto, b, e: esq, d: dir } = ladosCortados(img, espelho)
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
  // A margem cobre o tranco da entrada, que encolhe ele 1,5% por um desenho.
  const certo = esconderCortes(img, { x, y, w, h }, janela, { espelho, tapado, margem: 0.02, andaX: c.W * 0.14, andaY: c.H * 0.14 })
  return certo && { ...certo, espelho }
}

/**
 * Onde o personagem fica no painel: o rosto no meio, grande, e nenhum corte a mostra.
 * O lado em que o quadro do anime o cortou encosta na borda do painel, sempre.
 */
export function lugarNaPagina(m: ImagemDoAnime, w: number, h: number): Retangulo | null {
  const corpoH = m.caixa.h * m.altura
  const base = (h * 0.95) / corpoH
  // De corpo inteiro ele fica pequeno: chega mais perto, ate o rosto ter um tamanho bom.
  const perto = Math.min(base * 1.4, (w * 0.24) / Math.max(1, m.tamanhoDoRosto * m.largura))
  const e = Math.max(base, perto)
  const f = { w: m.caixa.w * m.largura * e, h: corpoH * e }
  // Maior que o painel: o rosto fica a vista, e quem sai por baixo e o corpo.
  const rosto = (m.rosto.y - m.caixa.y) * m.altura * e
  const y = f.h <= h ? h - f.h : Math.min(h * 0.05, Math.max(h - f.h, h * 0.36 - rosto))
  return esconderCortes(m, { x: w / 2 - (m.rosto.x - m.caixa.x) * m.largura * e, y, ...f }, { x: 0, y: 0, w, h }, { cresce: 2.2, andaX: w * 0.3, margem: 0.002 })
}
