import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { detectFace } from '../../../electron/services/faces'
import { ffmpegPath } from '../../../electron/services/ffmpeg-path'
import { LUFS_DA_NARRACAO } from '../../../shared/loudness'
import { chaveDoCaminho, compararQuadros, conferirProjeto, type MedidasDaConferencia } from '../shared/conferir'
import type { ArquivoDoProjeto } from '../shared/ferramentas'
import { janelaDaCena, sondar } from './imagens'
import { CacheDeMedidas, type CacheDeMovimento } from './movimento'

/**
 * [claude] AS MEDIDAS DO "conferir" (28/11): o main mede, o shared/conferir.ts
 * julga. Tudo so le os clipes; o que fica guardado (movimento, volume) vai para
 * o userData do modulo.
 */

function rodar(args: string[], teto = 120_000): Promise<{ saida: Buffer; erro: string }> {
  return new Promise((resolve) => {
    const p = spawn(ffmpegPath, args, { windowsHide: true })
    const saida: Buffer[] = []
    let erro = ''
    const t = setTimeout(() => p.kill(), teto)
    p.stdout.on('data', (b: Buffer) => saida.push(b))
    p.stderr.on('data', (b: Buffer) => (erro += b.toString()))
    p.on('error', (e) => {
      clearTimeout(t)
      resolve({ saida: Buffer.alloc(0), erro: String(e) })
    })
    p.on('close', () => {
      clearTimeout(t)
      resolve({ saida: Buffer.concat(saida), erro })
    })
  })
}

async function emParalelo<T, R>(itens: readonly T[], n: number, f: (x: T, i: number) => Promise<R>): Promise<R[]> {
  const saida: R[] = new Array(itens.length)
  let proxima = 0
  await Promise.all(
    Array.from({ length: Math.min(n, itens.length) }, async () => {
      while (proxima < itens.length) {
        const i = proxima++
        saida[i] = await f(itens[i]!, i)
      }
    }),
  )
  return saida
}

/**
 * O volume de um arquivo (ou trecho) em LUFS integrado (ebur128). Som curto
 * demais para o integrado (< 0,4 s, sai -70): o volume medio (volumedetect).
 */
export async function medirVolume(caminho: string, de?: number, dur?: number): Promise<number | null> {
  const antes: string[] = []
  if (de !== undefined && de > 0) antes.push('-ss', de.toFixed(3))
  if (dur !== undefined) antes.push('-t', Math.max(0.05, dur).toFixed(3))
  const { erro } = await rodar(['-hide_banner', '-nostats', ...antes, '-i', caminho, '-vn', '-af', 'ebur128=framelog=quiet', '-f', 'null', '-'])
  const i = /I:\s*(-?[\d.]+)\s*LUFS/.exec(erro.slice(erro.lastIndexOf('Summary')))
  const lufs = i ? Number(i[1]) : null
  if (lufs !== null && lufs > -69) return Math.round(lufs * 10) / 10
  const v = await rodar(['-hide_banner', '-nostats', ...antes, '-i', caminho, '-vn', '-af', 'volumedetect', '-f', 'null', '-'])
  const media = /mean_volume:\s*(-?[\d.]+)\s*dB/.exec(v.erro)
  return media ? Math.round(Number(media[1]) * 10) / 10 : null
}

/** O cache do volume: `<pasta>/volume.json`. */
export const cacheDeVolume = (pasta: string): CacheDeMedidas<number> => new CacheDeMedidas<number>(join(pasta, 'volume.json'), medirVolume)

