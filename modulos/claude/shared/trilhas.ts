import { DUCKING_PADRAO } from '../../../shared/contract'

/**
 * [claude] MUSICA E SFX PELO "editar" (28/11).
 *
 * O `sons.adicionar` punha o arquivo INTEIRO e a musica so se mexia no .dangai
 * a mao: entrar na pancada (`inicioSec`), tocar so um pedaco (`usarSec`), o
 * ducking, e a River's End que precisou virar DUAS trilhas com ganhos
 * diferentes (Fool Night: -21 LUFS antes da subida, -17,5 depois). Aqui:
 *
 * - adicionar: com inicioSec/usarSec/fades/ducking (o SFX longo entra cortado);
 * - editar {id, ...}: trocar o arquivo, mover (em, faixa), inicioSec, usarSec,
 *   ganho, fades, ducking;
 * - dividir {id, em, ganhoDbAntes?, ganhoDbDepois?}: a trilha vira duas no
 *   instante `em` do video, emendadas sem fade no corte (a 2a continua o
 *   arquivo de onde a 1a parou).
 *
 * Puro: a duracao do arquivo novo vem medida pelo main.
 */

/**
 * A faixa pedida: numero (0 = A1) ou o nome que o listar_faixas mostra ("A3" = 2).
 * (01/12: o Claude mandou "A3" do listar_faixas e o editar gravou NaN -> projeto invalido.)
 */
export function faixaDoPedido(v: number | string): number {
  if (typeof v === 'number' && Number.isFinite(v)) return Math.max(0, Math.round(v))
  const m = /^\s*(a)?\s*(\d+)\s*$/i.exec(String(v))
  if (!m) throw new Error(`Faixa "${String(v)}" nao existe: use "A1".."A30" ou o numero (0 = A1).`)
  return Math.max(0, m[1] ? Number(m[2]) - 1 : Number(m[2]))
}

export type DuckingPedido = boolean | 'desligar' | { abaixoDb?: number; ataqueSec?: number; soltaSec?: number; pausaMinSec?: number }

export interface AdicionarSom {
  arquivo: string
  em: number
  ganhoDb?: number
  /** 0 = A1, ou "A3" (como o listar_faixas mostra). */
  faixa?: number | string
  inicioSec?: number
  usarSec?: number
  fadeInSec?: number
  fadeOutSec?: number
  ducking?: DuckingPedido
}

export interface EditarSom {
  id: string
  arquivo?: string
  em?: number
  faixa?: number | string
  inicioSec?: number
  /** null = ate o fim do arquivo. */
  usarSec?: number | null
  ganhoDb?: number
  fadeInSec?: number
  fadeOutSec?: number
  ducking?: DuckingPedido
}

export interface DividirSom {
  id: string
  /** Instante NO VIDEO (s) onde a 2a parte comeca. */
  em: number
  ganhoDbAntes?: number
  ganhoDbDepois?: number
}

export interface LoteDeSons {
  adicionar?: AdicionarSom[]
  remover?: string[]
  editar?: EditarSom[]
  dividir?: DividirSom[]
}

type Trilha = Record<string, unknown>

const entre = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v))
const nomeDo = (caminho: string): string => caminho.split(/[\\/]/).pop() ?? caminho
const r2 = (v: number): number => Math.round(v * 100) / 100
const ganho = (v: number): number => r2(entre(v, -40, 12))
const fade = (v: number): number => r2(entre(v, 0, 3600))

/** Quanto a trilha toca de fato (o pedaco, ou ate o fim do arquivo). */
export function duracaoDaTrilha(t: Trilha): number {
  const usar = t['usarSec'] as number | null | undefined
  return Math.max(0, usar ?? (t['durationSec'] as number) - ((t['inicioSec'] as number) ?? 0))
}

function ducking(d: DuckingPedido | undefined, atual: unknown): unknown {
  if (d === undefined) return atual
  if (d === false || d === 'desligar') return undefined
  const base = { ...DUCKING_PADRAO, ...((atual && typeof atual === 'object' ? atual : {}) as object) }
  if (d === true) return base
  const out: Record<string, number> = { ...(base as Record<string, number>) }
  if (d.abaixoDb !== undefined) out['abaixoDb'] = entre(d.abaixoDb, 0, 30)
  if (d.ataqueSec !== undefined) out['ataqueSec'] = entre(d.ataqueSec, 0, 2)
  if (d.soltaSec !== undefined) out['soltaSec'] = entre(d.soltaSec, 0, 4)
  if (d.pausaMinSec !== undefined) out['pausaMinSec'] = entre(d.pausaMinSec, 0, 5)
  return out
}

