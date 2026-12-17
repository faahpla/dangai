/**
 * (2.26) O CLEAN: "coisa clean so que dinamica, coisa bonita e nao generica".
 *
 * A primeira versao eram etiquetas coladas em cima do video, e isso qualquer
 * template tem. Aqui QUEM SE MEXE E A CENA: ela encolhe e o nome sobe de tras
 * dela, anda para o lado e mostra a pagina que esta por baixo, e empurrada pelo
 * numero que cresce. O texto mora na pagina, nunca em cima do rosto de ninguem,
 * e o video nao para de tocar em momento nenhum.
 *
 * As regras:
 * - uma ideia por vez: a pagina, a letra alta do Dangai e UMA cor, a da cena;
 * - anda depressa e assenta devagar, sem quicar; depois de assentar, continua
 *   andando quase nada -- parado de todo, morre;
 * - tudo volta para o lugar antes do fim: o corte seguinte encontra a cena inteira.
 */
export const MODELOS_CLEAN = ['nome', 'apontar', 'dado', 'passo', 'fonte', 'palavra'] as const
export type ModeloClean = (typeof MODELOS_CLEAN)[number]
export const ehClean = (m: string): m is ModeloClean => (MODELOS_CLEAN as readonly string[]).includes(m)

/** Os que ocupam o lugar da legenda, ou falam por cima dela: a legenda sai enquanto eles estao na tela. */
const SEM_LEGENDA: ReadonlySet<ModeloClean> = new Set(['palavra', 'passo', 'apontar'] as const)
export const cleanSemLegenda = (m: ModeloClean): boolean => SEM_LEGENDA.has(m)
/** Para que serve cada um, em duas ou tres palavras. */
export const USO_DO_CLEAN: Record<ModeloClean, string> = {
  nome: 'Quem é',
  palavra: 'Palavra e passagem',
  apontar: 'Um detalhe',
  dado: 'Número',
  passo: 'Lista',
  fonte: 'De onde saiu',
}
/** O que tem um lugar na tela para ele arrastar. Os outros moram na pagina. */
export const cleanTemLugar = (m: ModeloClean): boolean => m === 'apontar'
/** Onde nasce o que tem lugar, em % do centro. */
export const lugarDoClean = (m: ModeloClean): number => (m === 'apontar' ? -10 : 0)
/** Os que podem abrir de um lado ou do outro. */
export const cleanTemLado = (m: ModeloClean): boolean => m === 'fonte' || m === 'passo'

const limita = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)
/** Depressa no comeco, e um assentar comprido. */
export const assentar = (u: number): number => 1 - (1 - limita(u)) ** 4
/** Sai devagar, atravessa rapido, chega devagar. */
export const atravessar = (u: number): number => {
  const v = limita(u)
  return v < 0.5 ? 8 * v ** 4 : 1 - 8 * (1 - v) ** 4
}

export const ENTRA_DO_CLEAN = 0.62
export const SAI_DO_CLEAN = 0.42

const saida = (t: number, total: number, sair: boolean): number => {
  if (!sair) return 0
  const dura = Math.min(SAI_DO_CLEAN, total * 0.3)
  return atravessar((t - (total - dura)) / dura)
}

/** Quanto a pagina esta aberta (0 = a cena inteira, 1 = assentado), com `atraso` para o que vem depois dela. */
export const abertura = (t: number, total: number, sair: boolean, atraso = 0): number =>
  assentar((t - atraso) / Math.min(ENTRA_DO_CLEAN, total * 0.4)) * (1 - saida(t, total, sair))

/** O tempo que o numero leva para chegar no valor: e ele que empurra a cena. */
export const CONTA_DO_DADO = 0.95

/** O numero cresce e empurra a cena: comeca com peso e assenta. */
export function empurrao(t: number, total: number, sair: boolean): number {
  const u = limita(t / Math.min(CONTA_DO_DADO, total * 0.5))
  return (atravessar(u) * 0.35 + assentar(u) * 0.65) * (1 - saida(t, total, sair))
}

export interface CenaMexida {
  /** A janela por onde a cena aparece, em fracao do quadro. */
  x: number
  y: number
  w: number
  h: number
  /** A cena dentro dela: escala em volta de (cx, cy), e quanto anda (fracao do quadro). */
  escala: number
  cx: number
  cy: number
  dx: number
  dy: number
}
const INTEIRA: CenaMexida = { x: 0, y: 0, w: 1, h: 1, escala: 1, cx: 0.5, cy: 0.5, dx: 0, dy: 0 }

export interface Margens {
  topo: number
  base: number
  esq: number
  dir: number
}
/** As margens que viram pagina quando a cena assenta, em fracao do quadro. */
export function margensDoClean(modelo: ModeloClean, deitado: boolean, tamanho: number, lado: 'esquerda' | 'direita'): Margens {
  const k = 0.72 + 0.28 * tamanho
  const doLado = (v: number): Margens => ({ topo: 0, base: 0, esq: lado === 'esquerda' ? v : 0, dir: lado === 'direita' ? v : 0 })
  switch (modelo) {
    case 'nome':
      return deitado ? { topo: 0.27 * k, base: 0.045, esq: 0.045, dir: 0.045 } : { topo: 0.245 * k, base: 0.035, esq: 0.055, dir: 0.055 }
    case 'fonte':
      return doLado((deitado ? 0.068 : 0.118) * k)
    case 'passo':
      return doLado((deitado ? 0.2 : 0.34) * k)
    case 'dado':
      return { topo: (deitado ? 0.36 : 0.31) * k, base: 0, esq: 0, dir: 0 }
    default:
      return { topo: 0, base: 0, esq: 0, dir: 0 }
  }
}

