import { spawn } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { CONTINUA_ATE_CENAS, CONTINUA_ATE_SEC, escolherLegenda, lerLegenda, totalDas, type ContinuacaoDaCena, type FalaDaCena, type PedacoDaCena } from '../../shared/cena-fala'
import { LUFS_DA_NARRACAO } from '../../shared/loudness'
import { makeClipThumbnail, probeClip } from './clips'
import { comConversaoHdr } from './cor-hdr'
import { ffmpegPath } from './ffmpeg-path'
import { naturalmente } from './library'

/**
 * (2.31) DEIXAR A CENA FALAR, do lado do disco: as cenas seguintes do mesmo
 * episodio, o que eles dizem ali, e o arquivo da cena montado COM o som (o clipe
 * da Biblioteca entra no projeto mudo, e o render tambem).
 *
 * So le os arquivos dele. O que e criado fica ao lado da narracao, como a pausa:
 * "<narracao> (cena N).mp4".
 */

interface CenaDoEpisodio {
  path: string
  /** Onde ela esta no episodio, em segundos. */
  start: number
  end: number
}

const ler = (caminho: string): unknown => {
  try {
    return JSON.parse(readFileSync(caminho, 'utf8'))
  } catch {
    return null
  }
}

/** As cenas do episodio no disco, com o tempo delas. Cena juntada no AnCut ("0164-0167") vale do comeco da primeira ao fim da ultima. */
function cenasDoEpisodio(ep: string): CenaDoEpisodio[] {
  const cru = ler(join(ep, 'metadata', 'shots.json'))
  const lista = (Array.isArray(cru) ? cru : ((cru as { shots?: unknown } | null)?.shots ?? [])) as { shot_id?: unknown; start?: unknown; end?: unknown }[]
  if (!Array.isArray(lista)) return []
  const tempo = new Map<number, { start: number; end: number }>()
  for (const s of lista) if (typeof s.start === 'number' && typeof s.end === 'number') tempo.set(Number(s.shot_id), { start: s.start, end: s.end })
  const saida: CenaDoEpisodio[] = []
  for (const nome of readdirSync(join(ep, 'shots')).filter((n) => /\.mp4$/i.test(n)).sort(naturalmente)) {
    const m = /^(\d+)(?:-(\d+))?\.mp4$/i.exec(nome)
    const a = m ? tempo.get(Number(m[1])) : undefined
    const b = m?.[2] ? tempo.get(Number(m[2])) : a
    if (a && b) saida.push({ path: join(ep, 'shots', nome), start: a.start, end: b.end })
  }
  return saida
}

/** O arquivo do episodio de onde as cenas sairam, se ainda esta no PC. */
function episodioInteiro(ep: string): string | null {
  const fonte = (ler(join(ep, 'metadata', 'shot_bounds.json')) as { source?: unknown } | null)?.source
  return typeof fonte === 'string' && existsSync(fonte) ? fonte : null
}