/** inicioSec/usarSec dentro do arquivo: erro claro em vez de trilha muda. */
function conferirPedaco(t: Trilha, rotulo: string): void {
  const dur = t['durationSec'] as number
  const ini = (t['inicioSec'] as number) ?? 0
  if (ini >= dur - 0.01) throw new Error(`${rotulo}: inicioSec ${ini} passa do fim do arquivo (${r2(dur)} s).`)
  const usar = t['usarSec'] as number | null
  if (usar !== null && usar !== undefined && ini + usar > dur + 0.01) {
    t['usarSec'] = r2(dur - ini)
  }
}

function ocupada(trilhas: readonly Trilha[], faixa: number, de: number, ate: number): boolean {
  return trilhas.some((t) => t['faixa'] === faixa && (t['at'] as number) < ate - 1e-6 && (t['at'] as number) + duracaoDaTrilha(t) > de + 1e-6)
}

export function aplicarSons(trilhas: Trilha[], lote: LoteDeSons, duracao: Record<string, number>, novoId: (tipo: string) => string): string[] {
  const feito: string[] = []
  const mexidas = new Set<Trilha>()
  const achar = (id: string): Trilha => {
    const t = trilhas.find((x) => x['id'] === id)
    if (!t) throw new Error(`Nao achei o som "${id}" (veja listar_faixas).`)
    return t
  }

  for (const id of lote.remover ?? []) {
    const i = trilhas.findIndex((t) => t['id'] === id)
    if (i < 0) throw new Error(`Nao achei o som "${id}".`)
    feito.push(`som removido: ${String(trilhas[i]!['fileName'])}`)
    trilhas.splice(i, 1)
  }

  for (const e of lote.editar ?? []) {
    const t = achar(e.id)
    const o: string[] = []
    if (e.arquivo) {
      const dur = duracao[e.arquivo]
      if (!(dur && dur > 0)) throw new Error(`Nao consegui medir o som: ${e.arquivo}`)
      t['path'] = e.arquivo
      t['fileName'] = nomeDo(e.arquivo)
      t['durationSec'] = dur
      // A onda era do arquivo antigo: vazia, o Dangai refaz.
      t['peaks'] = []
      t['rms'] = []
      if (e.inicioSec === undefined) t['inicioSec'] = 0
      o.push(`arquivo ${nomeDo(e.arquivo)}`)
    }
    if (e.em !== undefined) {
      t['at'] = r2(Math.max(0, e.em))
      o.push(`em ${t['at']} s`)
    }
    if (e.faixa !== undefined) {
      t['faixa'] = faixaDoPedido(e.faixa)
      o.push(`faixa A${(t['faixa'] as number) + 1}`)
    }
    if (e.inicioSec !== undefined) {
      t['inicioSec'] = r2(Math.max(0, e.inicioSec))
      o.push(`inicioSec ${t['inicioSec']}`)
    }
    if (e.usarSec !== undefined) {
      t['usarSec'] = e.usarSec === null ? null : r2(Math.max(0.05, e.usarSec))
      o.push(`usarSec ${t['usarSec'] ?? 'ate o fim'}`)
    }
    if (e.ganhoDb !== undefined) {
      t['gainDb'] = ganho(e.ganhoDb)
      o.push(`ganho ${t['gainDb']} dB`)
    }
    if (e.fadeInSec !== undefined) {
      t['fadeInSec'] = fade(e.fadeInSec)
      o.push(`fade in ${t['fadeInSec']} s`)
    }
    if (e.fadeOutSec !== undefined) {
      t['fadeOutSec'] = fade(e.fadeOutSec)
      o.push(`fade out ${t['fadeOutSec']} s`)
    }
    if (e.ducking !== undefined) {
      const d = ducking(e.ducking, t['ducking'])
      if (d === undefined) delete t['ducking']
      else t['ducking'] = d
      o.push(d ? `ducking ${(d as { abaixoDb: number }).abaixoDb} dB` : 'sem ducking')
    }
    conferirPedaco(t, `som ${e.id}`)
    mexidas.add(t)
    feito.push(`som ${String(t['fileName'])} (${e.id}): ${o.join(', ') || 'nada'}`)
  }

  for (const d of lote.dividir ?? []) {
    const t = achar(d.id)
    const at = t['at'] as number
    const dur = duracaoDaTrilha(t)
    const andou = d.em - at
    if (!(andou > 0.05 && andou < dur - 0.05)) {
      throw new Error(`O corte do som ${d.id} em ${d.em} s cai fora dele (${r2(at)}-${r2(at + dur)} s).`)
    }
    const segunda: Trilha = JSON.parse(JSON.stringify(t))
    segunda['id'] = novoId('som')
    segunda['at'] = r2(d.em)
    segunda['inicioSec'] = r2(((t['inicioSec'] as number) ?? 0) + andou)
    segunda['usarSec'] = t['usarSec'] === null || t['usarSec'] === undefined ? null : r2(dur - andou)
    // Emenda sem buraco: sem fade dos dois lados do corte.
    segunda['fadeInSec'] = 0
    t['fadeOutSec'] = 0
    t['usarSec'] = r2(andou)
    if (d.ganhoDbAntes !== undefined) t['gainDb'] = ganho(d.ganhoDbAntes)
    if (d.ganhoDbDepois !== undefined) segunda['gainDb'] = ganho(d.ganhoDbDepois)
    trilhas.splice(trilhas.indexOf(t) + 1, 0, segunda)
    mexidas.add(t).add(segunda)
    feito.push(
      `som ${String(t['fileName'])} dividido em ${r2(d.em)} s: ${String(t['id'])} (${t['gainDb']} dB) + ${String(segunda['id'])} (${segunda['gainDb']} dB, do ${segunda['inicioSec']} s do arquivo)`,
    )
  }

  for (const a of lote.adicionar ?? []) {
    const dur = duracao[a.arquivo]
    if (!(dur && dur > 0)) throw new Error(`Nao consegui medir o som: ${a.arquivo}`)
    const em = Math.max(0, a.em)
    const nova: Trilha = {
      id: novoId('som'),
      path: a.arquivo,
      fileName: nomeDo(a.arquivo),
      faixa: 1,
      at: em,
      durationSec: dur,
      inicioSec: r2(Math.max(0, a.inicioSec ?? 0)),
      usarSec: a.usarSec !== undefined ? r2(Math.max(0.05, a.usarSec)) : null,
      gainDb: ganho(a.ganhoDb ?? 0),
      fadeInSec: fade(a.fadeInSec ?? 0),
      fadeOutSec: fade(a.fadeOutSec ?? 0),
      peaks: [],
      rms: [],
    }
    conferirPedaco(nova, nomeDo(a.arquivo))
    const d = ducking(a.ducking, undefined)
    if (d) nova['ducking'] = d
    const ate = em + duracaoDaTrilha(nova)
    let faixa = a.faixa === undefined ? 1 : faixaDoPedido(a.faixa)
    if (a.faixa === undefined) while (ocupada(trilhas, faixa, em, ate) && faixa < 30) faixa++
    nova['faixa'] = faixa
    trilhas.push(nova)
    mexidas.add(nova)
    feito.push(`som ${nomeDo(a.arquivo)} em ${em.toFixed(2)}s (faixa A${faixa + 1}${nova['usarSec'] ? `, ${String(nova['usarSec'])} s` : ''})`)
  }

  // Dois sons na MESMA faixa que se cruzam se atropelam (Fool Night): avisa, so dos que este lote mexeu.
  const vistos = new Set<string>()
  for (const t of mexidas) {
    const de = t['at'] as number
    const ate = de + duracaoDaTrilha(t)
    for (const x of trilhas) {
      if (x === t || x['faixa'] !== t['faixa'] || !((x['at'] as number) < ate - 1e-6 && (x['at'] as number) + duracaoDaTrilha(x) > de + 1e-6)) continue
      const par = [String(t['id']), String(x['id'])].sort().join('|')
      if (vistos.has(par)) continue
      vistos.add(par)
      feito.push(`AVISO: ${String(t['fileName'])} e ${String(x['fileName'])} se cruzam na faixa A${(t['faixa'] as number) + 1} (use outra faixa)`)
    }
  }
  return feito
}
