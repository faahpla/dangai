import { existsSync, mkdirSync, renameSync, writeFileSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pastasDeFontes } from './fontes-do-pc'

/**
 * (2.25) O KANJI DOS CARTAZES. A letra do Dangai desenha o alfabeto e o
 * katakana; kanji sao milhares, e quem os tem e a letra japonesa que ja vem no
 * Windows. So que ela mora numa COLECAO (.ttc, varias fontes num arquivo), que
 * o navegador nao abre. Aqui a primeira fonte da colecao vira um .ttf proprio,
 * guardado na pasta de dados: nada e baixado.
 *
 * Puro Node (sem electron): o teste roda isto direto.
 */
const CANDIDATAS = ['YuGothB.ttc', 'meiryob.ttc', 'YuGothM.ttc', 'msgothic.ttc']

/** Uma fonte da colecao como arquivo solto: as tabelas dela, com os enderecos refeitos. null = nao e uma colecao. */
export function fonteDaColecao(b: Buffer, indice = 0): Buffer | null {
  if (b.length < 16 || b.toString('latin1', 0, 4) !== 'ttcf') return null
  if (indice >= b.readUInt32BE(8)) return null
  const cabeca = b.readUInt32BE(12 + indice * 4)
  if (cabeca + 12 > b.length) return null
  const quantas = b.readUInt16BE(cabeca + 4)
  const inicio = 12 + quantas * 16
  if (cabeca + inicio > b.length) return null
  const topo = Buffer.alloc(inicio)
  b.copy(topo, 0, cabeca, cabeca + inicio)
  const partes: Buffer[] = [topo]
  let onde = inicio
  for (let i = 0; i < quantas; i++) {
    const r = 12 + i * 16
    const de = topo.readUInt32BE(r + 8)
    const tamanho = topo.readUInt32BE(r + 12)
    if (de + tamanho > b.length) return null
    topo.writeUInt32BE(onde, r + 8)
    // Cada tabela comeca num multiplo de quatro.
    const cheia = Buffer.alloc((tamanho + 3) & ~3)
    b.copy(cheia, 0, de, de + tamanho)
    partes.push(cheia)
    onde += cheia.length
  }
  return Buffer.concat(partes)
}

/** O arquivo da letra japonesa, feito na primeira vez. null = este Windows nao tem nenhuma. */
export async function letraJaponesa(pasta: string): Promise<string | null> {
  const pronta = join(pasta, 'letra-japonesa.ttf')
  if (existsSync(pronta)) return pronta
  for (const nome of CANDIDATAS)
    for (const dir of pastasDeFontes()) {
      const arquivo = join(dir, nome)
      if (!existsSync(arquivo)) continue
      const fonte = fonteDaColecao(await readFile(arquivo))
      if (!fonte) continue
      mkdirSync(pasta, { recursive: true })
      writeFileSync(`${pronta}.meia`, fonte)
      renameSync(`${pronta}.meia`, pronta)
      return pronta
    }
  return null
}