/** Onde a cena esta neste instante. `x` e `y` = o lugar do clipe, em % do centro (so o "repare aqui" usa). */
export function cenaDoClean(
  m: { modelo: ModeloClean; tamanho: number; composicao: string; sair: boolean },
  t: number,
  total: number,
  deitado: boolean,
  x = 0,
  y = 0,
): CenaMexida {
  if (m.modelo === 'palavra') return INTEIRA
  if (m.modelo === 'apontar') {
    // A camera chega perto do detalhe e segue chegando, bem devagar.
    const a = abertura(t, total, m.sair)
    return { ...INTEIRA, cx: 0.5 + x / 100, cy: 0.5 + y / 100, escala: 1 + a * (0.2 + 0.05 * limita(t / total)) }
  }
  const a = m.modelo === 'dado' ? empurrao(t, total, m.sair) : abertura(t, total, m.sair)
  const g = margensDoClean(m.modelo, deitado, m.tamanho, m.composicao === 'direita' ? 'direita' : 'esquerda')
  const w = 1 - (g.esq + g.dir) * a
  const h = 1 - (g.topo + g.base) * a
  /*
   * Encolhe so o que precisa para continuar cobrindo a janela. Dos lados, anda
   * meia margem: o rosto do meio continua no meio. Para baixo, segura quase todo
   * o ALTO da imagem: e onde as cabecas estao, e o que sobra para cortar sao os pes.
   */
  const escala = Math.max(w, h) * (1 + 0.035 * a * limita(t / total))
  const meio = ((g.topo - g.base) * a) / 2
  const noAlto = g.topo * a - (1 - escala) / 2
  return {
    x: g.esq * a,
    y: g.topo * a,
    w,
    h,
    escala,
    cx: 0.5,
    cy: 0.5,
    dx: ((g.esq - g.dir) * a) / 2,
    dy: g.topo > 0 ? meio + (noAlto - meio) * 0.8 : 0,
  }
}

/** Para onde vai uma altura da tela (fracao) quando a cena se mexe: a legenda da tela dividida anda com a emenda. */
export const alturaNaCena = (c: CenaMexida, y: number): number => c.cy + (y - c.cy) * c.escala + c.dy

/**
 * A PALAVRA JANELA E UMA PASSAGEM: se ha um corte por perto do fim dela, o clipe
 * acaba um instante depois dele -- a camera entra na letra com a cena velha e
 * sai do outro lado na nova.
 */
export const DEPOIS_DO_CORTE = 0.2
export function fimNaPassagem(at: number, dur: number, cortes: readonly number[], fimDoVideo: number): number {
  const alvo = at + dur - DEPOIS_DO_CORTE
  const perto = cortes.filter((c) => c >= at + 1.15 && c <= at + 2.8 && c < fimDoVideo - 0.1).sort((a, b) => Math.abs(a - alvo) - Math.abs(b - alvo))[0]
  return perto === undefined ? dur : Math.min(perto + DEPOIS_DO_CORTE, fimDoVideo) - at
}

/** "2/5", "2 de 5", "2": qual e o passo, e de quantos. */
export function passoDe(extra: string): { n: number; de: number } {
  const [a, b] = [...extra.matchAll(/\d+/g)].map((x) => Number(x[0]))
  const n = Math.max(1, Math.min(a ?? 1, 99))
  return { n, de: b === undefined ? 0 : Math.max(n, Math.min(b, 99)) }
}

/** O numero no meio da conta: "1.200" a 40% = "480", com os mesmos pontos, virgulas e o que vem em volta. */
export function contando(texto: string, u: number): string {
  const achado = /\d[\d.,]*\d|\d/.exec(texto)
  if (!achado || u >= 1) return texto
  const bruto = achado[0]
  const milhar = /[.,]\d{3}(?!\d)/.exec(bruto)
  const casas = milhar ? 0 : (/[.,](\d{1,2})$/.exec(bruto)?.[1]?.length ?? 0)
  const valor = Number(bruto.replace(/\D/g, '')) / 10 ** casas
  const agora = valor * limita(u)
  const inteiro = Math.floor(agora)
  const frente = milhar ? String(inteiro).replace(/\B(?=(\d{3})+(?!\d))/g, milhar[0][0]!) : String(inteiro)
  const atras = casas ? bruto.at(-casas - 1)! + String(Math.floor((agora - inteiro) * 10 ** casas)).padStart(casas, '0') : ''
  return texto.slice(0, achado.index) + frente + atras + texto.slice(achado.index + bruto.length)
}

/** Um texto em ate `maximo` linhas parelhas, a mais comprida perto de `porLinha` letras. Nunca parte palavra. */
export function emBloco(texto: string, porLinha: number, maximo = 4): string[] {
  const palavras = texto.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
  if (palavras.length === 0) return []
  const maior = Math.max(...palavras.map((p) => p.length))
  const quebra = (max: number): string[] => {
    const linhas: string[] = []
    for (const p of palavras) {
      const l = linhas.at(-1)
      if (l !== undefined && l.length + 1 + p.length <= max) linhas[linhas.length - 1] = `${l} ${p}`
      else linhas.push(p)
    }
    return linhas
  }
  let melhor: string[] = [palavras.join(' ')]
  let custo = Math.abs(melhor[0]!.length - porLinha)
  for (let max = maior; max < palavras.join(' ').length; max++) {
    const l = quebra(max)
    if (l.length > maximo) continue
    const c = Math.abs(Math.max(...l.map((x) => x.length)) - porLinha)
    if (c < custo) {
      custo = c
      melhor = l
    }
  }
  return melhor
}
