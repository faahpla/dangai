import { inflateRawSync } from 'node:zlib'

/**
 * Um .npz do numpy (o motor de cortes guarda os rostos de cada cena num): um zip
 * de .npy. So o indice e lido na hora; cada parte abre quando pedida.
 */
export interface Npy {
  /** O tipo como o numpy escreve ("<i4", "<f4", "<f2", "<U123"). */
  tipo: string
  forma: number[]
  dados: Buffer
}

export function lerNpy(b: Buffer): Npy {
  // "\x93NUMPY", a versao, e o tamanho do cabecalho (2 bytes na 1.0, 4 na 2.0).
  const v2 = b[6]! >= 2
  const n = v2 ? b.readUInt32LE(8) : b.readUInt16LE(8)
  const comeco = v2 ? 12 : 10
  const cab = b.toString('latin1', comeco, comeco + n)
  const tipo = /'descr':\s*'([^']+)'/.exec(cab)?.[1] ?? ''
  const forma = (/'shape':\s*\(([^)]*)\)/.exec(cab)?.[1] ?? '').split(',').map((x) => x.trim()).filter(Boolean).map(Number)
  return { tipo, forma, dados: b.subarray(comeco + n) }
}

export function abrirNpz(b: Buffer): { tem(nome: string): boolean; ler(nome: string): Npy | null } {
  const partes = new Map<string, { metodo: number; tam: number; em: number }>()
  let fim = b.length - 22
  while (fim >= 0 && b.readUInt32LE(fim) !== 0x06054b50) fim--
  if (fim < 0) throw new Error('npz sem o indice')
  let o = b.readUInt32LE(fim + 16)
  for (let i = b.readUInt16LE(fim + 10); i > 0; i--) {
    const nl = b.readUInt16LE(o + 28)
    const nome = b.toString('utf8', o + 46, o + 46 + nl).replace(/\.npy$/, '')
    partes.set(nome, { metodo: b.readUInt16LE(o + 10), tam: b.readUInt32LE(o + 20), em: b.readUInt32LE(o + 42) })
    o += 46 + nl + b.readUInt16LE(o + 30) + b.readUInt16LE(o + 32)
  }
  return {
    tem: (nome) => partes.has(nome),
    ler: (nome) => {
      const p = partes.get(nome)
      if (!p) return null
      const de = p.em + 30 + b.readUInt16LE(p.em + 26) + b.readUInt16LE(p.em + 28)
      const cru = b.subarray(de, de + p.tam)
      return lerNpy(p.metodo === 8 ? inflateRawSync(cru) : cru)
    },
  }
}

/** Os numeros de uma parte (float de 2 ou 4 bytes, ou inteiro de 4). */
export function numeros(a: Npy): Float32Array {
  const n = a.forma.reduce((x, y) => x * y, 1)
  const s = new Float32Array(n)
  if (a.tipo.endsWith('f4')) for (let i = 0; i < n; i++) s[i] = a.dados.readFloatLE(i * 4)
  else if (a.tipo.endsWith('i4')) for (let i = 0; i < n; i++) s[i] = a.dados.readInt32LE(i * 4)
  else if (a.tipo.endsWith('f2'))
    for (let i = 0; i < n; i++) {
      const h = a.dados.readUInt16LE(i * 2)
      const e = (h >> 10) & 31
      const f = h & 1023
      s[i] = (h >> 15 ? -1 : 1) * (e ? 2 ** (e - 15) * (1 + f / 1024) : (2 ** -14 * f) / 1024)
    }
  else throw new Error(`npz: tipo ${a.tipo}`)
  return s
}

/** O texto de uma parte "<U…" (4 bytes por letra). */
export function textoDoNpy(a: Npy): string {
  let t = ''
  for (let i = 0; i + 4 <= a.dados.length; i += 4) {
    const c = a.dados.readUInt32LE(i)
    if (c) t += String.fromCodePoint(c)
  }
  return t
}
