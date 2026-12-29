import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import sharp from 'sharp'
import { VIDEO_FPS } from '@shared/contract'
import {
  desenhoSchema,
  NOME_NO_CODIGO,
  nomeLimpo,
  nomeLivre,
  PASTA_DOS_DESENHOS,
  RECEITA,
  type ClipeDoDesenho,
  type Desenho,
  type DesenhoGravado,
  type DesenhoNoDisco,
  type FotosDoDesenho,
  type PedidoDeFotos,
  type PedidoDeGravacao,
  type ProgressoDoDesenho,
  type ReceitaAberta,
} from '@shared/desenho'
import apoioDestaVersao from './desenho/apoio.js?raw'
import { Atelie, GravacaoCancelada, gravar, mudaSozinho, podeNoDesenho, quantasAbas, type PedidoDeDesenho } from './desenho/gravador'
import { ffmpegPath } from './ffmpeg-path'
import { executavelDoNavegador, estaRenderizando } from './render'

/**
 * (2.33) OS DESENHOS no disco (a conta em shared/desenho.ts, o Chrome isolado em
 * desenho/gravador.ts). Aqui: achar as receitas de uma pasta, tirar as fotos e gravar.
 *
 * Nada e apagado nem regravado por cima: o Ctrl+Z volta para o clipe de antes, e ele
 * tem de estar la. Ler uma receita e so abrir um JSON.
 */

const IMAGENS = 'Imagens'
const MAXIMO_DO_CODIGO = 2_000_000

/** As receitas das pastas "Imagens" em que o projeto tem clipe. */
export function lerDesenhos(pastas: readonly string[]): DesenhoNoDisco[] {
  const saida: DesenhoNoDisco[] = []
  for (const pasta of new Set(pastas)) {
    if (basename(pasta).toLowerCase() !== IMAGENS.toLowerCase()) continue
    const raiz = join(pasta, PASTA_DOS_DESENHOS)
    if (!existsSync(raiz)) continue
    for (const d of readdirSync(raiz, { withFileTypes: true })) {
      if (!d.isDirectory()) continue
      const lido = lerUm(join(raiz, d.name))
      if (lido) saida.push(lido)
    }
  }
  return saida
}

function lerUm(receita: string): DesenhoNoDisco | null {
  try {
    const d = desenhoSchema.safeParse(JSON.parse(readFileSync(join(receita, RECEITA), 'utf8')))
    return d.success ? { ...d.data, receita, pasta: dirname(dirname(receita)) } : null
  } catch {
    return null
  }
}

/** A receita com o codigo e os caminhos: so na hora de gravar, nunca ao abrir um projeto. */
export function abrirReceita(receita: string): ReceitaAberta {
  const d = lerUm(receita)
  if (!d) throw new Error('A receita deste desenho sumiu da pasta "Imagens/Desenhos".')
  const imagens = Object.fromEntries(Object.entries(d.imagens).map(([n, arquivo]) => [n, join(receita, arquivo)]))
  for (const c of [join(receita, d.codigo), ...Object.values(imagens)]) if (!existsSync(c)) throw new Error(`Falta "${basename(c)}" na pasta deste desenho: sem isso não dá para regravar.`)
  const apoio = join(receita, d.apoio)
  return { codigo: readFileSync(join(receita, d.codigo), 'utf8'), apoio: existsSync(apoio) ? readFileSync(apoio, 'utf8') : null, imagens, momentos: d.momentos, fundo: d.fundo }
}

/** O codigo pode vir escrito, ou num arquivo .js/.html (mudar um arquivo e mais barato que mandar tudo de novo). */
export function lerCodigo(codigo: string): string {
  const texto = codigo.trim()
  if (/\n/.test(texto) || !/\.(m?js|html?)$/i.test(texto)) return codigo
  if (!existsSync(texto)) throw new Error(`Não achei o código "${texto}".`)
  return readFileSync(texto, 'utf8')
}

