import { spawn, type ChildProcess } from 'node:child_process'
import { readFileSync, rmSync } from 'node:fs'
import { mkdtemp } from 'node:fs/promises'
import { cpus, tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import type { Readable, Writable } from 'node:stream'
import { ANTES_DE_TUDO, CADEADO, ENDERECO, htmlDaPagina, preparar } from './pagina'

/**
 * (2.33) O GRAVADOR: roda o codigo de um desenho num Chrome so dele e tira os quadros.
 *
 * O codigo pode ter vindo de qualquer lugar (o Claude, um projeto de outra pessoa),
 * entao ele nao alcanca nada: um Chrome novo, com perfil descartavel e a caixa de areia
 * ligada; todo pedido passa por aqui e so o que foi informado e respondido; a rede
 * aponta para um proxy que nao existe; nao ha Node nem ponte com o Dangai. A conversa
 * e por um cano (--remote-debugging-pipe), sem abrir porta no computador.
 */

export interface PedidoDeDesenho {
  codigo: string
  /** nome -> caminho (png, jpg, webp; ttf, otf, woff2). */
  arquivos: Readonly<Record<string, string>>
  momentos: Readonly<Record<string, number>>
  largura: number
  altura: number
  fps: number
  transparente: boolean
}

export class GravacaoCancelada extends Error {
  constructor() {
    super('Gravação do desenho cancelada')
    this.name = 'GravacaoCancelada'
  }
}

const TIPOS: Readonly<Record<string, string>> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ttf': 'font/ttf', '.otf': 'font/otf', '.woff': 'font/woff', '.woff2': 'font/woff2' }
export const ehFonte = (caminho: string): boolean => /\.(ttf|otf|woff2?)$/i.test(caminho)
export const podeNoDesenho = (caminho: string): boolean => extname(caminho).toLowerCase() in TIPOS

/** Um quadro que demora mais que isto e um desenho travado. */
const QUADRO_MS = 25_000
const ABRIR_MS = 30_000

interface Resposta {
  id?: number
  method?: string
  sessionId?: string
  params?: Record<string, unknown>
  result?: Record<string, unknown>
  error?: { message: string }
}

/** O protocolo do Chrome pelo cano: mensagens em JSON separadas por um zero. */
class Cano {
  private id = 0
  /** Os pedacos de uma mensagem que ainda nao acabou (um quadro tem mais de um mega). */
  private pedacos: Buffer[] = []
  private readonly esperando = new Map<number, { ok: (r: Record<string, unknown>) => void; erro: (e: Error) => void }>()
  aoOuvir: (m: Resposta) => void = () => undefined
  private morto: Error | null = null

  constructor(
    private readonly ida: Writable,
    volta: Readable,
  ) {
    ida.on('error', () => this.fechar(new Error('O navegador do desenho fechou.')))
    volta.on('data', (b: Buffer) => {
      let de = 0
      for (let i = b.indexOf(0); i >= 0; i = b.indexOf(0, de)) {
        this.pedacos.push(b.subarray(de, i))
        const m = JSON.parse(Buffer.concat(this.pedacos).toString('utf8')) as Resposta
        this.pedacos = []
        de = i + 1
        const quem = m.id === undefined ? undefined : this.esperando.get(m.id)
        if (!quem) this.aoOuvir(m)
        else {
          this.esperando.delete(m.id!)
          if (m.error) quem.erro(new Error(m.error.message))
          else quem.ok(m.result ?? {})
        }
      }
      if (de < b.length) this.pedacos.push(b.subarray(de))
    })
  }

  fechar(por: Error): void {
    this.morto ??= por
    for (const q of this.esperando.values()) q.erro(this.morto)
    this.esperando.clear()
  }

  manda<T = Record<string, unknown>>(method: string, params: Record<string, unknown> = {}, sessionId?: string, limite = ABRIR_MS): Promise<T> {
    if (this.morto) return Promise.reject(this.morto)
    const id = ++this.id
    return new Promise<T>((ok, erro) => {
      const relogio = setTimeout(() => {
        this.esperando.delete(id)
        erro(new DemorouDemais())
      }, limite)
      this.esperando.set(id, {
        ok: (r) => (clearTimeout(relogio), ok(r as T)),
        erro: (e) => (clearTimeout(relogio), erro(e)),
      })
      this.ida.write(`${JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })}\0`)
    })
  }
}
class DemorouDemais extends Error {}

/** Um Chrome isolado com uma ou mais abas do mesmo desenho. */
export class Atelie {
  private constructor(
    private readonly chrome: ChildProcess,
    private readonly cano: Cano,
    private readonly perfil: string,
    private readonly pedido: PedidoDeDesenho,
    private readonly html: string,
    readonly queixas: Set<string>,
  ) {}

  private readonly abas: string[] = []
  private readonly minhas = new Set<string>()

  static async abrir(chromePath: string, apoio: string, pedido: PedidoDeDesenho, abas: number, sinal?: AbortSignal): Promise<Atelie> {
    if (sinal?.aborted) throw new GravacaoCancelada()
    const perfil = await mkdtemp(join(tmpdir(), 'dangai-desenho-'))
    const chrome = spawn(
      chromePath,
      [
        '--headless', '--remote-debugging-pipe', `--user-data-dir=${perfil}`,
        // Sem a placa de video: o mesmo desenho sai igual em qualquer PC, e nao disputa com a previa.
        '--disable-gpu', '--force-color-profile=srgb', '--hide-scrollbars', '--mute-audio', '--no-first-run', '--no-default-browser-check',
        '--disable-extensions', '--disable-sync', '--disable-background-networking', '--disable-component-update', '--disable-default-apps', '--disable-domain-reliability', '--disable-breakpad',
        // Nenhuma rede, nem a do proprio computador.
        '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>', '--host-resolver-rules=MAP * ~NOTFOUND', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
        'about:blank',
      ],
      { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], windowsHide: true },
    )
    const cano = new Cano(chrome.stdio[3] as Writable, chrome.stdio[4] as Readable)
    chrome.on('error', (e) => cano.fechar(e))
    chrome.on('exit', () => cano.fechar(new Error('O navegador do desenho fechou.')))
    const nomes = Object.keys(pedido.arquivos)
    const html = htmlDaPagina({ ...pedido, apoio, imagens: nomes.filter((n) => !ehFonte(pedido.arquivos[n]!)), fontes: nomes.filter((n) => ehFonte(pedido.arquivos[n]!)) })
    const a = new Atelie(chrome, cano, perfil, pedido, html, new Set())
    const parar = (): void => cano.fechar(new GravacaoCancelada())
    sinal?.addEventListener('abort', parar, { once: true })
    try {
      cano.aoOuvir = (m) => a.ouvir(m)
      await cano.manda('Browser.setDownloadBehavior', { behavior: 'deny' }).catch(() => {})
      await cano.manda('Target.setDiscoverTargets', { discover: true })
      for (let i = 0; i < abas; i++) a.abas.push(await a.abrirAba())
      return a
    } catch (e) {
      a.fechar()
      throw a.emPortugues(e)
    }
  }

  private async abrirAba(): Promise<string> {
    const { targetId } = await this.cano.manda<{ targetId: string }>('Target.createTarget', { url: 'about:blank', width: this.pedido.largura, height: this.pedido.altura })
    this.minhas.add(targetId)
    const { sessionId } = await this.cano.manda<{ sessionId: string }>('Target.attachToTarget', { targetId, flatten: true })
    const m = (metodo: string, p: Record<string, unknown> = {}): Promise<Record<string, unknown>> => this.cano.manda(metodo, p, sessionId)
    await m('Fetch.enable', { patterns: [{ urlPattern: '*' }] })
    await m('Runtime.enable')
    await m('Page.enable')
    await m('Page.addScriptToEvaluateOnNewDocument', { source: ANTES_DE_TUDO })
    await m('Page.navigate', { url: `${ENDERECO}/` })
    await this.avaliar(sessionId, `new Promise((r) => { const f = () => (window.__pronto ? r(true) : setTimeout(f, 10)); f() })`, ABRIR_MS)
    await this.avaliar(sessionId, preparar(this.pedido.transparente), ABRIR_MS)
    return sessionId
  }

  private ouvir(m: Resposta): void {
    if (m.method === 'Fetch.requestPaused' && m.sessionId) void this.servir(m.sessionId, m.params as { requestId: string; request: { url: string } }).catch(() => {})
    else if (m.method === 'Runtime.exceptionThrown') this.queixas.add(erroDaPagina((m.params as { exceptionDetails: Excecao }).exceptionDetails))
    else if (m.method === 'Runtime.consoleAPICalled') {
      const { type, args } = m.params as { type: string; args: { value?: unknown; description?: string }[] }
      if (this.queixas.size < 12) this.queixas.add(`${type === 'error' ? 'erro: ' : 'console: '}${args.map((x) => String(x.value ?? x.description ?? '')).join(' ').slice(0, 300)}`)
    } else if (m.method === 'Target.targetCreated') {
      // Uma janela que o codigo tentou abrir.
      const { targetInfo: t } = m.params as { targetInfo: { targetId: string; type: string; openerId?: string } }
      if (t.openerId && !this.minhas.has(t.targetId)) void this.cano.manda('Target.closeTarget', { targetId: t.targetId }).catch(() => {})
    }
  }

  /** So o que foi informado existe; o resto nao sai do lugar. */
  private async servir(sessao: string, p: { requestId: string; request: { url: string } }): Promise<void> {
    const da = (corpo: Buffer, tipo: string): Promise<unknown> =>
      this.cano.manda('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200, responseHeaders: [{ name: 'Content-Type', value: tipo }, { name: 'Content-Security-Policy', value: CADEADO }, { name: 'Cache-Control', value: 'no-store' }], body: corpo.toString('base64') }, sessao)
    const u = new URL(p.request.url)
    if (u.protocol === 'data:' || u.protocol === 'blob:') return void (await this.cano.manda('Fetch.continueRequest', { requestId: p.requestId }, sessao))
    if (u.origin === ENDERECO) {
      if (u.pathname === '/') return void (await da(Buffer.from(this.html, 'utf8'), 'text/html; charset=utf-8'))
      if (u.pathname === '/desenho.js') return void (await da(Buffer.from(this.pedido.codigo, 'utf8'), 'text/javascript; charset=utf-8'))
      const nome = u.pathname.startsWith('/arquivo/') ? decodeURIComponent(u.pathname.slice('/arquivo/'.length)) : null
      const caminho = nome !== null && Object.hasOwn(this.pedido.arquivos, nome) ? this.pedido.arquivos[nome]! : null
      if (caminho && podeNoDesenho(caminho)) return void (await da(readFileSync(caminho), TIPOS[extname(caminho).toLowerCase()]!))
    } else this.queixas.add(`tentou abrir ${u.origin}: o desenho não tem internet, só os arquivos informados`)
    await this.cano.manda('Fetch.failRequest', { requestId: p.requestId, errorReason: 'BlockedByClient' }, sessao)
  }

  private async avaliar<T>(sessao: string, expression: string, limite: number): Promise<T> {
    const r = await this.cano.manda<{ result: { value: T }; exceptionDetails?: Excecao }>('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }, sessao, limite)
    if (r.exceptionDetails) throw new Error(`O código do desenho deu erro: ${erroDaPagina(r.exceptionDetails)}`)
    return r.result.value
  }

  /** Um quadro: JPEG sem perda de cor, ou PNG com o fundo vazado. */
  async quadro(t: number, aba = 0): Promise<Buffer> {
    try {
      return Buffer.from(await this.avaliar<string>(this.abas[aba]!, `__quadro(${t.toFixed(6)})`, QUADRO_MS), 'base64')
    } catch (e) {
      if (e instanceof DemorouDemais) throw new Error(`O desenho travou no instante ${t.toFixed(2)} s (um quadro passou de ${QUADRO_MS / 1000} s).`)
      throw this.emPortugues(e)
    }
  }

  /**
   * Quadros em ordem, desenhados por varias abas ao mesmo tempo. So funciona porque
   * cada quadro depende apenas do instante dele -- `mudaSozinho` confere isso.
   */
  async sequencia(quantos: number, instante: (k: number) => number, entregar: (quadro: Buffer, k: number) => Promise<void>): Promise<void> {
    const prontos = new Map<number, Buffer>()
    let proximo = 0
    let entregue = 0
    let acorda: (() => void)[] = []
    let falha: unknown = null
    const avisa = (): void => {
      const a = acorda
      acorda = []
      for (const f of a) f()
    }
    const espera = (): Promise<void> => new Promise((r) => acorda.push(r))
    const trabalhar = async (aba: number): Promise<void> => {
      while (falha === null) {
        // Sem deixar a fila de quadros prontos crescer: cada um pesa mais de um mega.
        if (proximo >= entregue + this.abas.length * 3) {
          await espera()
          continue
        }
        const k = proximo++
        if (k >= quantos) return
        prontos.set(k, await this.quadro(instante(k), aba))
        avisa()
      }
    }
    const tarefas = this.abas.map((_, i) => trabalhar(i).catch((e: unknown) => ((falha ??= e), avisa())))
    while (entregue < quantos && falha === null) {
      const b = prontos.get(entregue)
      if (!b) {
        await espera()
        continue
      }
      prontos.delete(entregue)
      try {
        await entregar(b, entregue)
      } catch (e) {
        falha ??= e
      }
      entregue++
      avisa()
    }
    avisa()
    await Promise.all(tarefas)
    if (falha !== null) throw falha
  }

  private emPortugues(e: unknown): unknown {
    if (e instanceof DemorouDemais) return new Error(`O desenho não abriu em ${ABRIR_MS / 1000} s.${[...this.queixas].map((q) => ` ${q}`).join('')}`)
    if (e instanceof Error && this.queixas.size > 0 && /O código do desenho/.test(e.message)) return new Error(`${e.message}\n${[...this.queixas].slice(0, 5).join('\n')}`)
    return e
  }

  fechar(): void {
    this.chrome.kill()
    this.cano.fechar(new Error('O navegador do desenho fechou.'))
    const apagar = (falta: number): void => {
      try {
        rmSync(this.perfil, { recursive: true, force: true })
      } catch {
        // O Chrome ainda soltando os arquivos.
        if (falta > 0) setTimeout(() => apagar(falta - 1), 400).unref()
      }
    }
    if (this.chrome.exitCode !== null) apagar(3)
    else this.chrome.once('exit', () => apagar(5))
  }
}

interface Excecao {
  text?: string
  lineNumber?: number
  exception?: { description?: string; value?: unknown }
}
/** O erro da pagina com a linha do codigo DELE, sem o endereco inventado. */
function erroDaPagina(e: Excecao): string {
  const texto = String(e.exception?.description ?? e.exception?.value ?? e.text ?? 'erro')
  return texto
    .split('\n')
    .slice(0, 4)
    .map((l) => l.trim().replaceAll(`${ENDERECO}/desenho.js`, 'linha').replaceAll(`${ENDERECO}/`, 'página'))
    .join(' ')
    .slice(0, 500)
}

/** Quantas abas desenham juntas: sobra processador para a previa e o resto do PC. */
export const quantasAbas = (quadros: number): number => Math.max(1, Math.min(4, Math.floor(cpus().length / 4), Math.ceil(quadros / 12)))

/** O desenho muda se o mesmo quadro for pedido fora de ordem? Entao a emenda e a previa sairiam diferentes do MP4. */
export async function mudaSozinho(a: Atelie, t: number, outro: number): Promise<boolean> {
  const um = await a.quadro(t)
  await a.quadro(outro)
  return !um.equals(await a.quadro(t))
}

/** Sem isto o arquivo sai sem dizer de que cor e, e cada programa adivinha a sua. */
const MARCAS = 'setparams=range=tv:colorspace=bt709:color_primaries=bt709:color_trc=bt709'

/** As opcoes do ffmpeg: a cor e o formato dos clipes que o Dangai ja usa. */
export function comoGravar(p: Pick<PedidoDeDesenho, 'transparente' | 'fps'>, saida: string): string[] {
  const cor = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv']
  const entrada = ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'image2pipe', '-c:v', p.transparente ? 'png' : 'mjpeg', '-framerate', '24000/1001', '-i', '-', '-an']
  return p.transparente
    ? [...entrada, '-vf', `scale=out_color_matrix=bt709:out_range=tv,format=yuva420p,${MARCAS}`, '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-b:v', '0', '-crf', '16', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '4', '-g', '12', '-auto-alt-ref', '0', ...cor, saida]
    : // O JPEG chega na conta antiga (601, faixa cheia); o clipe sai na dos outros (709). Ver cor-do-render.ts.
      [...entrada, '-vf', `scale=in_color_matrix=bt601:in_range=pc:out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p,${MARCAS}`, '-c:v', 'libx264', '-preset', 'fast', '-crf', '12', '-g', '12', '-pix_fmt', 'yuv420p', ...cor, '-movflags', '+faststart', saida]
}

export async function gravar(a: Atelie, ffmpeg: string, p: PedidoDeDesenho, deQuadro: number, quadros: number, saida: string, aoAndar: (feitos: number) => void): Promise<void> {
  const ff = spawn(ffmpeg, comoGravar(p, saida), { stdio: ['pipe', 'ignore', 'pipe'], windowsHide: true })
  let queixa = ''
  ff.stderr.on('data', (b: Buffer) => (queixa = (queixa + b.toString()).slice(-2000)))
  const fim = new Promise<number | null>((r) => {
    ff.on('close', r)
    ff.on('error', (e) => ((queixa = String(e)), r(-1)))
  })
  ff.stdin.on('error', () => undefined)
  try {
    await a.sequencia(quadros, (k) => (deQuadro + k) / p.fps, async (b, k) => {
      if (ff.exitCode !== null) throw new Error(`Não deu para gravar o clipe: ${queixa.trim().split('\n').at(-1) ?? ''}`)
      if (!ff.stdin.write(b)) await Promise.race([new Promise((r) => ff.stdin.once('drain', r)), fim])
      aoAndar(k + 1)
    })
    ff.stdin.end()
    if ((await fim) !== 0) throw new Error(`Não deu para gravar o clipe: ${queixa.trim().split('\n').at(-1) ?? ''}`)
  } catch (e) {
    ff.kill()
    await fim
    rmSync(saida, { force: true })
    throw e
  }
}