/** Um quadro pequeno (64x36 RGB, o quadro inteiro): o do scripts/vizinhas.py. */
async function quadroPequeno(caminho: string, t: number): Promise<Uint8Array | null> {
  const { saida } = await rodar(['-v', 'error', '-ss', Math.max(0, t).toFixed(3), '-i', caminho, '-frames:v', '1', '-vf', 'scale=64:36', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'])
  return saida.length === 64 * 36 * 3 ? new Uint8Array(saida) : null
}

/**
 * O maior rosto DENTRO da janela 9:16 da cena no meio dela (com o zoom do
 * efeito), pelo detector de rosto de anime do app (o do enquadramento
 * automatico). Altura em fracao da altura do quadro 16:9.
 */
async function rostoNaJanela(pasta: string, caminho: string, t: number, j: { cx: number; zoom: number; ox: number; oy: number }): Promise<{ altura: number } | null> {
  const z = Math.max(1, j.zoom)
  const filtro =
    `scale=-2:960,crop=w='trunc(ih*9/16/2)*2':h=ih:x='max(0,min(iw-ow,${j.cx.toFixed(4)}*iw-ow/2))':y=0,` +
    `crop=w='trunc(iw/${z.toFixed(4)}/2)*2':h='trunc(ih/${z.toFixed(4)}/2)*2':x='(iw-ow)*${j.ox.toFixed(3)}':y='(ih-oh)*${j.oy.toFixed(3)}',scale=540:960`
  const { saida } = await rodar(['-v', 'error', '-ss', Math.max(0, t).toFixed(3), '-i', caminho, '-frames:v', '1', '-vf', filtro, '-f', 'image2pipe', '-vcodec', 'png', '-'])
  if (!saida.length) return null
  const arq = join(pasta, `r${Math.random().toString(36).slice(2)}.png`)
  writeFileSync(arq, saida)
  try {
    const r = await detectFace(arq)
    if (!r) return null
    // area = (lado do rosto)^2 / (largura x altura da janela); janela 9:16 -> lado/altura = sqrt(area * 9/16).
    // A janela com zoom mostra 1/z da altura: o rosto na TELA e este numero (o que o olho ve).
    return { altura: Math.round(Math.sqrt(r.area * (9 / 16)) * 1000) / 1000 }
  } catch {
    return null
  }
}

export interface OpcoesDaConferencia {
  /** O que pular: 'rostos', 'volume', 'movimento', 'vizinhas', 'personagens'. */
  pular?: string[]
  /** Devolve tambem as medidas de cada cena (duracao, movimento, rosto, vizinha). */
  detalhes?: boolean
  /** Personagens de cada clipe (a janela le da Biblioteca). */
  personagens?: Record<string, string[]>
  movimento: CacheDeMovimento | null
  volume: CacheDeMedidas<number> | null
}

/** Mede tudo que o checklist precisa e devolve o julgamento. */
export async function conferirComMedidas(p: ArquivoDoProjeto, caminhoDoProjeto: string | null, o: OpcoesDaConferencia) {
  const inicio = Date.now()
  const pular = new Set(o.pular ?? [])
  const cenas = p.plan.scenes
  const img = (i: unknown): Record<string, unknown> | undefined => (typeof i === 'number' ? p.images[i] : undefined)
  const caminhoDe = (i: unknown): string => String(img(i)?.['path'] ?? '')
  const ehVideo = (c: string): boolean => /\.(mp4|mov|webm|mkv|m4v)$/i.test(c) && existsSync(c)
  const m: MedidasDaConferencia = { duracaoDoClipe: {} }
  let narracaoCrua: number | null = null
  const tempos: Record<string, number> = {}
  const marca = (nome: string, t0: number): void => {
    tempos[nome] = Math.round((Date.now() - t0) / 100) / 10
  }

  // Duracao dos clipes (as duas metades).
  let t0 = Date.now()
  const caminhos = [...new Set(cenas.flatMap((s) => [caminhoDe(s['imageIndex']), caminhoDe(s['imageIndexB'])]).filter(ehVideo))]
  const durs = await emParalelo(caminhos, 6, async (c) => (await sondar(c)).duracao)
  caminhos.forEach((c, i) => {
    if (durs[i]) m.duracaoDoClipe[c] = durs[i]!
  })
  marca('duracao', t0)

  // Movimento do trecho usado de cada cena.
  if (!pular.has('movimento') && o.movimento) {
    t0 = Date.now()
    const pedidos: { k: number; metade: 'cima' | 'baixo'; caminho: string; de: number; dur: number }[] = []
    cenas.forEach((s, k) => {
      const d = (s['end'] as number) - (s['start'] as number)
      const a = caminhoDe(s['imageIndex'])
      if (ehVideo(a)) pedidos.push({ k, metade: 'cima', caminho: a, de: Number(s['sourceStart'] ?? 0), dur: d })
      const b = caminhoDe(s['imageIndexB'])
      if (ehVideo(b)) pedidos.push({ k, metade: 'baixo', caminho: b, de: Number(s['sourceStartB'] ?? 0), dur: d })
    })
    const v = await o.movimento.medir(pedidos)
    m.movimento = {}
    pedidos.forEach((q, i) => {
      const atual = (m.movimento![q.k] ??= { cima: null })
      atual[q.metade] = v[i] ?? null
    })
    marca('movimento', t0)
  }

  const tmp = mkdtempSync(join(tmpdir(), 'dangai-conferir-'))
  try {
    // O rosto na janela, no meio de cada cena em tela cheia.
    if (!pular.has('rostos')) {
      t0 = Date.now()
      m.rosto = {}
      const alvos = cenas.map((s, k) => ({ s, k })).filter(({ s }) => typeof s['imageIndexB'] !== 'number' && ehVideo(caminhoDe(s['imageIndex'])))
      // O detector (OpenCV em WASM) e um so: um de cada vez; o ffmpeg do quadro vai junto.
      const achados = await emParalelo(alvos, 3, async ({ s }) => {
        const i = img(s['imageIndex'])!
        const d = (s['end'] as number) - (s['start'] as number)
        const foco = typeof i['focusX'] === 'number' ? i['focusX'] : 0.5
        return rostoNaJanela(tmp, String(i['path']), Number(s['sourceStart'] ?? 0) + d / 2, janelaDaCena(s, foco, 0.5))
      })
      alvos.forEach(({ k }, j) => (m.rosto![k] = achados[j] ?? null))
      marca('rostos', t0)
    }

    // Vizinhas: o ultimo quadro de uma com o 1o da seguinte (a de cima).
    if (!pular.has('vizinhas')) {
      t0 = Date.now()
      m.vizinhas = {}
      const pares = cenas.map((s, k) => ({ s, k })).filter(({ k }) => k > 0)
      const r = await emParalelo(pares, 6, async ({ s, k }) => {
        const a = cenas[k - 1]!
        const ca = caminhoDe(a['imageIndex'])
        const cb = caminhoDe(s['imageIndex'])
        if (!ehVideo(ca) || !ehVideo(cb)) return null
        const da = (a['end'] as number) - (a['start'] as number)
        const continua = chaveDoCaminho(ca) === chaveDoCaminho(cb)
        if (continua) return null
        const [qa, qb] = await Promise.all([quadroPequeno(ca, Number(a['sourceStart'] ?? 0) + Math.max(0.05, da - 0.1)), quadroPequeno(cb, Number(s['sourceStart'] ?? 0) + 0.05)])
        return qa && qb ? compararQuadros(qa, qb) : null
      })
      pares.forEach(({ k }, j) => {
        if (r[j]) m.vizinhas![k] = r[j]!
      })
      marca('vizinhas', t0)
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }

  if (!pular.has('personagens') && o.personagens) m.personagens = o.personagens

  // Volume: a voz inteira e o trecho que cada trilha toca.
  if (!pular.has('volume') && o.volume) {
    t0 = Date.now()
    const audio = p['audio'] as { path?: string } | undefined
    const voz = audio?.path && existsSync(audio.path) ? audio.path : null
    const trilhas = ((p.trilhas ?? []) as Record<string, unknown>[]).filter((t) => existsSync(String(t['path'])))
    const pedidos = trilhas.map((t) => {
      const ini = Number(t['inicioSec'] ?? 0)
      const usar = t['usarSec'] as number | null | undefined
      return { caminho: String(t['path']), de: ini, dur: usar ?? Number(t['durationSec']) - ini }
    })
    const [vVoz, ...vTrilhas] = await o.volume.medir([...(voz ? [{ caminho: voz }] : [{ caminho: '' }]), ...pedidos])
    // O render normaliza a narracao em LUFS_DA_NARRACAO (-14): a voz do video e essa,
    // nao a do arquivo cru (o Black Clover tinha -23 no .wav).
    narracaoCrua = voz ? (vVoz ?? null) : null
    m.volume = { voz: LUFS_DA_NARRACAO, trilhas: {} }
    trilhas.forEach((t, i) => (m.volume!.trilhas[String(t['id'])] = vTrilhas[i] ?? null))
    marca('volume', t0)
  }

  const r = conferirProjeto(p, m)
  const porCena: Record<string, string[]> = {}
  const geral: string[] = []
  for (const x of r.problemas) {
    const linha = `${x.nivel === 'erro' ? 'ERRO' : 'aviso'} ${x.tipo}: ${x.msg}`
    if (x.cena) (porCena[String(x.cena)] ??= []).push(linha)
    else geral.push(linha)
  }
  const erros = r.problemas.filter((x) => x.nivel === 'erro').length
  return {
    projeto: caminhoDoProjeto,
    resumo: `${r.problemas.length} problema(s): ${erros} erro(s), ${r.problemas.length - erros} aviso(s) em ${Object.keys(porCena).length} de ${cenas.length} cenas.`,
    gancho: r.gancho,
    voz: m.volume ? { noVideo: m.volume.voz, arquivoCru: narracaoCrua } : null,
    geral,
    porCena,
    ficaramDeFora: r.ficaramDeFora,
    limites:
      'congela: entrada+dur > clipe-0,1 | parada: >=1,4 s e movimento <10 | gancho ~1 corte/s, cena <=1,2 s (1a <=1) | close >=45% da altura sem grid | ' +
      'seta+Ping <=0,15 s | musica <=2 trocas | SFX 9-18 dB e musica 9-16 dB abaixo da voz do video (-14 LUFS; trilha = LUFS do trecho + ganho, sem o ducking)',
    ...(o.detalhes
      ? {
          cenas: cenas.map((s, k) => ({
            cena: k + 1,
            duracao: Math.round(((s['end'] as number) - (s['start'] as number)) * 100) / 100,
            movimento: m.movimento?.[k] ?? null,
            rosto: m.rosto?.[k]?.altura ?? null,
            vizinha: m.vizinhas?.[k] ? { dif: Math.round(m.vizinhas[k]!.dif * 10) / 10, hist: Math.round(m.vizinhas[k]!.hist * 100) / 100 } : null,
          })),
          trilhas: ((p.trilhas ?? []) as Record<string, unknown>[]).map((t) => ({
            id: t['id'],
            arquivo: String(t['fileName'] ?? ''),
            lufs: m.volume?.trilhas[String(t['id'])] ?? null,
            efetivo: m.volume?.trilhas[String(t['id'])] != null ? Math.round(((m.volume!.trilhas[String(t['id'])] as number) + Number(t['gainDb'] ?? 0)) * 10) / 10 : null,
          })),
        }
      : {}),
    tempos,
    segundos: Math.round((Date.now() - inicio) / 100) / 10,
  }
}
