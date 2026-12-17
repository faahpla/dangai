/**
 * (2.26) A AREA DOS APPS: "uma opcao de overlay de area do tiktok/reels/shorts
 * igual tem no capcut". Onde cada app desenha a propria interface por cima do
 * video publicado, em px de um quadro de 1080 x 1920.
 *
 * Nenhum dos tres publica medida oficial para o video comum (so para anuncio),
 * e ela muda com o celular e com o tamanho da descricao. Os numeros sao os da
 * interface em repouso, com duas linhas de texto embaixo: servem para decidir
 * onde por a letra, e nao para encostar nela.
 */
export const APPS = ['tiktok', 'reels', 'shorts'] as const
export type AppDeVideo = (typeof APPS)[number]
/** Qual area esta na previa. 'todos' = a soma dos tres: o que sobra vale para publicar em qualquer um. */
export type AreaEscolhida = AppDeVideo | 'todos' | null

export interface AreaDoApp {
  nome: string
  /** Altura coberta em cima e embaixo. */
  topo: number
  base: number
  /** A coluna dos botoes: largura, a partir da borda direita, e onde ela comeca. */
  botoes: number
  botoesDe: number
}

export const QUADRO_DO_APP = { w: 1080, h: 1920 } as const

export const AREA_DO_APP: Record<AppDeVideo, AreaDoApp> = {
  tiktok: { nome: 'TikTok', topo: 150, base: 370, botoes: 150, botoesDe: 830 },
  reels: { nome: 'Reels', topo: 170, base: 340, botoes: 140, botoesDe: 1010 },
  shorts: { nome: 'Shorts', topo: 140, base: 350, botoes: 160, botoesDe: 880 },
}

/** A area de um app, ou a pior medida de cada lado quando sao os tres. */
export function areaDe(qual: AppDeVideo | 'todos'): AreaDoApp {
  if (qual !== 'todos') return AREA_DO_APP[qual]
  const todas = APPS.map((a) => AREA_DO_APP[a])
  return {
    nome: 'Os três',
    topo: Math.max(...todas.map((a) => a.topo)),
    base: Math.max(...todas.map((a) => a.base)),
    botoes: Math.max(...todas.map((a) => a.botoes)),
    botoesDe: Math.min(...todas.map((a) => a.botoesDe)),
  }
}

/** Um retangulo em fracao do quadro. */
export interface Retangulo {
  x: number
  y: number
  w: number
  h: number
}

/** As faixas cobertas, em fracao do quadro: em cima, embaixo e os botoes. */
export function faixasCobertas(qual: AppDeVideo | 'todos'): { onde: 'topo' | 'base' | 'botoes'; r: Retangulo }[] {
  const a = areaDe(qual)
  const { w, h } = QUADRO_DO_APP
  return [
    { onde: 'topo', r: { x: 0, y: 0, w: 1, h: a.topo / h } },
    { onde: 'base', r: { x: 0, y: 1 - a.base / h, w: 1, h: a.base / h } },
    { onde: 'botoes', r: { x: 1 - a.botoes / w, y: a.botoesDe / h, w: a.botoes / w, h: 1 - (a.botoesDe + a.base) / h } },
  ]
}

/** Quanto de `a` fica dentro de `b`, de 0 a 1. */
export function coberto(a: Retangulo, b: Retangulo): number {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  const area = a.w * a.h
  return w <= 0 || h <= 0 || area <= 0 ? 0 : (w * h) / area
}

/**
 * Onde uma letra entra debaixo da interface, ou null. Encostar nao conta: so
 * quando passa uns 15 px para dentro, que e quando o botao come a letra.
 */
export function debaixoDe(r: Retangulo, qual: AppDeVideo | 'todos'): 'topo' | 'base' | 'botoes' | null {
  for (const f of faixasCobertas(qual)) {
    const w = Math.min(r.x + r.w, f.r.x + f.r.w) - Math.max(r.x, f.r.x)
    const h = Math.min(r.y + r.h, f.r.y + f.r.h) - Math.max(r.y, f.r.y)
    if (w * QUADRO_DO_APP.w > 15 && h * QUADRO_DO_APP.h > 15) return f.onde
  }
  return null
}
