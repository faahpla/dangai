import { segundosDoClipe, VIDEO_FPS, type Scene, type ScenePlan } from './contract'
import { cortarBlocoEm } from './cortar-bloco'
import { abrirEspaco } from './indices'
import { ehDividido, type LugarDoRosto } from './rosto'

/**
 * (2.26) A DINAMICA: "quero uma dinamica boa entre a minha gravacao na tela
 * inteira, momentos so com a cena do anime e momentos onde a tela vai estar
 * dividida". O lugar dele mora no bloco (shared/rosto.ts), e escolher bloco por
 * bloco num painel nao da ritmo a ninguem. Aqui a troca e um GESTO NO TEMPO,
 * como a mesa de corte de uma transmissao: dali em diante a tela e esta, ate a
 * proxima troca. Os blocos se partem (e se juntam de volta) por baixo.
 *
 * So conta: sem disco, sem React.
 */
export type Modo = 'eu' | 'dividido' | 'anime' | 'janela'
export const modoDoLugar = (l: LugarDoRosto): Modo => (l === 'cheio' ? 'eu' : l === 'nenhum' ? 'anime' : l === 'janela' ? 'janela' : 'dividido')

export interface BlocoDaTela {
  de: number
  ate: number
  /** O que se ve neste bloco. */
  lugar: LugarDoRosto
  /** Ele pediu o anime aqui, mas o bloco ainda so tem ele. */
  falta: boolean
}
/** Uma faixa de tempo com a mesma tela, e os blocos dela. */
export interface TrechoDaTela extends BlocoDaTela {
  blocos: number[]
}
export function trechosDaTela(blocos: readonly BlocoDaTela[]): TrechoDaTela[] {
  const saida: TrechoDaTela[] = []
  blocos.forEach((b, i) => {
    const u = saida.at(-1)
    if (u && u.lugar === b.lugar && u.falta === b.falta) {
      u.ate = b.ate
      u.blocos.push(i)
    } else saida.push({ ...b, blocos: [i] })
  })
  return saida
}

/** A divisao que ele mais usa neste video; sem nenhuma, ele embaixo (ou a direita, no deitado). */
export function divisaoDele(lugares: readonly (LugarDoRosto | undefined)[], deitado: boolean): LugarDoRosto {
  const conta = new Map<LugarDoRosto, number>()
  for (const l of lugares) if (l && ehDividido(l)) conta.set(l, (conta.get(l) ?? 0) + 1)
  return [...conta].sort((a, b) => b[1] - a[1])[0]?.[0] ?? (deitado ? 'direita' : 'baixo')
}

/**
 * ONDE A TROCA CAI. Um corte que ja existe perto dali ganha (nao nasce lasca de
 * bloco); senao, o comeco da palavra mais perto: a troca no meio de uma palavra
 * parece erro. Com o video tocando, a mao chega atrasada: olha mais para tras.
 */
export function instanteDaTroca(t: number, cortes: readonly number[], palavras: readonly { start: number }[], tocando = false): number {
  const antes = tocando ? 0.5 : 0.2
  const depois = tocando ? 0.15 : 0.2
  // Ninguem aperta no instante em que pensou: tocando, a mira e um pouco antes da agulha.
  const alvo = tocando ? t - 0.18 : t
  const perto = (x: readonly number[]): number | undefined =>
    x.filter((v) => v >= t - antes && v <= t + depois).sort((a, b) => Math.abs(a - alvo) - Math.abs(b - alvo))[0]
  return perto(cortes) ?? perto(palavras.map((p) => p.start)) ?? t
}

/** A copia que nasceu de uma troca, e nao do C dele: so essas se juntam de volta sozinhas. */
const MARCA = 'tela'
const raizDe = (id: string): string => id.replace(new RegExp(`(\\+${MARCA}\\d+)+$`), '')

