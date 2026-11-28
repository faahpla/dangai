import { amostrarCamera } from '../../../shared/camera'
import type { CameraFrame } from '../../../shared/contract'
import { bezierNoTempo, curvaNoTempo } from '../../../shared/transform'
import type { ArquivoDoProjeto } from './ferramentas'

/**
 * [claude] DIVIDIR UMA CENA em duas (28/11, Black Clover S02E09).
 *
 * O Levi mandou dividir as cenas paradas e longas ("cena >= 1,4 s com pouco
 * movimento vira duas, cortando numa palavra"), e o MCP nao dividia: eu fazia
 * a mao no .dangai -- e uma imagem nova sem `rel: null` corrompeu o arquivo.
 *
 * A conta e a do C da timeline (splitSceneAtPlayhead, src/store/projeto/cortes.ts):
 * - a metade nova ganha a PROPRIA imagem (copia logo depois da original, as
 *   duas metades da tela dividida), e os indices de todas as cenas andam;
 * - o clipe CONTINUA de onde parou (sourceStart + o que andou), corte seco;
 * - opcional: a 2a parte ja com outro clipe (o caso comum: o plano parado
 *   acaba na palavra e entra outro).
 * Mais o que a timeline nao faz: a camera livre e partida no ponto do corte
 * (cada metade anda o seu pedaco do caminho), e a aba Cenas da Biblioteca
 * (`biblioteca.blocos`/`porBloco`) divide junto quando ela tem um trecho por
 * cena (os projetos do Gerar recap), deslocando as chaves dos trechos depois.
 *
 * Puro: quem grava (e valida pelo projectFileSchema) e o main.
 */

export interface PedidoDeDivisao {
  cena: number
  /** Instante NO VIDEO (s), dentro da cena; ou a palavra onde a 2a parte comeca. */
  em: number | string
  /** Qual ocorrencia da palavra dentro da cena (1 = a primeira). */
  ocorrencia?: number
  /** A 2a parte com outro clipe (mp4), entrada (s) e enquadramento. Sem: o mesmo clipe, continuando. */
  clipe?: string
  entrada?: number
  focoX?: number
}

const UM_FRAME = 1 / 30
const nomeDo = (caminho: string): string => caminho.split(/[\\/]/).pop() ?? caminho
const entre = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
const normal = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '')

interface Palavra {
  text: string
  start: number
  end: number
}

/** As palavras com tempo do projeto: o transcript (o roteiro casado), senao as legendas. */
export function palavrasDoProjeto(p: ArquivoDoProjeto): Palavra[] {
  const t = p['transcript'] as { words?: Palavra[] } | null | undefined
  if (t?.words?.length) return t.words.filter((w) => Number.isFinite(w.start) && Number.isFinite(w.end))
  const leg = (p['captions'] as { words: { text: string; from: number; durationInFrames: number }[] }[] | undefined) ?? []
  return leg.flatMap((b) => b.words.map((w) => ({ text: w.text, start: w.from / 30, end: (w.from + w.durationInFrames) / 30 })))
}

/** O instante do corte: o numero, ou o comeco da palavra pedida dentro da cena. */
export function instanteDoCorte(p: ArquivoDoProjeto, s: { start: number; end: number }, em: number | string, ocorrencia = 1): number {
  if (typeof em === 'number') return em
  const alvo = normal(em)
  if (!alvo) throw new Error('Diga a palavra (ou o instante em segundos) onde dividir.')
  const dentro = palavrasDoProjeto(p).filter((w) => w.start > s.start + UM_FRAME && w.start < s.end - UM_FRAME)
  const achadas = dentro.filter((w) => normal(w.text) === alvo)
  const w = achadas[Math.max(1, Math.round(ocorrencia)) - 1]
  if (!w) {
    const lista = dentro.map((x) => x.text).join(' ')
    throw new Error(`Nao achei "${em}" dentro da cena (${s.start.toFixed(2)}-${s.end.toFixed(2)} s)${achadas.length ? `: so ${achadas.length} vez(es)` : ''}. Palavras dela depois da 1a: ${lista || '(nenhuma)'}.`)
  }
  return w.start
}

type Caminho = { from: CameraFrame; to: CameraFrame; keys?: (CameraFrame & { t: number })[]; [k: string]: unknown }

/** O caminho da camera livre partido no progresso q (0-1): a 1a metade e a 2a. */
function partirCamera(cam: Caminho, q: number): [Caminho, Caminho] {
  const meio = amostrarCamera({ from: cam.from, to: cam.to, keys: cam.keys ?? [] }, q)
  const r = (f: CameraFrame): CameraFrame => ({ scale: Math.round(f.scale * 1000) / 1000, x: Math.round(f.x * 100) / 100, y: Math.round((f.y ?? 0) * 100) / 100 })
  const keys = cam.keys ?? []
  const rt = (t: number): number => Math.round(t * 1000) / 1000
  return [
    { ...cam, from: cam.from, to: r(meio), keys: keys.filter((k) => k.t < q - 1e-3).map((k) => ({ ...k, t: rt(k.t / q) })) },
    { ...cam, from: r(meio), to: cam.to, keys: keys.filter((k) => k.t > q + 1e-3).map((k) => ({ ...k, t: rt((k.t - q) / (1 - q)) })) },
  ]
}

