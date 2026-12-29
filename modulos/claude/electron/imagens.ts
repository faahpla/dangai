import { spawn } from 'node:child_process'
import sharp, { type OverlayOptions } from 'sharp'
import { ffmpegPath } from '../../../electron/services/ffmpeg-path'
import { amostrarCamera } from '../../../shared/camera'
import type { CameraFrame } from '../../../shared/contract'
import { ritmoDaCena as ritmo } from '../shared/dividir'

/**
 * [claude] O QUE O CLAUDE VE: folhas JPEG com o recorte 9:16 como o Dangai
 * mostra (as contas sao as do folha-final.py da skill), e a medida de sons e
 * imagens para o "editar".
 */

const EH_IMAGEM = /\.(png|jpe?g|webp|gif|bmp|tiff?)$/i

const LARG = 120
const ALT = 213

function rodar(args: string[], teto = 30_000): Promise<{ saida: Buffer; erro: string; codigo: number | null }> {
  return new Promise((resolve) => {
    const p = spawn(ffmpegPath, args, { windowsHide: true })
    const saida: Buffer[] = []
    let erro = ''
    const t = setTimeout(() => p.kill(), teto)
    p.stdout.on('data', (b: Buffer) => saida.push(b))
    p.stderr.on('data', (b: Buffer) => (erro += b.toString()))
    p.on('error', (e) => {
      clearTimeout(t)
      resolve({ saida: Buffer.alloc(0), erro: String(e), codigo: -1 })
    })
    p.on('close', (codigo) => {
      clearTimeout(t)
      resolve({ saida: Buffer.concat(saida), erro, codigo })
    })
  })
}

