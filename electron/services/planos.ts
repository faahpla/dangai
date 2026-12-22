import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import sharp from 'sharp'
import { barraPreta, maiorCabeca, tamanhoDaCabeca, type PlanoDaCena } from '@shared/plano-da-cena'
import { acharCabecas, temDetector } from './cabecas'

/**
 * O PLANO DE CADA CENA DA BIBLIOTECA (2.30): close, meio corpo, aberto, e a barra
 * preta do anime. Olhado uma vez (~17 ms por cena) e guardado no perfil: reabrir
 * a Biblioteca nao olha de novo.
 *
 * So as cenas que ele esta VENDO (ou filtrando) sao olhadas. Nunca o acervo
 * inteiro: sao 100 mil cenas, e ninguem pediu.
 */

export interface PedidoDePlano {
  /** O keyframe (ou a miniatura, quando ele sumiu). */
  quadro: string
  /** O comeco e a duracao da cena: recortada de novo, o mesmo nome e outra cena. */
  marca: string
}

/** [tamanho, x, y, quantas, barra] -- numeros curtos: sao milhares num arquivo so. */
type Guardado = [number, number, number, number, number]
const VERSAO = 2

let arquivo: string | null = null
let guardados: Map<string, Guardado> | null = null
let gravar: NodeJS.Timeout | null = null

export function configurePlanos(userData: string): void {
  arquivo = join(userData, 'planos-das-cenas.json')
}

function ler(): Map<string, Guardado> {
  if (guardados) return guardados
  guardados = new Map()
  try {
    const j = JSON.parse(readFileSync(arquivo!, 'utf8')) as { versao: number; cenas: Record<string, Guardado> }
    if (j.versao === VERSAO) guardados = new Map(Object.entries(j.cenas))
  } catch {
    // Primeira vez, ou corrompido: olha de novo.
  }
  return guardados
}

function salvarDepois(): void {
  if (gravar || !arquivo) return
  gravar = setTimeout(() => {
    gravar = null
    try {
      mkdirSync(dirname(arquivo!), { recursive: true })
      writeFileSync(`${arquivo!}.tmp`, JSON.stringify({ versao: VERSAO, cenas: Object.fromEntries(ler()) }))
      renameSync(`${arquivo!}.tmp`, arquivo!)
    } catch (e) {
      console.error('[planos]', e)
    }
  }, 4000)
}

const chave = (p: PedidoDePlano): string => `${p.quadro.toLowerCase()}|${p.marca}`
const mil = (v: number): number => Math.round(v * 1000) / 1000

const abrir = (g: Guardado): PlanoDaCena => ({
  t: g[0],
  ...(g[0] > 0 ? { x: g[1], y: g[2], n: g[3] } : {}),
  ...(g[4] > 0 ? { barra: g[4] } : {}),
})

async function barraDoQuadro(quadro: string): Promise<number> {
  const { data, info } = await sharp(quadro).resize(160, 90, { fit: 'fill' }).greyscale().raw().toBuffer({ resolveWithObject: true })
  return barraPreta(data, info.width, info.height)
}

/** O plano de cada cena, na ordem pedida. null = nao deu para olhar. */
export async function planosDasCenas(pedidos: readonly PedidoDePlano[]): Promise<(PlanoDaCena | null)[]> {
  const g = ler()
  const faltam = pedidos.filter((p) => !g.has(chave(p)))
  if (faltam.length > 0 && temDetector()) {
    const [cabecas, barras] = await Promise.all([
      acharCabecas(faltam.map((p) => p.quadro)),
      Promise.all(faltam.map((p) => barraDoQuadro(p.quadro).catch(() => 0))),
    ])
    faltam.forEach((p, i) => {
      const cs = cabecas[i]
      if (!cs) return
      const m = maiorCabeca(cs)
      g.set(chave(p), m ? [mil(tamanhoDaCabeca(m)), mil(m.x + m.w / 2), mil(m.y + m.h / 2), cs.length, barras[i]!] : [0, 0, 0, 0, barras[i]!])
    })
    salvarDepois()
  }
  return pedidos.map((p) => {
    const x = g.get(chave(p))
    return x ? abrir(x) : null
  })
}