/** O ritmo da cena (o grafico) no progresso fr: a bezier desenhada ou o preset, como o render. */
export function ritmoDaCena(cena: Record<string, unknown>, fr: number): number {
  const pontos = cena['curvePoints'] as [number, number, number, number] | null | undefined
  if (Array.isArray(pontos) && pontos.length === 4) return bezierNoTempo(pontos, fr)
  const c = cena['curve']
  return curvaNoTempo(c === 'linear' || c === 'ease-in' || c === 'ease-out' ? c : 'ease-in-out', fr)
}

/** Desloca as chaves numericas >= desde por delta (as chaves do porBloco e companhia). */
function deslocar<T>(r: Record<string, T> | undefined, desde: number, delta: number): Record<string, T> {
  const saida: Record<string, T> = {}
  for (const [k, v] of Object.entries(r ?? {})) {
    const i = Number(k)
    saida[String(Number.isInteger(i) && i >= desde ? i + delta : k)] = v
  }
  return saida
}

export function dividirCena(
  original: ArquivoDoProjeto,
  pedido: PedidoDeDivisao,
): { arquivo: ArquivoDoProjeto; feito: string; avisos: string[] } {
  const p = JSON.parse(JSON.stringify(original)) as ArquivoDoProjeto
  const cenas = p.plan.scenes
  const k = Math.round(pedido.cena) - 1
  const s = cenas[k]
  if (!s) throw new Error(`A cena ${pedido.cena} nao existe (o projeto tem ${cenas.length}).`)
  const ini = s['start'] as number
  const fim = s['end'] as number
  const t = instanteDoCorte(p, { start: ini, end: fim }, pedido.em, pedido.ocorrencia)
  if (!(t - ini >= UM_FRAME && fim - t >= UM_FRAME)) {
    throw new Error(`O corte em ${t.toFixed(3)} s cai fora da cena ${pedido.cena} (${ini.toFixed(2)}-${fim.toFixed(2)} s).`)
  }
  const avisos: string[] = []
  const andou = t - ini
  const ia = s['imageIndex'] as number
  const ib = typeof s['imageIndexB'] === 'number' ? (s['imageIndexB'] as number) : null
  const img = p.images[ia]
  if (!img) throw new Error(`A cena ${pedido.cena} aponta para uma imagem que nao existe (${ia}).`)

  // As copias logo DEPOIS da original (a fita da Biblioteca mostra na ordem dos blocos).
  const copiaA: Record<string, unknown> = pedido.clipe
    ? { ...img, path: pedido.clipe, fileName: nomeDo(pedido.clipe), rel: null, focusX: entre(pedido.focoX ?? 0.5, 0, 1), focusY: 0.5, focusAuto: false, invertido: false }
    : { ...img, ...(pedido.focoX !== undefined ? { focusX: entre(pedido.focoX, 0, 1), focusAuto: false } : {}) }
  // `rel` e obrigatorio no esquema: sem ele o .dangai nao abre (o bug de 28/11).
  if (copiaA['rel'] === undefined) copiaA['rel'] = null
  const copias = [copiaA]
  const comGrid = ib !== null && !pedido.clipe
  if (comGrid) {
    const b = p.images[ib]
    if (b) copias.push({ ...b, rel: b['rel'] === undefined ? null : b['rel'] })
  }
  const at = Math.max(ia, ib ?? -1) + 1
  const anda = (i: unknown): unknown => (typeof i === 'number' && i >= at ? i + copias.length : i)
  for (const c of cenas) {
    c['imageIndex'] = anda(c['imageIndex'])
    if (typeof c['imageIndexB'] === 'number') c['imageIndexB'] = anda(c['imageIndexB'])
  }
  p.images.splice(at, 0, ...copias)

  const segunda: Record<string, unknown> = { ...JSON.parse(JSON.stringify(s)), start: t, imageIndex: at, transitionIn: 'cut' }
  delete segunda['transicao']
  s['end'] = t
  // A saida do video so vale no ultimo bloco: ela vai para a 2a parte.
  if ('transitionOut' in s) {
    delete s['transitionOut']
    delete s['transicaoSaida']
  }
  if (pedido.clipe) {
    segunda['sourceStart'] = Math.max(0, pedido.entrada ?? 0)
    segunda['imageIndexB'] = null
    segunda['sourceStartB'] = 0
    segunda['camera'] = null
    delete segunda['cameraB']
    if (ib !== null) avisos.push('A 2a parte saiu sem grid (clipe novo em tela cheia).')
  } else {
    segunda['sourceStart'] = pedido.entrada ?? ((s['sourceStart'] as number) ?? 0) + andou
    if (comGrid) {
      segunda['imageIndexB'] = at + 1
      segunda['sourceStartB'] = ((s['sourceStartB'] as number) ?? 0) + andou
    }
  }

  // Camera livre: cada metade anda o seu pedaco do caminho (senao a 2a repete o caminho inteiro).
  const fr = andou / (fim - ini)
  for (const campo of ['camera', 'cameraB'] as const) {
    const cam = s[campo] as Caminho | null | undefined
    if (!cam?.from || !cam.to) continue
    const q = entre(ritmoDaCena(s, fr), 0.001, 0.999)
    const [a, b] = partirCamera(cam, q)
    s[campo] = a
    if (segunda[campo] !== null && segunda[campo] !== undefined) segunda[campo] = b
  }
  cenas.splice(k + 1, 0, segunda)

  // A aba Cenas da Biblioteca: um trecho por cena (Gerar recap) -> o trecho divide junto.
  const bib = p['biblioteca'] as
    | { blocos?: { text: string; start: number; end: number; sentence: number; partes?: { text: string; start: number; end: number; sentence: number }[] }[] | null; porBloco?: Record<string, string[]>; pesos?: Record<string, number[]>; unioes?: Record<string, number[]>; cortes?: Record<string, number[]>; ativo?: number | null }
    | undefined
  const blocos = bib?.blocos
  if (bib && blocos?.length) {
    // Um trecho por cena = a mesma contagem (o Gerar recap monta assim). Os tempos podem
    // ter andado: arrastar um corte na timeline nao mexe nos trechos (Black Clover, cenas 18-19).
    const umPorCena = blocos.length === original.plan.scenes.length
    if (!umPorCena) {
      avisos.push('A aba Cenas da Biblioteca nao tem um trecho por cena: os trechos dela ficaram como estavam (so a timeline dividiu).')
    } else {
      const b = blocos[k]!
      const palavras = palavrasDoProjeto(p)
      const texto = (a: number, z: number): string =>
        palavras
          .filter((w) => w.start >= a - 1e-6 && w.start < z - 1e-6)
          .map((w) => w.text)
          .join(' ')
      const partes = b.partes
      const atravessa = partes?.some((x) => x.start < t - 1e-6 && x.end > t + 1e-6)
      const pa = partes && !atravessa ? partes.filter((x) => x.end <= t + 1e-6) : undefined
      const pb = partes && !atravessa ? partes.filter((x) => x.start >= t - 1e-6) : undefined
      const fimDoTrecho = Math.max(b.end, t + UM_FRAME)
      const um = { text: texto(Math.min(b.start, ini), t) || b.text, start: Math.min(b.start, t - UM_FRAME), end: t, sentence: b.sentence, ...(pa && pa.length > 1 ? { partes: pa } : {}) }
      const dois = { text: texto(t, Math.max(fimDoTrecho, fim)), start: t, end: fimDoTrecho, sentence: b.sentence, ...(pb && pb.length > 1 ? { partes: pb } : {}) }
      blocos.splice(k, 1, um, dois)
      const pb2 = deslocar(bib.porBloco, k + 1, 1)
      const cima = String(copiaA['path'])
      const baixo = comGrid ? String(copias[1]?.['path'] ?? '') : ''
      pb2[String(k + 1)] = baixo ? [cima, baixo] : [cima]
      bib.porBloco = pb2
      bib.pesos = deslocar(bib.pesos, k + 1, 1)
      const un = deslocar(bib.unioes, k + 1, 1)
      if (baixo) un[String(k + 1)] = [0]
      bib.unioes = un
      // As fronteiras puxadas morrem no trecho dividido (sao por palavra, e o trecho mudou).
      const co = deslocar(bib.cortes, k + 1, 1)
      delete co[String(k)]
      bib.cortes = co
      if (typeof bib.ativo === 'number' && bib.ativo > k) bib.ativo += 1
    }
  }

  const nome = nomeDo(String(copiaA['path']))
  return {
    arquivo: p,
    feito: `cena ${pedido.cena} dividida em ${t.toFixed(2)} s: ${pedido.cena} (${ini.toFixed(2)}-${t.toFixed(2)}) e ${pedido.cena + 1} (${t.toFixed(2)}-${fim.toFixed(2)}, ${pedido.clipe ? `clipe ${nome}` : `${nome} continuando`} da entrada ${(segunda['sourceStart'] as number).toFixed(2)} s). As cenas depois andaram uma.`,
    avisos,
  }
}