/** Duracao (s) e tamanho, pelo `ffmpeg -i` (o Dangai nao embarca ffprobe). */
export async function sondar(caminho: string): Promise<{ duracao: number | null; largura: number | null; altura: number | null }> {
  const { erro } = await rodar(['-hide_banner', '-i', caminho])
  const d = /Duration:\s*(\d+):(\d{2}):(\d{2}(?:\.\d+)?)/.exec(erro)
  const v = erro
    .split('\n')
    .filter((l) => /Stream #.*Video:/.test(l) && !/attached pic/i.test(l))
    .map((l) => /,\s(\d{2,5})x(\d{2,5})[\s,]/.exec(l))
    .find((m) => m !== null)
  return {
    duracao: d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : null,
    largura: v ? Number(v[1]) : null,
    altura: v ? Number(v[2]) : null,
  }
}

/** Aspecto (largura/altura) de uma imagem ou video. */
export async function aspectoDe(caminho: string): Promise<number | null> {
  if (EH_IMAGEM.test(caminho)) {
    try {
      const m = await sharp(caminho).metadata()
      if (m.width && m.height) return m.width / m.height
    } catch {
      /* cai no ffmpeg */
    }
  }
  const s = await sondar(caminho)
  return s.largura && s.altura ? s.largura / s.altura : null
}

/**
 * Um quadro no recorte do video: `cx` = centro da janela em fracao da largura,
 * `zoom` = quanto amplia dentro da janela. `aspecto` = o da janela (9:16 na tela
 * cheia, 9:8 em cada metade do grid). Preto se o ffmpeg nao achou o quadro.
 */
async function quadro(caminho: string, t: number, cx: number, zoom: number, ox = 0.5, oy = 0.5, aspecto = 9 / 16, larg = LARG, alt = ALT): Promise<Buffer> {
  const z = Math.max(1, zoom)
  const a = aspecto.toFixed(5)
  const filtro =
    `scale=-2:540,crop=w='trunc(min(iw,ih*${a})/2)*2':h=ih:x='max(0,min(iw-ow,${cx.toFixed(4)}*iw-ow/2))':y=0,` +
    `crop=w='trunc(iw/${z.toFixed(4)}/2)*2':h='trunc(ih/${z.toFixed(4)}/2)*2':x='(iw-ow)*${ox.toFixed(3)}':y='(ih-oh)*${oy.toFixed(3)}',scale=${larg}:${alt}`
  // Imagem parada nao tem "mais adiante": pedir o segundo 2 dela devolvia preto.
  const parada = EH_IMAGEM.test(caminho)
  for (let k = 0; k < (parada ? 1 : 4); k++) {
    const ss = parada ? 0 : Math.max(0, t - 0.15 * k)
    const r = await rodar(['-v', 'error', '-ss', ss.toFixed(3), '-i', caminho, '-frames:v', '1', '-vf', filtro, '-f', 'image2pipe', '-vcodec', 'png', '-'])
    if (r.saida.length > 0) return r.saida
  }
  return sharp({ create: { width: larg, height: alt, channels: 3, background: '#000' } }).png().toBuffer()
}

/** Uma janela num clipe: onde (cx), quanto amplia e de que ponto. */
export interface Janela {
  caminho: string
  t: number
  cx: number
  zoom: number
  ox?: number
  oy?: number
}

/** O GRID: a metade de cima e a de baixo, cada uma 9:8, empilhadas no ladrilho 9:16. */
async function quadroDoGrid(cima: Janela, baixo: Janela): Promise<Buffer> {
  const h1 = Math.floor(ALT / 2)
  const [a, b] = await Promise.all([
    quadro(cima.caminho, cima.t, cima.cx, cima.zoom, cima.ox, cima.oy, 9 / 8, LARG, h1),
    quadro(baixo.caminho, baixo.t, baixo.cx, baixo.zoom, baixo.ox, baixo.oy, 9 / 8, LARG, ALT - h1),
  ])
  const emenda = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${LARG}" height="1"><rect width="${LARG}" height="1" fill="#ffd400"/></svg>`)
  return sharp({ create: { width: LARG, height: ALT, channels: 3, background: '#000' } })
    .composite([
      { input: a, left: 0, top: 0 },
      { input: b, left: 0, top: h1 },
      { input: emenda, left: 0, top: h1 },
    ])
    .png()
    .toBuffer()
}

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

export interface Ladrilho {
  /** Os quadros, da esquerda para a direita. Com `baixo`: o grid (cima e baixo empilhados). */
  quadros: (Janela & { baixo?: Janela })[]
  rotulo: string
}

/**
 * (01/12) A grade que o Claude ve sem encolher muito: a imagem dele vai a ~1568 px de
 * largura e ~1,15 MP; a folha antiga (10 por linha, ~2500 px) chegava a 62% e o
 * recorte virava 75x134. Agora no maximo ~1568 px de largura e ~1,7 MP (cai a ~85%,
 * ~100x177 por quadro), com mais folhas quando precisa.
 */
export function gradeDaFolha(porLadrilho: number, n: number): { colunas: number; porFolha: number } {
  const lw = porLadrilho * (LARG + 3) - 3
  const lh = ALT + 18
  const colunas = Math.max(1, Math.min(n, Math.floor((1568 + 8) / (lw + 8))))
  const W = colunas * (lw + 8) - 8
  const linhas = Math.max(1, Math.floor((1_700_000 / W + 8) / (lh + 8)))
  return { colunas, porFolha: colunas * linhas }
}

/** Uma folha com os ladrilhos em grade. Devolve JPEG em base64. */
export async function folha(ladrilhos: Ladrilho[], colunas: number): Promise<string> {
  const porLadrilho = Math.max(...ladrilhos.map((l) => l.quadros.length))
  const lw = porLadrilho * (LARG + 3) - 3
  const lh = ALT + 18
  const linhas = Math.ceil(ladrilhos.length / colunas)
  const W = colunas * (lw + 8) - 8
  const H = linhas * (lh + 8) - 8
  const camadas: OverlayOptions[] = []
  // Poucos ffmpeg de cada vez: a folha inteira em ~1-3 s sem travar o PC.
  const tarefas = ladrilhos.flatMap((l, i) => l.quadros.map((q, j) => ({ i, j, q })))
  const prontos: Buffer[] = new Array(tarefas.length)
  let proxima = 0
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      while (proxima < tarefas.length) {
        const k = proxima++
        const { q } = tarefas[k]!
        prontos[k] = q.baixo ? await quadroDoGrid(q, q.baixo) : await quadro(q.caminho, q.t, q.cx, q.zoom, q.ox, q.oy)
      }
    }),
  )
  tarefas.forEach(({ i, j }, k) => {
    const x = (i % colunas) * (lw + 8) + j * (LARG + 3)
    const y = Math.floor(i / colunas) * (lh + 8)
    camadas.push({ input: prontos[k]!, left: x, top: y })
  })
  ladrilhos.forEach((l, i) => {
    const x = (i % colunas) * (lw + 8)
    const y = Math.floor(i / colunas) * (lh + 8) + ALT
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${lw}" height="18"><text x="2" y="14" font-family="Arial" font-weight="bold" font-size="13" fill="#fff">${esc(l.rotulo)}</text></svg>`
    camadas.push({ input: Buffer.from(svg), left: x, top: y })
  })
  const jpg = await sharp({ create: { width: W, height: H, channels: 3, background: '#141414' } })
    .composite(camadas)
    .jpeg({ quality: 82 })
    .toBuffer()
  return jpg.toString('base64')
}