function conferir(r: ReceitaAberta): void {
  if (r.codigo.trim() === '') throw new Error('Mande o "codigo" do desenho: uma função quadro(t).')
  if (r.codigo.length > MAXIMO_DO_CODIGO) throw new Error('O código do desenho é grande demais: mande as imagens em "imagens", não dentro do código.')
  for (const n of [...Object.keys(r.imagens), ...Object.keys(r.momentos)]) if (!NOME_NO_CODIGO.test(n)) throw new Error(`"${n}" não serve de nome no código: use letras sem acento, números e "_".`)
  for (const [n, c] of Object.entries(r.imagens)) {
    if (!podeNoDesenho(c)) throw new Error(`"${basename(c)}" (${n}) não entra num desenho: use png, jpg ou webp, ou uma fonte ttf, otf ou woff2.`)
    if (!existsSync(c) || !statSync(c).isFile()) throw new Error(`Não achei a imagem "${n}": ${c}`)
  }
}

// ------------------------------------------------------------- um de cada vez

let emCurso: { parar: AbortController; fim: Promise<unknown> } | null = null

export const estaDesenhando = (): boolean => emCurso !== null
export function cancelarDesenho(): void {
  emCurso?.parar.abort()
}
/** O render espera o desenho que ja esta quase pronto; quem quiser, cancela. */
export const esperarDesenho = async (): Promise<void> => {
  await emCurso?.fim.catch(() => {})
}

async function sozinho<T>(fn: (sinal: AbortSignal) => Promise<T>): Promise<T> {
  if (estaRenderizando()) throw new Error('Um vídeo está sendo renderizado: espere ele acabar para gravar o desenho.')
  if (emCurso) throw new Error('Já estou gravando outro desenho.')
  const parar = new AbortController()
  const fim = fn(parar.signal).catch((e: unknown) => {
    throw parar.signal.aborted ? new GravacaoCancelada() : e
  })
  emCurso = { parar, fim }
  try {
    return await fim
  } finally {
    emCurso = null
  }
}

const pedidoDe = (r: ReceitaAberta, p: Pick<PedidoDeFotos, 'momentos' | 'largura' | 'altura'>): PedidoDeDesenho => ({
  codigo: r.codigo,
  arquivos: r.imagens,
  momentos: p.momentos,
  largura: p.largura,
  altura: p.altura,
  fps: VIDEO_FPS,
  transparente: r.fundo === 'transparente',
})

/** A folha de antes de gravar: como o desenho fica em cada instante. */
export function fotosDoDesenho(p: PedidoDeFotos): Promise<FotosDoDesenho> {
  conferir(p.receita)
  if (p.instantes.length === 0) throw new Error('Diga em que instantes quer ver o desenho.')
  return sozinho(async (sinal) => {
    const pedido = pedidoDe(p.receita, p)
    const a = await Atelie.abrir(await executavelDoNavegador(), p.receita.apoio ?? apoioDestaVersao, pedido, 1, sinal)
    try {
      const largura = Math.round(p.largura * p.escala)
      const altura = Math.round(p.altura * p.escala)
      const fotos: Uint8Array[] = []
      for (const [i, t] of p.instantes.entries()) {
        const q = sharp(await a.quadro(t)).resize(largura, altura, { fit: 'fill' })
        const fundo = p.fundos?.[i]
        const foto = pedido.transparente ? sharp(fundo ? await sharp(fundo).resize(largura, altura, { fit: 'fill' }).toBuffer() : await xadrez(largura, altura)).composite([{ input: await q.png().toBuffer() }]) : q
        fotos.push(new Uint8Array(await foto.jpeg({ quality: 88 }).toBuffer()))
      }
      const outro = p.instantes.find((t) => t !== p.instantes[0]) ?? p.instantes[0]! + 0.5
      const muda = await mudaSozinho(a, p.instantes[0]!, outro)
      return { fotos, queixas: [...a.queixas], mudaSozinho: muda }
    } finally {
      a.fechar()
    }
  })
}

