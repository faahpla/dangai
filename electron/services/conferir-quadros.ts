import { existsSync, rmSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
import sharp from 'sharp'
import { classifyFile } from '@shared/channels'
import type { QuadroVisto } from '@shared/conferir'
import { acharCabecas, temDetector } from './cabecas'
import { extrairFrames, probeClip, versaoSdr } from './clips'

/**
 * OS QUADROS DO CONFERIR (2.30): um quadro do meio de cada cena, com as cabecas e
 * a barra preta. Guardado na memoria pelo arquivo + instante: mexer numa cena e
 * conferir de novo so olha a que mudou.
 */
const vistos = new Map<string, QuadroVisto>()
const JUNTOS = 4

/** Clipe mais longo que isto muda de quadro no meio: ai o instante exato vale o custo de abrir o video. */
const CURTO_SEC = 5

/**
 * O quadro que o motor de cortes ja tirou, o mais perto do instante (sao tres por
 * cena: em 1/4, 1/2 e 3/4 dela). Evita um ffmpeg por cena.
 */
function doMotor(p: PedidoDeQuadro): string | null {
  if (!p.duracao || p.duracao > CURTO_SEC || basename(dirname(p.path)).toLowerCase() !== 'shots') return null
  const k = Math.min(2, Math.max(0, Math.round((p.instante / p.duracao) * 4) - 1))
  const f = join(dirname(dirname(p.path)), 'keyframes', `${basename(p.path).replace(/\.[^.]+$/, '')}_${k}.jpg`)
  return existsSync(f) ? f : null
}

export interface PedidoDeQuadro {
  path: string
  /** O instante do ARQUIVO, em segundos. */
  instante: number
  duracao?: number
}

/** Quanto de cada borda e preto, num quadro pequeno em cinza. */
export function bordasPretas(cinza: ArrayLike<number>, w: number, h: number): QuadroVisto['barra'] {
  const PRETO = 14
  const linha = (y: number): boolean => {
    for (let x = 0; x < w; x++) if (cinza[y * w + x]! > PRETO) return false
    return true
  }
  const coluna = (x: number): boolean => {
    for (let y = 0; y < h; y++) if (cinza[y * w + x]! > PRETO) return false
    return true
  }
  const conta = (preta: (i: number) => boolean, n: number, doFim: boolean): number => {
    let k = 0
    while (k < n && preta(doFim ? n - 1 - k : k)) k++
    return k
  }
  const par = (a: number, b: number, n: number): [number, number] =>
    // Barra do anime vem dos dois lados, do mesmo tamanho. Ceu preto de um lado so e cena escura.
    a > 0 && b > 0 && a + b < n * 0.6 && Math.abs(a - b) <= Math.max(1, n * 0.025) ? [a / n, b / n] : [0, 0]
  const [cima, baixo] = par(conta(linha, h, false), conta(linha, h, true), h)
  const [esquerda, direita] = par(conta(coluna, w, false), conta(coluna, w, true), w)
  let soma = 0
  for (let i = 0; i < w * h; i++) soma += cinza[i]!
  return soma / (w * h) > 8 ? { cima, baixo, esquerda, direita } : { cima: 0, baixo: 0, esquerda: 0, direita: 0 }
}

export async function quadrosParaConferir(pedidos: readonly PedidoDeQuadro[]): Promise<(QuadroVisto | null)[]> {
  const chave = (p: PedidoDeQuadro): string => `${p.path.toLowerCase()}|${p.instante.toFixed(1)}`
  const faltam = [...new Map(pedidos.filter((p) => !vistos.has(chave(p))).map((p) => [chave(p), p])).values()]
  if (temDetector()) {
    const quadros: { p: (typeof faltam)[number]; arquivo: string; apagar: boolean }[] = []
    let proximo = 0
    await Promise.all(
      Array.from({ length: Math.min(JUNTOS, faltam.length) }, async () => {
        while (proximo < faltam.length) {
          const p = faltam[proximo++]!
          try {
            if (!existsSync(p.path)) continue
            if (classifyFile(p.path) !== 'video') {
              quadros.push({ p, arquivo: p.path, apagar: false })
              continue
            }
            const pronto = doMotor(p)
            if (pronto) {
              quadros.push({ p, arquivo: pronto, apagar: false })
              continue
            }
            const fonte = await versaoSdr(p.path)
            const info = await probeClip(fonte)
            if (!(info.durationSec > 0)) continue
            const [f] = await extrairFrames(fonte, info.durationSec, [Math.min(p.instante / info.durationSec, 0.98)])
            if (f) quadros.push({ p, arquivo: f, apagar: true })
          } catch {
            // Uma cena que nao abre nao para a conferencia: ela fica sem aviso.
          }
        }
      }),
    )
    const cabecas = await acharCabecas(quadros.map((q) => q.arquivo))
    await Promise.all(
      quadros.map(async (q, i) => {
        const cs = cabecas[i]
        try {
          if (!cs) return
          const { data, info } = await sharp(q.arquivo).resize({ width: 320 }).greyscale().raw().toBuffer({ resolveWithObject: true })
          if (vistos.size >= 3000) vistos.delete(vistos.keys().next().value!)
          vistos.set(chave(q.p), { cabecas: cs, barra: bordasPretas(data, info.width, info.height), aspecto: info.width / info.height })
        } catch {
          // Idem.
        } finally {
          if (q.apagar) {
            try {
              rmSync(q.arquivo, { force: true })
            } catch {
              // O proximo pedido sobrescreve.
            }
          }
        }
      }),
    )
  }
  return pedidos.map((p) => vistos.get(chave(p)) ?? null)
}
