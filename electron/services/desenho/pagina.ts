/**
 * (2.33) A PAGINA do desenho: o endereco que so existe dentro do gravador, o cadeado
 * (CSP) e o que ela enxerga: a tela, os momentos, as imagens pedidas e o apoio.
 */
export const ENDERECO = 'http://desenho.invalid'

export interface PedidoDaPagina {
  codigo: string
  apoio: string
  /** nome -> arquivo servido em /arquivo/<nome>. */
  imagens: readonly string[]
  fontes: readonly string[]
  largura: number
  altura: number
  fps: number
  /** Em segundos do video. */
  momentos: Readonly<Record<string, number>>
}

/** Nada de rede, de outra pagina nem de trabalhador: so o que o gravador serve. */
export const CADEADO = [
  "default-src 'none'",
  `script-src 'unsafe-inline' ${ENDERECO}`,
  "style-src 'unsafe-inline'",
  `img-src ${ENDERECO} data: blob:`,
  `font-src ${ENDERECO} data:`,
  "connect-src 'none'",
  "worker-src 'none'",
  "frame-src 'none'",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  "webrtc 'block'",
].join('; ')

export const ehPagina = (codigo: string): boolean => /^\s*<(!doctype|html|head|body|meta|canvas|script|style)/i.test(codigo)

/** Roda antes de qualquer codigo da pagina: tira as portas de saida e faz o acaso e o relogio serem sempre os mesmos. */
export const ANTES_DE_TUDO = `(() => {
  for (const n of ['fetch', 'XMLHttpRequest', 'WebSocket', 'EventSource', 'WebTransport', 'RTCPeerConnection', 'webkitRTCPeerConnection', 'Worker', 'SharedWorker', 'BroadcastChannel', 'open', 'showOpenFilePicker', 'showSaveFilePicker', 'showDirectoryPicker'])
    try { Object.defineProperty(window, n, { value: undefined, configurable: false, writable: false }) } catch {}
  let s = 1
  const semear = (n) => { s = n | 0 }
  Math.random = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  let agora = 0
  const D = Date
  window.Date = class extends D { constructor(...a) { if (a.length) super(...a); else super(agora) } static now() { return agora } }
  performance.now = () => agora
  Object.defineProperty(window, '__relogio', { value: (t) => { agora = Math.round(t * 1000); semear(1) } })
})()`

const json = (v: unknown): string => JSON.stringify(v).replace(/</g, '\\u003c')

/** O que a pagina recebe pronto, e como o gravador pede um quadro. */
export function dadosDaPagina(p: PedidoDaPagina, emPagina: boolean): string {
  return `
window.W = ${p.largura}; window.H = ${p.altura}; window.FPS = ${p.fps}; window.em = ${json(p.momentos)}; window.img = {};
window.__pronto = (async () => {
  await new Promise((r) => (document.readyState === 'loading' ? addEventListener('DOMContentLoaded', r, { once: true }) : r()))
  await Promise.all([
    ...${json(p.imagens)}.map((n) => new Promise((r, x) => { const i = new Image(); i.onload = () => { img[n] = i; r() }; i.onerror = () => x(new Error('a imagem "' + n + '" nao abriu')); i.src = '/arquivo/' + encodeURIComponent(n) })),
    ...${json(p.fontes)}.map(async (n) => { document.fonts.add(await new FontFace(n, 'url(/arquivo/' + encodeURIComponent(n) + ')').load()) }),
  ])
  ${
    emPagina
      ? ''
      : `const c = document.createElement('canvas'); c.id = 'tela'; c.width = W; c.height = H; document.body.append(c)
  window.tela = c; window.g = c.getContext('2d')
  await new Promise((r, x) => { const s = document.createElement('script'); s.src = '/desenho.js'; s.onload = r; s.onerror = () => x(new Error('o codigo nao abriu')); document.body.append(s) })`
  }
})()`
}

export function htmlDaPagina(p: PedidoDaPagina): string {
  const cabeca = `<script>${p.apoio.replace(/<\/script/gi, '<\\/script')}</script><script>${dadosDaPagina(p, ehPagina(p.codigo))}</script>`
  if (!ehPagina(p.codigo)) return `<!doctype html><meta charset="utf-8"><body style="margin:0">${cabeca}`
  // A pagina inteira dele, com o nosso comeco antes do primeiro codigo.
  const i = p.codigo.search(/<(body|canvas|script|style)/i)
  const [antes, resto] = i < 0 ? ['', p.codigo] : [p.codigo.slice(0, i), p.codigo.slice(i)]
  return `${antes.trim() === '' ? '<!doctype html><meta charset="utf-8">' : antes}${cabeca}${resto}`
}

/** Depois de tudo carregado: confere o combinado e deixa pronto o pedido de um quadro. */
export function preparar(transparente: boolean): string {
  return `(async () => {
  await window.__pronto
  if (typeof prepara === 'function') await prepara()
  if (typeof quadro !== 'function') throw new Error('falta a funcao quadro(t)')
  const c = window.tela ?? document.querySelector('canvas')
  if (!c) throw new Error('falta o canvas')
  if (c.width !== W || c.height !== H) throw new Error('o canvas tem ' + c.width + 'x' + c.height + ', e o video e ' + W + 'x' + H)
  const g = c.getContext('2d')
  window.__quadro = async (t) => {
    __relogio(t)
    if (g) { if (window.tela) g.reset(); else { g.setTransform(1, 0, 0, 1, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; g.clearRect(0, 0, W, H) } }
    await quadro(t)
    ${transparente ? "return c.toDataURL('image/png').slice(22)" : "const d = c.toDataURL('image/jpeg', 1); return d.slice(23)"}
  }
  return true
})()`
}