/** Quanto o quadro final aparece: muitos por folha, poucos grandes, ou um por imagem. */
const TAMANHOS_DA_PREVIA = {
  emPe: { folha: { largura: 256, porLinha: 6, linhas: 2 }, grande: { largura: 516, porLinha: 3, linhas: 1 }, inteiro: { largura: 864, porLinha: 1, linhas: 1 } },
  deitado: { folha: { largura: 512, porLinha: 3, linhas: 4 }, grande: { largura: 768, porLinha: 2, linhas: 2 }, inteiro: { largura: 1536, porLinha: 1, linhas: 1 } },
} as const
export type TamanhoDaPrevia = keyof typeof TAMANHOS_DA_PREVIA.emPe

export function gradeDaPrevia(tamanho: TamanhoDaPrevia, deitado: boolean): { largura: number; altura: number; porLinha: number; porFolha: number } {
  const { largura, porLinha, linhas } = TAMANHOS_DA_PREVIA[deitado ? 'deitado' : 'emPe'][tamanho]
  return { largura, altura: Math.round(deitado ? (largura * 9) / 16 : (largura * 16) / 9), porLinha, porFolha: porLinha * linhas }
}

/** As folhas com os quadros FINAIS do video (JPEG vindo do Chrome do render), cada um com o rotulo embaixo. */
export async function folhasDaPrevia(quadros: readonly { jpeg: Uint8Array; rotulo: string }[], tamanho: TamanhoDaPrevia, deitado: boolean): Promise<string[]> {
  const g = gradeDaPrevia(tamanho, deitado)
  const passoY = g.altura + 24
  const folhas: string[] = []
  for (let n = 0; n < quadros.length; n += g.porFolha) {
    const lote = quadros.slice(n, n + g.porFolha)
    const colunas = Math.min(g.porLinha, lote.length)
    const camadas = await Promise.all(
      lote.map(async (q, k): Promise<OverlayOptions[]> => {
        const left = (k % colunas) * (g.largura + 6)
        const top = Math.floor(k / colunas) * passoY
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${g.largura}" height="22"><text x="2" y="16" font-family="Arial" font-weight="bold" font-size="14" fill="#fff">${esc(q.rotulo)}</text></svg>`
        return [
          { input: await sharp(Buffer.from(q.jpeg)).resize(g.largura, g.altura, { fit: 'fill' }).toBuffer(), left, top },
          { input: Buffer.from(svg), left, top: top + g.altura },
        ]
      }),
    )
    const jpg = await sharp({ create: { width: colunas * (g.largura + 6) - 6, height: Math.ceil(lote.length / colunas) * passoY - 2, channels: 3, background: '#141414' } })
      .composite(camadas.flat())
      .jpeg({ quality: 88 })
      .toBuffer()
    folhas.push(jpg.toString('base64'))
  }
  return folhas
}

