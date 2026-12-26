import { larguraAlta } from './letras-do-cartaz'
import { sorteio } from './estilo-do-motion'
import { numerosDaFala } from './pagina'
import { pincelar, type Pincelada, type Ponto } from './pincel'
import type { LugarDoRosto } from './rosto'

/**
 * (2.32) O ALERTA DE SPOILER: "sempre que abordar um tema do manga que esteja na
 * frente do anime". A ideia e a propria noticia: O VIDEO VIRA MANGA. A tinta passa
 * por cima da tela e, onde havia anime, fica a pagina impressa -- preto, papel e
 * reticula --, ainda andando, com o SPOILER batido por cima. Vale para qualquer
 * coisa que esteja no ar: a cena, ele falando ou a tela dividida.
 *
 * Clipe comprido: depois do alerta fica um SELO pequeno no canto ate ele acabar.
 *
 * Aqui mora a conta (o tempo e os lugares); o desenho, em src/remotion/Spoiler.tsx.
 */

const FPS = 24000 / 1001
/** Tudo anda de 2 em 2 quadros, como nas cenas de anime. */
const PASSO = 2
/** Quanto dura o alerta em si, em quadros (2,4 s). */
export const QUADROS_DO_ALERTA = 58
/** Menos que isto sobrando depois do alerta nao vale um selo. */
const SELO_MINIMO = 12
/** Os desenhos da entrada: a tinta cobre a tela (0 e 1), a tela preta (2), e a pancada (3). */
export const BATE = 3
/** Quando o som bate, em segundos do clipe. */
export const BATE_SEC = (BATE * PASSO) / FPS

export interface MomentoDoSpoiler {
  fase: 'alerta' | 'selo'
  /** O desenho da vez, dentro da fase, e quantos ela tem. */
  d: number
  n: number
}

/** Quantos quadros sao de alerta; o que passa disso e do selo. */
export const quadrosDoAlerta = (duracao: number): number => (duracao < QUADROS_DO_ALERTA + SELO_MINIMO ? duracao : QUADROS_DO_ALERTA)

export function momentoDoSpoiler(quadro: number, duracao: number): MomentoDoSpoiler {
  const a = quadrosDoAlerta(duracao)
  if (quadro < a) return { fase: 'alerta', d: Math.floor(quadro / PASSO), n: Math.ceil(a / PASSO) }
  return { fase: 'selo', d: Math.floor((quadro - a) / PASSO), n: Math.ceil((duracao - a) / PASSO) }
}

/** O video esta virado em manga neste desenho? Muda sempre com a tinta cobrindo a tela. */
export const emManga = (m: MomentoDoSpoiler): boolean => m.fase === 'alerta' && m.d >= BATE - 1 && m.d < m.n - 2

/** Quanto a tinta ja andou (`ate`) e quanto ja foi embora (`de`). null = sem tinta na tela. */
export function tintaDoSpoiler(m: MomentoDoSpoiler): { ate: number; de: number; cheia: boolean; volta: boolean } | null {
  if (m.fase !== 'alerta') return null
  if (m.d < BATE) return { ate: [0.55, 1, 1][m.d]!, de: 0, cheia: m.d === BATE - 1, volta: false }
  const falta = m.n - m.d
  if (falta > 4) return null
  return { ate: falta === 4 ? 0.6 : 1, de: falta === 1 ? 0.62 : falta === 2 ? 0.2 : 0, cheia: falta === 3, volta: true }
}

/** As pinceladas que cobrem a tela: faixas deitadas, uma indo e a outra voltando. */
export function pinceladasDaTela(W: number, H: number, semente: number, quantas = W > H ? 4 : 6): Pincelada[] {
  const r = sorteio(semente, 91)
  const alta = H / quantas
  return Array.from({ length: quantas }, (_, i) => {
    const y = alta * (i + 0.5)
    const sobe = alta * (0.35 + r() * 0.3)
    const pts: Ponto[] = Array.from({ length: 16 }, (_, k) => {
      const u = k / 15
      return [-0.12 * W + u * 1.24 * W, y + sobe * (0.5 - u) + Math.sin(u * 5 + i) * alta * 0.06] as const
    })
    return pincelar(i % 2 ? pts.reverse() : pts, alta * 1.55, semente * 7 + i, 0.25, 40)
  })
}