const xadrez = (w: number, h: number): Promise<Buffer> =>
  sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><defs><pattern id="x" width="32" height="32" patternUnits="userSpaceOnUse"><rect width="32" height="32" fill="#70747c"/><path d="M0 0h16v16H0zM16 16h16v16H16z" fill="#8b9099"/></pattern></defs><rect width="100%" height="100%" fill="url(#x)"/></svg>`))
    .png()
    .toBuffer()

/** Grava os clipes em "Imagens" e a receita em "Imagens/Desenhos/<nome>". */
export function gravarDesenho(p: PedidoDeGravacao, aoAndar: (q: ProgressoDoDesenho) => void): Promise<DesenhoGravado> {
  conferir(p.receita)
  const total = p.clipes.reduce((s, c) => s + c.quadros, 0)
  if (total === 0) throw new Error('Nada para gravar.')
  return sozinho(async (sinal) => {
    const pasta = p.naReceita ? dirname(dirname(p.naReceita)) : join(p.pastaDoVideo, IMAGENS)
    mkdirSync(pasta, { recursive: true })
    const nome = nomeLimpo(p.nome)
    const pedido = pedidoDe(p.receita, p)
    const ext = pedido.transparente ? '.webm' : '.mp4'
    const parciais: string[] = []
    const a = await Atelie.abrir(await executavelDoNavegador(), p.receita.apoio ?? apoioDestaVersao, pedido, quantasAbas(total), sinal)
    try {
      let antes = 0
      for (const [i, c] of p.clipes.entries()) {
        const parcial = join(pasta, `.gravando-${process.pid}-${i}${ext}`)
        parciais.push(parcial)
        await gravar(a, ffmpegPath, pedido, c.deQuadro, c.quadros, parcial, (n) => aoAndar({ nome, feitos: antes + n, total }))
        antes += c.quadros
      }
      if (sinal.aborted) throw new GravacaoCancelada()
      // So agora, com tudo gravado, os nomes de verdade e a receita.
      const receita = p.naReceita ?? guardarReceita(pasta, nome, p)
      const atual = lerUm(receita)
      if (!atual) throw new Error('Não consegui guardar a receita do desenho.')
      const ocupados = new Set(readdirSync(pasta).map((n) => n.toLowerCase()))
      const clipes: ClipeDoDesenho[] = p.clipes.map((c, i) => {
        const arquivo = nomeLivre(nomeLimpo(c.nome), ext, (n) => ocupados.has(n.toLowerCase()))
        ocupados.add(arquivo.toLowerCase())
        renameSync(parciais[i]!, join(pasta, arquivo))
        return { arquivo, de: c.deQuadro / VIDEO_FPS, quadros: c.quadros, momentos: p.momentos }
      })
      const { pasta: _p, receita: _r, ...d } = atual
      salvar(receita, { ...d, clipes: [...d.clipes.filter((c) => existsSync(join(pasta, c.arquivo))), ...clipes] })
      return { arquivos: clipes.map((c) => join(pasta, c.arquivo)), desenho: lerUm(receita)!, queixas: [...a.queixas] }
    } finally {
      a.fechar()
      for (const q of parciais) rmSync(q, { force: true })
    }
  })
}

const salvar = (receita: string, d: Desenho): void => {
  const alvo = join(receita, RECEITA)
  writeFileSync(`${alvo}.part`, JSON.stringify(d, null, 2))
  renameSync(`${alvo}.part`, alvo)
}

/** Uma pasta nova para o codigo novo: a receita dos clipes de antes continua valendo para eles. */
function guardarReceita(pasta: string, nome: string, p: PedidoDeGravacao): string {
  const raiz = join(pasta, PASTA_DOS_DESENHOS)
  mkdirSync(raiz, { recursive: true })
  const receita = join(raiz, nomeLivre(nome, '', (n) => existsSync(join(raiz, n))))
  mkdirSync(receita)
  const codigo = /^\s*</.test(p.receita.codigo) ? 'desenho.html' : 'desenho.js'
  writeFileSync(join(receita, codigo), p.receita.codigo)
  writeFileSync(join(receita, 'apoio.js'), p.receita.apoio ?? apoioDestaVersao)
  const imagens = Object.fromEntries(
    Object.entries(p.receita.imagens).map(([n, caminho]) => {
      const arquivo = `${n}${extname(caminho).toLowerCase()}`
      copyFileSync(caminho, join(receita, arquivo))
      return [n, arquivo]
    }),
  )
  salvar(receita, { versao: 1, nome, codigo, apoio: 'apoio.js', imagens, momentos: p.receita.momentos, fundo: p.receita.fundo, largura: p.largura, altura: p.altura, clipes: [] })
  return receita
}