/** (2.33) As pecas lado a lado: a cena, o personagem sozinho (sobre xadrez) e o fundo sem ele. */
export async function folhaDasPecas(imagens: readonly { caminho: string; rotulo: string }[]): Promise<string> {
  const alto = 460
  const lado = Math.floor((1568 - 8 * (imagens.length - 1)) / imagens.length)
  const xadrez = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24"><rect width="24" height="24" fill="#c9c9c9"/><rect width="12" height="12" fill="#8f8f8f"/><rect x="12" y="12" width="12" height="12" fill="#8f8f8f"/></svg>')
  const camadas: OverlayOptions[] = []
  let x = 0
  for (const i of imagens) {
    const { data, info } = await sharp(i.caminho).resize(lado, alto, { fit: 'inside' }).ensureAlpha().png().toBuffer({ resolveWithObject: true })
    const chao = await sharp({ create: { width: info.width, height: info.height, channels: 3, background: '#000' } }).composite([{ input: xadrez, tile: true }]).png().toBuffer()
    camadas.push({ input: await sharp(chao).composite([{ input: data }]).png().toBuffer(), left: x, top: 0 })
    camadas.push({ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${info.width}" height="22"><text x="2" y="16" font-family="Arial" font-weight="bold" font-size="14" fill="#fff">${esc(i.rotulo)}</text></svg>`), left: x, top: alto })
    x += info.width + 8
  }
  const jpg = await sharp({ create: { width: x - 8, height: alto + 24, channels: 3, background: '#141414' } }).composite(camadas).jpeg({ quality: 88 }).toBuffer()
  return jpg.toString('base64')
}

/** Uma mira no ponto seguido, para ver se ele grudou. */
export async function comMira(jpeg: Uint8Array, x: number, y: number): Promise<Uint8Array> {
  const { width, height } = await sharp(Buffer.from(jpeg)).metadata()
  const r = width * 0.06
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><g fill="none" stroke-width="3"><g stroke="#000" transform="translate(1.5 1.5)"><circle cx="${x * width}" cy="${y * height}" r="${r}"/></g><g stroke="#3dff6e"><circle cx="${x * width}" cy="${y * height}" r="${r}"/><path d="M${x * width - r} ${y * height}h${2 * r}M${x * width} ${y * height - r}v${2 * r}"/></g></g></svg>`
  return sharp(Buffer.from(jpeg)).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 88 }).toBuffer()
}

type Caminho = { from?: CameraFrame; to?: CameraFrame; keys?: (CameraFrame & { t: number })[] } | null | undefined

/**
 * A conta da janela: tela cheia (W1 = 0,316 da largura do 16:9, a janela 9:16) ou
 * uma metade do grid (W1 = 0,633, a janela 9:8 de 1080x960), no progresso fr.
 * Com CAMERA LIVRE: o caminho inteiro (pontas + chaves do meio, com o ritmo da cena),
 * o x E o y, e a janela presa na borda como o render (24/11: antes so as pontas, sem y).
 */
function janela(
  cena: Record<string, unknown>,
  cam: Caminho,
  base: { cx: number; efeito: unknown; intensidade: unknown; escala: unknown; origem: unknown; nenhumParado?: boolean },
  W1: number,
  fr: number,
): { cx: number; zoom: number; ox: number; oy: number } {
  const fixo = typeof base.escala === 'number' ? Math.max(1, base.escala) : 1
  const o = (base.origem as { x?: number; y?: number } | undefined) ?? {}
  const ox = fixo > 1 ? (o.x ?? 0.5) : 0.5
  const oy = fixo > 1 ? (o.y ?? 0.5) : 0.5
  if (cam?.from && cam.to) {
    const c = amostrarCamera({ from: cam.from, to: cam.to, keys: cam.keys ?? [] }, ritmo(cena, fr))
    const z = Math.max(1, c.scale)
    const cx = 0.5 - c.x / 100
    const cy = 0.5 - (c.y ?? 0) / 100
    // A janela sem zoom, presa na fonte; o zoom dentro dela.
    const left1 = Math.min(Math.max(cx - W1 / 2, 0), 1 - W1)
    const W2 = W1 / z
    const left2 = Math.min(Math.max(cx - W2 / 2, left1), left1 + W1 - W2)
    const oxCam = W1 - W2 > 1e-6 ? (left2 - left1) / (W1 - W2) : 0.5
    const H2 = 1 / z
    const top2 = Math.min(Math.max(cy - H2 / 2, 0), 1 - H2)
    const oyCam = 1 - H2 > 1e-6 ? top2 / (1 - H2) : 0.5
    if (fixo <= 1) return { cx, zoom: z, ox: oxCam, oy: oyCam }
    // (01/12) ZOOM FIXO + CAMERA (Scene.tsx: a caixa do zoom amplia o que a camera ja enquadrou,
    // pela origem dela): a janela final fica DENTRO da janela da camera. Antes a origem do zoom
    // valia sozinha e a camera sumia da conta.
    const W3 = W2 / fixo
    const H3 = H2 / fixo
    const left3 = left2 + (W2 - W3) * ox
    const top3 = top2 + (H2 - H3) * oy
    return {
      cx,
      zoom: z * fixo,
      ox: W1 - W3 > 1e-6 ? (left3 - left1) / (W1 - W3) : 0.5,
      oy: 1 - H3 > 1e-6 ? top3 / (1 - H3) : 0.5,
    }
  }
  const e = base.efeito
  const i = typeof base.intensidade === 'number' ? base.intensidade : 0.1
  const zoom = e === 'zoom-in' ? 1 + i * fr : e === 'zoom-out' ? 1 + i * (1 - fr) : e === 'nenhum' && base.nenhumParado ? 1 : 1 + i
  return { cx: base.cx, zoom: zoom * fixo, ox, oy }
}

/** O centro e o zoom da janela 9:16 de uma cena em TELA CHEIA no progresso fr (0 = comeco, 1 = fim). */
export function janelaDaCena(cena: Record<string, unknown>, focoX: number, fr: number): { cx: number; zoom: number; ox: number; oy: number } {
  return janela(
    cena,
    cena['camera'] as Caminho,
    { cx: 0.158 + focoX * 0.684, efeito: cena['effect'], intensidade: cena['intensity'], escala: cena['escala'], origem: cena['escalaOrigem'] },
    0.316,
    fr,
  )
}

/** Largura da janela de uma metade do grid (1080x960, 9:8) no quadro 16:9: 0,633. */
const W_METADE = 9 / 8 / (16 / 9)

/**
 * A janela de uma METADE do grid (1080x960: o `cover` com objectPosition do foco,
 * Scene.tsx > Metade): cx = 0,316 + fx x 0,367 (a conta do grid da skill). A de
 * baixo tem efeito, intensidade, zoom fixo e camera proprios (null = segue a de cima).
 */
export function janelaDaMetade(cena: Record<string, unknown>, focoX: number, fr: number, metade: 'cima' | 'baixo'): { cx: number; zoom: number; ox: number; oy: number } {
  const b = metade === 'baixo'
  return janela(
    cena,
    (b ? cena['cameraB'] : cena['camera']) as Caminho,
    {
      cx: W_METADE / 2 + Math.min(1, Math.max(0, focoX)) * (1 - W_METADE),
      efeito: b ? (cena['effectB'] ?? cena['effect']) : cena['effect'],
      intensidade: b ? (cena['intensityB'] ?? cena['intensity']) : cena['intensity'],
      escala: b ? cena['escalaB'] : cena['escala'],
      origem: b ? cena['escalaOrigemB'] : cena['escalaOrigem'],
      // Na metade, "nenhum" e parado de verdade (Metade: scale 1).
      nenhumParado: true,
    },
    W_METADE,
    fr,
  )
}

/**
 * As folhas do RECONHECER PERSONAGENS: uma linha por grupo (key, cenas, palpite e
 * ate 8 rostos) e a do elenco (foto + nome). Rostos em base64 (vem da janela).
 * Devolve JPEGs em base64: ate 14 grupos por folha, para caber na leitura.
 */
export async function folhasDoReconhecer(
  grupos: { key: number; cenas: number; rostos: string[]; conhecido: boolean; figurante: boolean; palpite: string | null }[],
  elenco: { nome: string; foto: string | null }[],
): Promise<string[]> {
  const T = 96
  const ROTULO = 250
  const POR_FOLHA = 14
  const txt = (w: number, h: number, linhas: { t: string; cor: string }[]): Buffer =>
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${linhas
        .map((l, i) => `<text x="4" y="${18 + i * 20}" font-family="Arial" font-weight="bold" font-size="15" fill="${l.cor}">${esc(l.t)}</text>`)
        .join('')}</svg>`,
    )
  const rosto = async (b64: string, lado: number): Promise<Buffer | null> => {
    try {
      return await sharp(Buffer.from(b64, 'base64')).resize(lado, lado, { fit: 'cover' }).jpeg().toBuffer()
    } catch {
      return null
    }
  }
  const saida: string[] = []
  for (let n = 0; n < grupos.length; n += POR_FOLHA) {
    const lote = grupos.slice(n, n + POR_FOLHA)
    const W = ROTULO + 8 * (T + 3)
    const H = lote.length * (T + 6)
    const camadas: OverlayOptions[] = []
    for (const [r, g] of lote.entries()) {
      const y = r * (T + 6)
      camadas.push({
        input: txt(ROTULO, T, [
          { t: `g${g.key} - ${g.cenas} cenas${g.figurante ? ' (figurante)' : ''}`, cor: '#ffd400' },
          { t: g.conhecido ? `JA TEM NOME: ${g.palpite ?? ''}`.slice(0, 30) : `palpite: ${g.palpite ?? '-'}`.slice(0, 30), cor: '#ffffff' },
        ]),
        left: 0,
        top: y,
      })
      for (const [i, b] of g.rostos.slice(0, 8).entries()) {
        const img = await rosto(b, T)
        if (img) camadas.push({ input: img, left: ROTULO + i * (T + 3), top: y })
      }
    }
    const jpg = await sharp({ create: { width: W, height: Math.max(H, 1), channels: 3, background: '#121212' } }).composite(camadas).jpeg({ quality: 82 }).toBuffer()
    saida.push(jpg.toString('base64'))
  }
  if (elenco.length) {
    const C = 8
    const L = 130
    const W = C * L
    const H = Math.ceil(elenco.length / C) * (L + 22)
    const camadas: OverlayOptions[] = []
    for (const [k, e] of elenco.entries()) {
      const x = (k % C) * L
      const y = Math.floor(k / C) * (L + 22)
      const img = e.foto ? await rosto(e.foto, L - 8) : null
      if (img) camadas.push({ input: img, left: x + 4, top: y })
      camadas.push({ input: txt(L, 22, [{ t: e.nome.slice(0, 18), cor: '#ffffff' }]), left: x, top: y + L - 4 })
    }
    const jpg = await sharp({ create: { width: W, height: H, channels: 3, background: '#121212' } }).composite(camadas).jpeg({ quality: 82 }).toBuffer()
    saida.push(jpg.toString('base64'))
  }
  return saida
}

/**
 * VER VARIOS: uma folha com o quadro INTEIRO (16:9) de varios clipes, para
 * escolher por expressao/acao entre muitos candidatos (a "cara de bravo" entre
 * 40 cenas do personagem). `momento` 0..1 = onde no clipe (0,5 = o meio).
 * Rotulo = o numero na lista + o nome do arquivo.
 */
export async function folhaDeVarios(caminhos: readonly string[], momento: number, duracoes: readonly (number | null)[]): Promise<string> {
  const W = 256
  const H = 144
  const C = Math.min(6, caminhos.length)
  const linhas = Math.ceil(caminhos.length / C)
  const prontos: (Buffer | null)[] = new Array(caminhos.length).fill(null)
  let proxima = 0
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      while (proxima < caminhos.length) {
        const k = proxima++
        const d = duracoes[k] ?? 1
        const t = EH_IMAGEM.test(caminhos[k]!) ? 0 : Math.max(0, Math.min(d - 0.05, d * momento))
        const r = await rodar(['-v', 'error', '-ss', t.toFixed(3), '-i', caminhos[k]!, '-frames:v', '1', '-vf', `scale=${W}:${H}`, '-f', 'image2pipe', '-vcodec', 'png', '-'])
        prontos[k] = r.saida.length ? r.saida : null
      }
    }),
  )
  const camadas: OverlayOptions[] = []
  caminhos.forEach((c, k) => {
    const x = (k % C) * (W + 6)
    const y = Math.floor(k / C) * (H + 24)
    const img = prontos[k]
    if (img) camadas.push({ input: img, left: x, top: y })
    const nome = c.split(/[\/]/).slice(-3).join('/').replace(/\.mp4$/i, '')
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="22"><text x="2" y="16" font-family="Arial" font-weight="bold" font-size="13" fill="#ffd400">${k + 1}</text><text x="26" y="16" font-family="Arial" font-size="12" fill="#fff">${esc(nome.slice(-30))}</text></svg>`
    camadas.push({ input: Buffer.from(svg), left: x, top: y + H + 1 })
  })
  const jpg = await sharp({ create: { width: C * (W + 6) - 6, height: linhas * (H + 24), channels: 3, background: '#141414' } })
    .composite(camadas)
    .jpeg({ quality: 82 })
    .toBuffer()
  return jpg.toString('base64')
}