export interface LugaresDoSpoiler {
  /** A palavra: o meio dela, a escala (px por unidade da letra) e a altura na medida da letra. */
  x: number
  y: number
  escala: number
  h: number
  largura: number
  /** O giro de tudo, em graus. */
  gira: number
}

/** O meio da palavra, em fracao da altura: embaixo do meio, para o rosto de quem esta em cena ficar livre. */
export const ALTURA_DA_PALAVRA = 0.6
const DEITADA = 0.7
/** Quanto ele pode subir e descer a palavra (% da altura): alem disto ela sai da tela. */
export const SOBE_E_DESCE = { min: -30, max: 14 } as const

/**
 * Onde a palavra fica quando ELE esta na tela (o `y` do clipe, em %): dividida, ela
 * mora na emenda; so ele, embaixo do rosto. `divisao` = a parte da tela que e dele.
 */
export function alturaComRosto(lugar: LugarDoRosto | null, divisao: number): number {
  // Um pouco acima da emenda: a tira de baixo cairia nos olhos dele.
  if (lugar === 'baixo') return Math.round((1 - divisao - 0.05 - ALTURA_DA_PALAVRA) * 100)
  if (lugar === 'cima') return Math.round((divisao - ALTURA_DA_PALAVRA) * 100)
  if (lugar === 'cheio') return 10
  return 0
}

/** A palavra na tela. `y` = quanto ele a subiu ou desceu, em % da altura. */
export function lugaresDoSpoiler(palavra: string, W: number, H: number, y = 0): LugaresDoSpoiler {
  const deitado = W > H
  const largura = larguraAlta(palavra)
  const escala = Math.min(((deitado ? 0.56 : 0.84) * W) / largura, (deitado ? 0.0042 : 0.0026) * H)
  const h = Math.min(260, ((deitado ? 0.38 : 0.28) * H) / escala)
  const sobe = Math.min(SOBE_E_DESCE.max, Math.max(SOBE_E_DESCE.min, y)) / 100
  const gira = deitado ? -4 : -6
  // Girada, ela ocupa mais altura do que a letra: o controle nunca a leva para fora do quadro.
  const a = (Math.abs(gira) * Math.PI) / 180
  const meia = ((largura * escala) / 2) * Math.sin(a) + ((h * escala) / 2) * Math.cos(a)
  const meio = Math.min(H * 0.97 - meia, Math.max(H * 0.03 + meia, H * ((deitado ? DEITADA : ALTURA_DA_PALAVRA) + sobe)))
  // Deitado, um pouco para a esquerda: o japones mora na direita.
  return { x: W * (deitado ? 0.43 : 0.492), y: meio, escala, h, largura, gira }
}

// ------------------------------------------------------------- o que ele diz

const nua = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')
const CAPITULO = /^(capitulos?|cap)$/

/** O capitulo que ele cita perto do alerta: um pouco antes ou no assunto que vem depois. null = nao cita. */
export function capituloDaFala(palavras: readonly { text: string; start: number; end: number }[], at: number, antes = 8, depois = 40): number | null {
  const achados = numerosDaFala(palavras)
    .filter((n) => n.at >= at - antes && n.at <= at + depois && Number.isInteger(n.valor) && n.valor > 0 && CAPITULO.test(nua(palavras[n.de - 1]?.text ?? '')))
    .sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))
  return achados[0]?.valor ?? null
}
export const escreverCapitulo = (n: number | string): string => {
  const t = String(n).trim()
  return t === '' ? '' : /^\d/.test(t) ? `CAP. ${t}` : t.toLocaleUpperCase('pt-BR')
}

/** Segundos em que o alerta cobre a tela, de um clipe que toca `toca` segundos: o resto e so o selo. */
export const alertaEmSegundos = (toca: number): number => {
  const q = Math.round(toca * FPS)
  return q === quadrosDoAlerta(q) ? toca : quadrosDoAlerta(q) / FPS
}
export const ALERTA_SEC = QUADROS_DO_ALERTA / FPS
/** O selo aparece com este tamanho de clipe? */
export const temSelo = (toca: number): boolean => alertaEmSegundos(toca) < toca