/** As duas metades de uma troca que deixou de existir voltam a ser um bloco. */
function juntarDeVolta<I extends { id: string }>(plan: ScenePlan, images: readonly I[], i: number): { plan: ScenePlan; images: I[] } | null {
  const a = plan.scenes[i - 1]
  const b = plan.scenes[i]
  if (!a || !b || b.transitionIn !== 'cut' || a.rosto !== b.rosto) return null
  const ia = images[a.imageIndex]
  const ib = images[b.imageIndex]
  if (!ia || !ib || raizDe(ib.id) === ib.id || raizDe(ib.id) !== raizDe(ia.id)) return null
  const andou = segundosDoClipe(a, a.end - a.start)
  if (Math.abs(a.sourceStart + andou - b.sourceStart) > 0.02) return null
  // Mexeu num dos dois depois: ja sao dois blocos de verdade.
  const resto = (c: Scene): string => JSON.stringify({ ...c, start: 0, end: 0, imageIndex: 0, imageIndexB: c.imageIndexB === null ? null : 0, sourceStart: 0, sourceStartB: 0, transitionIn: 'cut', transicao: null })
  const daImagem = (x: I): string => JSON.stringify({ ...x, id: '' })
  if (resto(a) !== resto(b) || daImagem(ia) !== daImagem(ib)) return null
  const saem = [b.imageIndex, ...(b.imageIndexB === null ? [] : [b.imageIndexB])].sort((x, y) => y - x)
  let scenes = plan.scenes.flatMap((c, n) => (n === i ? [] : [n === i - 1 ? { ...c, end: b.end } : c]))
  for (const s of saem) scenes = scenes.map((c) => abrirEspaco(c, s, -1))
  return { plan: { ...plan, scenes }, images: images.filter((_, n) => !saem.includes(n)) }
}

export interface Pintura<I> {
  plan: ScenePlan
  images: I[]
  /** Os blocos do trecho, no plano novo. */
  blocos: number[]
  /** Para onde foi cada bloco de antes (o primeiro pedaco dele): a escolha dele nao muda de bloco. */
  paraOnde: (antes: number) => number
}
/**
 * PINTA [de, ate) COM UM LUGAR. Parte os blocos das pontas quando a troca cai
 * no meio deles. `trancada` = os cortes nao se mexem: vale o bloco inteiro.
 */
export function pintarATela<I extends { id: string }>(
  plan: ScenePlan,
  images: readonly I[],
  de: number,
  ate: number,
  lugar: LugarDoRosto,
  trancada = false,
): Pintura<I> {
  const inicios = plan.scenes.map((c) => c.start + 1e-4)
  let p = { plan, images: [...images] as I[] }
  // Lasca de menos de 4 quadros nao e bloco: a ponta encosta no corte.
  const folga = 4 / VIDEO_FPS
  if (!trancada)
    for (const t of [ate, de]) {
      if (p.plan.scenes.some((c) => Math.abs(c.start - t) < folga || Math.abs(c.end - t) < folga)) continue
      p = cortarBlocoEm(p.plan, p.images, t, MARCA) ?? p
    }
  const dentro = (c: Scene): boolean => (trancada ? c.start < ate - folga && c.end > de + folga : (c.start + c.end) / 2 >= de && (c.start + c.end) / 2 < ate)
  p = { ...p, plan: { ...p.plan, scenes: p.plan.scenes.map((c) => (dentro(c) ? { ...c, rosto: lugar } : c)) } }
  for (let i = p.plan.scenes.length - 1; i > 0; i--) p = juntarDeVolta(p.plan, p.images, i) ?? p
  const noFim = p.plan.scenes
  const achar = (t: number): number => {
    const i = noFim.findIndex((c) => t >= c.start && t < c.end)
    return i < 0 ? noFim.length - 1 : i
  }
  return { ...p, blocos: noFim.flatMap((c, i) => (dentro(c) ? [i] : [])), paraOnde: (antes) => achar(inicios[antes] ?? 0) }
}

// ------------------------------------------------------------- a sugestao

export interface BlocoParaSugerir {
  de: number
  ate: number
  /** Ha uma cena do anime neste bloco (senao, so ele aparece). */
  temCena: boolean
  comecaFrase: boolean
  /** A frase que comeca aqui vira o assunto ("so que", "mas"). */
  virada: boolean
}
/** Quanto cada tela aguenta, em segundos: [ja pode trocar, tem de trocar]. */
const FOLEGO = { short: { dividido: [2.2, 5], nenhum: [1.8, 4.5] }, long: { dividido: [5, 12], nenhum: [4, 10] } } as const
/** Sem ve-lo na tela inteira por tanto tempo, a proxima virada e dele. */
const SEM_ELE = { short: 9, long: 35 } as const