const mesmo = (a: string, b: string): boolean => a.replace(/\//g, '\\').toLowerCase() === b.replace(/\//g, '\\').toLowerCase()

/** A fila que comeca nesta cena: para no primeiro buraco (cena que ele apagou), senao a imagem pularia. */
function seguintes(path: string): { ep: string; fila: CenaDoEpisodio[] } | null {
  const pasta = dirname(path)
  if (basename(pasta).toLowerCase() !== 'shots') return null
  const ep = dirname(pasta)
  const todas = cenasDoEpisodio(ep)
  const i = todas.findIndex((c) => mesmo(c.path, path))
  if (i < 0) return null
  const fila = [todas[i]!]
  for (const c of todas.slice(i + 1)) {
    const ultima = fila.at(-1)!
    if (fila.length >= CONTINUA_ATE_CENAS || ultima.end - fila[0]!.start >= CONTINUA_ATE_SEC || Math.abs(c.start - ultima.end) > 0.08) break
    fila.push(c)
  }
  return { ep, fila }
}

export async function continuacaoDaCena(path: string, publicar: (arquivo: string) => string): Promise<ContinuacaoDaCena> {
  if (!existsSync(path)) throw new Error('Essa cena não está mais no disco.')
  const s = seguintes(path)
  const arquivos = s ? s.fila.map((c) => c.path) : [path]
  const cenas = await emOrdem(arquivos, 4, async (p) => {
    const { durationSec } = await probeClip(p)
    const thumb = await makeClipThumbnail(p, durationSec).catch(() => '')
    return { path: p, url: publicar(p), nome: basename(p, extname(p)), durationSec, thumb }
  })
  const fonte = s ? episodioInteiro(s.ep) : path
  const comeca = s ? s.fila[0]!.start : 0
  const { falas, idioma } = fonte ? await falasDoEpisodio(fonte, comeca, totalDas(cenas)).catch(() => ({ falas: [], idioma: null })) : { falas: [], idioma: null }
  return { cenas, falas, idioma }
}

async function emOrdem<A, B>(lista: readonly A[], juntos: number, fazer: (a: A) => Promise<B>): Promise<B[]> {
  const saida = new Array<B>(lista.length)
  let i = 0
  await Promise.all(
    Array.from({ length: Math.min(juntos, lista.length) }, async () => {
      while (i < lista.length) {
        const n = i++
        saida[n] = await fazer(lista[n]!)
      }
    }),
  )
  return saida
}

// ------------------------------------------------------------------ a fala

interface Faixas {
  sons: number
  legendas: { idioma: string; titulo: string; codec: string }[]
}

async function faixasDe(arquivo: string): Promise<Faixas> {
  const saida = await rodar(['-hide_banner', '-i', arquivo], true)
  const legendas: Faixas['legendas'] = []
  let sons = 0
  const linhas = saida.erro.split('\n')
  linhas.forEach((linha, i) => {
    const m = /Stream #\d+:\d+(?:\[[^\]]*\])?(?:\((\w+)\))?: (Audio|Subtitle): (\w+)/.exec(linha)
    if (!m) return
    if (m[2] === 'Audio') sons++
    else {
      // O titulo da faixa vem logo abaixo dela, no Metadata.
      let titulo = ''
      for (const l of linhas.slice(i + 1, i + 6)) {
        if (/Stream #/.test(l)) break
        const t = /^\s*title\s*:\s*(.+)$/.exec(l)
        if (t) titulo = t[1]!.trim()
      }
      legendas.push({ idioma: m[1] ?? '', titulo, codec: m[3]! })
    }
  })
  return { sons, legendas }
}

/** So o pedaco pedido do arquivo, comecando alguns segundos antes (a fala que ja estava na tela). */
const FOLGA_SEC = 8

async function falasDoEpisodio(fonte: string, comeca: number, dura: number): Promise<{ falas: FalaDaCena[]; idioma: ContinuacaoDaCena['idioma'] }> {
  const no = (f: FalaDaCena[], origem: number): FalaDaCena[] =>
    f.map((x) => ({ ...x, inicio: x.inicio - origem, fim: x.fim - origem })).filter((x) => x.fim > 0.05 && x.inicio < dura)
  const { legendas } = await faixasDe(fonte)
  const qual = escolherLegenda(legendas)
  if (qual?.idioma !== 'pt') {
    // Uma legenda solta ao lado do episodio, com o mesmo "S02E12" no nome.
    const cod = /S\d{1,2}E\d{1,3}/i.exec(basename(fonte))?.[0]?.toLowerCase()
    const solta = cod
      ? readdirSync(dirname(fonte)).find((n) => /\.(ass|srt)$/i.test(n) && n.toLowerCase().includes(cod) && /por|pt-?br|\bpt\b/i.test(n))
      : undefined
    if (solta) return { falas: no(lerLegenda(readFileSync(join(dirname(fonte), solta), 'utf8')), comeca), idioma: 'pt' }
  }
  if (!qual) return { falas: [], idioma: null }
  const de = Math.max(0, comeca - FOLGA_SEC)
  const r = await rodar(['-v', 'error', '-ss', de.toFixed(3), '-i', fonte, '-t', (comeca - de + dura + 0.5).toFixed(3), '-map', `0:s:${qual.n}`, '-c:s', 'ass', '-f', 'ass', 'pipe:1'])
  const falas = no(lerLegenda(r.saida), comeca - de)
  return { falas, idioma: falas.length > 0 ? qual.idioma : null }
}

// ---------------------------------------------------------------- montar

/** Quanto uma cena entra na outra no som, para a emenda nao estalar. */
/** A cena fala um pouco abaixo da voz dele, e nunca sobe mais que isto (viraria chiado). */
const ABAIXO_DA_VOZ_DB = 2
const SOBE_ATE_DB = 14
const CRUZA_SEC = 0.012

/**
 * A CENA COM O SOM, num arquivo so. A imagem vem das cenas da Biblioteca. O som
 * vem do episodio inteiro quando ele ainda esta no PC (continuo de verdade); sem
 * ele, das proprias cenas, cruzadas: cada uma perde uns 20 ms de som na ponta ao
 * ser cortada, e emendar seco faria um estalo em cada troca.
 */
export async function montarCenaQueFala(narracao: string, pedacos: readonly PedacoDaCena[]): Promise<{ path: string; durationSec: number }> {
  if (pedacos.length === 0) throw new Error('Escolha um pedaço da cena.')
  for (const p of pedacos) if (!existsSync(p.path)) throw new Error(`Essa cena não está mais no disco: ${basename(p.path)}`)
  const infos = await Promise.all(pedacos.map((p) => probeClip(p.path)))
  const e = Math.min(1, 1920 / infos[0]!.width)
  const W = Math.round((infos[0]!.width * e) / 2) * 2
  const H = Math.round((infos[0]!.height * e) / 2) * 2
  const total = pedacos.reduce((a, p) => a + (p.ate - p.de), 0)

  const entradas: string[] = []
  for (const p of pedacos) entradas.push('-ss', p.de.toFixed(4), '-t', (p.ate - p.de).toFixed(4), '-i', p.path)
  const imagem = pedacos.map((_, i) => {
    const cabe = `scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2,setsar=1`
    return `[${i}:v:0]setpts=PTS-STARTPTS,fps=24000/1001,${comConversaoHdr(infos[i]!.hdr, `${cabe},format=yuv420p`)}[v${i}]`
  })
  imagem.push(`${pedacos.map((_, i) => `[v${i}]`).join('')}concat=n=${pedacos.length}:v=1:a=0[v]`)

  const filtros: string[] = []
  const sons = await Promise.all(pedacos.map(async (p) => (await faixasDe(p.path)).sons > 0))
  const doEpisodio = await somDoEpisodio(pedacos)
  const pontas = `afade=t=in:d=0.03,afade=t=out:st=${Math.max(0, total - 0.12).toFixed(4)}:d=0.12`
  if (doEpisodio) {
    entradas.push('-ss', doEpisodio.de.toFixed(4), '-t', (total + 0.05).toFixed(4), '-i', doEpisodio.fonte)
    filtros.push(`[${pedacos.length}:a:0]asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,apad,atrim=0:${total.toFixed(4)},${pontas}[cru]`)
  } else {
    const quanto = await Promise.all(pedacos.map((p, i) => (sons[i] ? duracaoDoSom(p) : 0)))
    pedacos.forEach((p, i) => {
      const quer = p.ate - p.de + (i < pedacos.length - 1 ? CRUZA_SEC : 0)
      filtros.push(
        sons[i]
          ? `[${i}:a:0]asetpts=PTS-STARTPTS,aresample=48000,aformat=channel_layouts=stereo,${esticar(quanto[i]!, quer)}apad,atrim=0:${quer.toFixed(4)}[s${i}]`
          : `anullsrc=r=48000:cl=stereo,atrim=0:${quer.toFixed(4)}[s${i}]`,
      )
    })
    let junto = '[s0]'
    for (let i = 1; i < pedacos.length; i++) {
      filtros.push(`${junto}[s${i}]acrossfade=d=${CRUZA_SEC}:c1=qsin:c2=qsin[j${i}]`)
      junto = `[j${i}]`
    }
    filtros.push(`${junto}${pontas}[cru]`)
  }

  // O anime e gravado bem mais baixo que a voz dele: sem isto, a cena que devia falar sussurra (e a que explode, assusta).
  // A conta e contra a voz do video PRONTO: o render a deixa sempre em LUFS_DA_NARRACAO, e os outros sons entram como estao.
  const cena = await volumeDe(entradas, filtros.join(';'))
  const muda = cena !== null ? Math.min(SOBE_ATE_DB, LUFS_DA_NARRACAO - ABAIXO_DA_VOZ_DB - cena) : 0
  filtros.push(Math.abs(muda) > 0.5 ? `[cru]volume=${muda.toFixed(2)}dB,alimiter=limit=0.84:attack=3:release=80:level=false:latency=1[a]` : '[cru]anull[a]')

  const saida = livre(narracao)
  await rodar([
    '-v', 'error', '-y', ...entradas, '-filter_complex', [...imagem, ...filtros].join(';'), '-map', '[v]', '-map', '[a]',
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '14', '-g', '24', '-pix_fmt', 'yuv420p',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    '-c:a', 'aac', '-b:a', '256k', '-map_metadata', '-1', '-map_chapters', '-1', '-movflags', '+faststart', saida,
  ])
  if (!existsSync(saida)) throw new Error('A cena com som não foi gravada.')
  return { path: saida, durationSec: (await probeClip(saida)).durationSec }
}

/** O volume (LUFS) do som que sai deste filtro em [cru]. null = quase silencio, ou nao deu para medir: ai ninguem mexe. */
async function volumeDe(entradas: readonly string[], filtro: string): Promise<number | null> {
  const { erro } = await rodar(['-nostdin', '-hide_banner', '-nostats', ...entradas, '-filter_complex', `${filtro};[cru]ebur128=framelog=quiet[m]`, '-map', '[m]', '-f', 'null', '-'], true)
  const v = Number(/^\s*I:\s*(-?[\d.]+) LUFS/m.exec(erro)?.[1])
  return Number.isFinite(v) && v > -55 ? v : null
}

/** Quanto som a cena tem DE VERDADE no pedaco: o cabecalho do arquivo arredonda, e a diferenca vira um buraco na emenda. */
async function duracaoDoSom(p: PedacoDaCena): Promise<number> {
  const r = await rodar(['-v', 'error', '-ss', p.de.toFixed(4), '-t', (p.ate - p.de).toFixed(4), '-i', p.path, '-vn', '-ac', '1', '-ar', '8000', '-f', 's8', 'pipe:1'], true)
  return r.bytes / 8000
}

/** Uns milesimos mais devagar, para o som chegar ate a emenda. Diferenca grande nao e arredondamento: fica como esta. */
function esticar(tem: number, quer: number): string {
  const v = tem / quer
  return tem > 0.2 && v < 1 && quer - tem < 0.08 ? `atempo=${Math.max(0.5, v - 0.0005).toFixed(5)},` : ''
}

/** O som direto do episodio, quando as cenas sao seguidas e ele tem uma lingua so (com duas, nao da para saber qual o AnCut usou). */
async function somDoEpisodio(pedacos: readonly PedacoDaCena[]): Promise<{ fonte: string; de: number } | null> {
  const s = seguintes(pedacos[0]!.path)
  const fonte = s ? episodioInteiro(s.ep) : null
  if (!s || !fonte || pedacos.some((p, i) => !s.fila[i] || !mesmo(s.fila[i]!.path, p.path))) return null
  const { sons } = await faixasDe(fonte).catch(() => ({ sons: 0 }))
  return sons === 1 ? { fonte, de: s.fila[0]!.start + pedacos[0]!.de } : null
}

/** "<narracao> (cena N).mp4" ao lado da narracao, sem empilhar o "(pausa 1)" dela. */
function livre(narracao: string): string {
  const pasta = dirname(narracao)
  const base = basename(narracao, extname(narracao)).replace(/ \((?:pausa|cena) \d+\)$/, '')
  for (let n = 1; ; n++) {
    const alvo = join(pasta, `${base} (cena ${n}).mp4`)
    if (!existsSync(alvo)) return alvo
  }
}

function rodar(args: string[], aceitaFalha = false): Promise<{ saida: string; erro: string; bytes: number }> {
  return new Promise((ok, falhou) => {
    const filho = spawn(ffmpegPath, args, { windowsHide: true })
    const saida: Buffer[] = []
    let erro = ''
    filho.stdout.on('data', (d: Buffer) => saida.push(d))
    filho.stderr.on('data', (d: Buffer) => (erro = (erro + d.toString()).slice(-60_000)))
    filho.on('error', falhou)
    filho.on('close', (c) => (c === 0 || aceitaFalha ? ok({ saida: Buffer.concat(saida).toString('utf8'), erro, bytes: saida.reduce((a, b) => a + b.length, 0) }) : falhou(new Error(erro.trim().split('\n').at(-1) ?? `ffmpeg saiu com ${c}`))))
  })
}