/**
 * UMA DINAMICA PARA COMECAR: onde so ha ele, ele; nos blocos com anime, a tela
 * dividida traz a cena e o anime sozinho a mostra, revezando nos comecos de
 * frase. Na virada do assunto, se faz tempo, ele volta inteiro; e fecha o video
 * olhando para a camera. So usa os cortes que ja existem.
 */
export function sugerirATela(blocos: readonly BlocoParaSugerir[], divisao: LugarDoRosto, formato: 'short' | 'long'): LugarDoRosto[] {
  const total = blocos.at(-1)?.ate ?? 0
  const folego = FOLEGO[formato]
  const saida: LugarDoRosto[] = []
  // A ultima frase e dele, quando cabe: e onde ele fala com quem esta vendo.
  let fim = blocos.length
  for (let i = blocos.length - 1; i > 0; i--)
    if (blocos[i]!.comecaFrase) {
      const dura = total - blocos[i]!.de
      if (total > 12 && dura >= 1 && dura <= 6) fim = i
      break
    }
  let modo: 'dividido' | 'nenhum' = 'dividido'
  let desde = 0
  let euAte = 0
  blocos.forEach((b, i) => {
    if (!b.temCena || i >= fim) {
      saida.push('cheio')
      euAte = b.ate
      return
    }
    const dura = b.ate - b.de
    if (b.virada && b.comecaFrase && b.de - euAte >= SEM_ELE[formato] && dura >= 0.8 && dura <= 5) {
      saida.push('cheio')
      euAte = b.ate
      return
    }
    if (i === 0 || saida[i - 1] === 'cheio') {
      // Saindo dele, a divisao e a ponte. Um trecho curtinho vai direto para o anime.
      let ate = b.ate
      for (let j = i + 1; j < fim && blocos[j]!.temCena; j++) ate = blocos[j]!.ate
      modo = i > 0 && ate - b.de < 1.4 ? 'nenhum' : 'dividido'
      desde = b.de
    } else {
      const [pode, tem] = folego[modo]
      const ja = b.de - desde
      // Um bloco comprido a frente: melhor trocar cedo do que ficar parado na mesma tela.
      const estoura = b.ate - desde > tem
      if (ja >= tem || (ja >= pode && (b.comecaFrase || estoura)) || (ja >= 1.4 && b.ate - desde > tem * 1.2)) {
        modo = modo === 'dividido' ? 'nenhum' : 'dividido'
        desde = b.de
      }
    }
    saida.push(modo === 'dividido' ? divisao : 'nenhum')
  })
  return saida
}

const VIRADAS = /^(so que|mas|porem|agora|acontece que|na verdade|no entanto|entretanto|e ai|o problema)\b/
/** O que a sugestao precisa saber de cada bloco, tirado das palavras ditas. */
export function blocosParaSugerir(
  cenas: readonly { de: number; ate: number; temCena: boolean }[],
  palavras: readonly { text: string; start: number }[],
): BlocoParaSugerir[] {
  return cenas.map((c) => {
    const i = palavras.findIndex((p) => p.start >= c.de - 0.12)
    const antes = palavras[i - 1]?.text.trim() ?? '.'
    const comecaFrase = i >= 0 && palavras[i]!.start < c.ate && /[.!?…]["'”’)\]]*$/.test(antes)
    const fala = palavras
      .slice(Math.max(0, i), i + 3)
      .map((p) => p.text.toLowerCase().normalize('NFD').replace(/[^a-z ]/g, ''))
      .join(' ')
    return { ...c, comecaFrase, virada: comecaFrase && VIRADAS.test(fala) }
  })
}

/**
 * O video virou (vertical <-> horizontal): a divisao vira junto. Em cima e
 * embaixo, num quadro deitado, sobra uma tira onde o rosto nao cabe.
 */
export function divisaoNoFormato(l: LugarDoRosto, deitado: boolean): LugarDoRosto {
  if (deitado) return l === 'cima' ? 'esquerda' : l === 'baixo' ? 'direita' : l
  return l === 'esquerda' ? 'cima' : l === 'direita' ? 'baixo' : l
}
