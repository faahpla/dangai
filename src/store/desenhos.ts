import { create } from 'zustand'
import { medidasDo, VIDEO_FPS, tocaDaSobreposicao } from '@shared/contract'
import {
  aindaEDaqui,
  estadoDoUso,
  momentosDeAgora,
  momentosEmSegundos,
  motivoDoAtraso,
  NOME_NO_CODIGO,
  nomeLimpo,
  planejarGravacao,
  type Desenho,
  type DesenhoNoDisco,
  type EstadoDoUso,
  type ProgressoDoDesenho,
  type ReceitaAberta,
  type UsoDoClipe,
} from '@shared/desenho'
import { instanteDe, type Onde } from '@shared/onde'
import type { PassoDaEdicao, ResultadoDosPassos } from '@shared/passos'
import { imagemDaMetade } from '@shared/plan'
import { fazerPassos, porOsRegravados, type Regravado } from './passos'
import { verOVideo } from './previa-do-video'
import { useProject, type ProjectState } from './project'

/**
 * (2.33) OS DESENHOS ANIMADOS do projeto aberto (a conta em shared/desenho.ts, o
 * gravador em electron/services/desenho/). Aqui: quais clipes do video sao desenho,
 * quais ficaram para tras da voz, o pedido do Claude e o botao Regravar.
 *
 * O projeto nao guarda nada: um clipe e desenho se a receita ao lado dele diz.
 */

/** Onde um clipe de desenho esta no projeto. */
export type LugarDoDesenho = { cena: number; metade: 'cima' | 'baixo' } | { clipe: string }
export interface DesenhoEmUso extends UsoDoClipe {
  lugar: LugarDoDesenho
  desenho: DesenhoNoDisco
  situacao: EstadoDoUso
  /** Dito para ele. null = em dia. */
  motivo: string | null
}

export const chaveDoLugar = (l: LugarDoDesenho): string => ('clipe' in l ? l.clipe : `${l.cena}${l.metade}`)

export const useDesenhos = create<{
  lidos: readonly DesenhoNoDisco[]
  /** Por lugar (`chaveDoLugar`). */
  usos: Readonly<Record<string, DesenhoEmUso>>
  gravando: ProgressoDoDesenho | null
}>(() => ({ lidos: [], usos: {}, gravando: null }))

const agora = useProject.getState
const pastaDe = (p: string): string => p.replace(/[\\/][^\\/]*$/, '')
const nomeDo = (p: string): string => p.split(/[\\/]/).pop() ?? p
const mesma = (a: string, b: string): boolean => a.replaceAll('/', '\\').toLowerCase() === b.replaceAll('/', '\\').toLowerCase()
const valor = <T>(r: { ok: true; value: T } | { ok: false; error: string }): T => {
  if (!r.ok) throw new Error(r.error)
  return r.value
}

type DoProjeto = Pick<ProjectState, 'plan' | 'images' | 'sobreposicoes' | 'transcript'>

/** Todos os lugares do video em que toca um clipe destes desenhos. */
export function usosDosDesenhos(s: DoProjeto, desenhos: readonly DesenhoNoDisco[]): DesenhoEmUso[] {
  if (desenhos.length === 0) return []
  const dono = (path: string): DesenhoNoDisco | undefined => desenhos.find((d) => d.clipes.some((c) => c.arquivo === nomeDo(path)) && mesma(d.pasta, pastaDe(path)))
  const palavras = s.transcript?.words ?? []
  const saida: DesenhoEmUso[] = []
  const por = (path: string, lugar: LugarDoDesenho, u: Omit<UsoDoClipe, 'arquivo'>): void => {
    const desenho = dono(path)
    if (!desenho) return
    const uso = { ...u, arquivo: nomeDo(path) }
    let situacao: EstadoDoUso = { estado: 'em-dia', fora: [], falta: 0 }
    try {
      if (palavras.length > 0) situacao = estadoDoUso(desenho, uso, palavras)
    } catch {
      // Uma receita mexida na mao: nao e motivo para o editor cair.
    }
    saida.push({ ...uso, lugar, desenho, situacao, motivo: situacao.estado === 'em-dia' ? null : motivoDoAtraso(situacao) })
  }
  for (const [i, c] of (s.plan?.scenes ?? []).entries()) {
    const tempo = { de: c.start, ate: c.end, velocidade: c.velocidade ?? 1 }
    const cima = s.images[c.imageIndex]
    if (cima) por(cima.path, { cena: i, metade: 'cima' }, { ...tempo, entrada: c.sourceStart ?? 0 })
    const baixo = c.imageIndexB === null ? undefined : s.images[c.imageIndexB]
    if (baixo) por(baixo.path, { cena: i, metade: 'baixo' }, { ...tempo, entrada: c.sourceStartB ?? 0 })
  }
  for (const o of s.sobreposicoes) if (o.tipo === 'video') por(o.path, { clipe: o.id }, { de: o.at, ate: o.at + tocaDaSobreposicao(o), entrada: o.inicioSec, velocidade: o.velocidade ?? 1 })
  return saida
}

const pastasDoProjeto = (s: DoProjeto): string[] =>
  [...new Set([...s.images.map((i) => i.path), ...s.sobreposicoes.filter((o) => o.tipo === 'video').map((o) => o.path)].map(pastaDe))].filter((p) => /[\\/]imagens$/i.test(p)).sort()

const contar = (s: DoProjeto = agora()): void => useDesenhos.setState((d) => ({ usos: Object.fromEntries(usosDosDesenhos(s, d.lidos).map((u) => [chaveDoLugar(u.lugar), u])) }))

/** Le as receitas das pastas "Imagens" do projeto. So le: nenhum codigo roda aqui. */
export async function relerDesenhos(): Promise<void> {
  const pastas = pastasDoProjeto(agora())
  const r = pastas.length === 0 ? { ok: true as const, value: [] } : await window.dangai.lerDesenhos(pastas)
  useDesenhos.setState({ lidos: r.ok ? r.value : [] })
  contar()
}

/** Fica de olho no video: um clipe que ficou para tras da voz avisa sozinho. */
export function vigiarDesenhos(): () => void {
  let pastas = ''
  let espera: ReturnType<typeof setTimeout> | null = null
  const olhar = (s: ProjectState): void => {
    const p = pastasDoProjeto(s).join('|')
    if (p !== pastas) {
      pastas = p
      void relerDesenhos()
      return
    }
    if (useDesenhos.getState().lidos.length === 0) return
    if (espera) clearTimeout(espera)
    espera = setTimeout(() => contar(), 200)
  }
  olhar(agora())
  const soltar = [
    useProject.subscribe((s, a) => {
      if (s.plan !== a.plan || s.images !== a.images || s.sobreposicoes !== a.sobreposicoes || s.transcript !== a.transcript) olhar(s)
    }),
    window.dangai.onProgressoDoDesenho((p) => useDesenhos.setState((d) => (d.gravando ? { gravando: p } : {}))),
  ]
  return () => {
    if (espera) clearTimeout(espera)
    for (const f of soltar) f()
  }
}

// ------------------------------------------------------------- o pedido

export interface PedidoDoDesenho {
  nome: string
  /** O codigo, ou o caminho de um .js/.html. Sem ele: o ultimo pedido, ou o ja gravado com este nome. */
  codigo?: string
  imagens?: Record<string, string>
  momentos?: Record<string, string>
  fundo?: Desenho['fundo']
  /** Fundo cheio: as cenas que ele ocupa (o numero, ou uma palavra dita nela). */
  cenas?: readonly (number | string)[]
  /** Numa cena de tela dividida, so a metade. */
  metade?: 'cima' | 'baixo'
  /** Fundo transparente: de quando a quando ele fica por cima. */
  em?: Onde
  ate?: Onde
  /** Os instantes da folha de fotos (padrao: o comeco, cada momento e o fim). */
  fotos?: readonly Onde[]
  /** O tamanho das fotos (1 = o do video). */
  escala?: number
  gravar?: boolean
  regravar?: boolean
}
export interface RespostaDoDesenho {
  fotos: { t: number; jpeg: Uint8Array; fala: string }[]
  /** Onde cada momento caiu (s do video). */
  momentos: Record<string, number>
  trechos: { de: number; ate: number }[]
  avisos: string[]
  gravados: string[]
  feito: ResultadoDosPassos | null
}

interface Rascunho {
  receita: ReceitaAberta
  /** A pasta em que isto ja foi guardado, se nada mudou desde entao. */
  guardada: string | null
  onde: Pick<PedidoDoDesenho, 'cenas' | 'metade' | 'em' | 'ate'>
}
const rascunhos = new Map<string, Rascunho>()
const MAXIMO_DE_FOTOS = 16

const pastaDoVideo = (): string => {
  const { audio } = agora()
  if (!audio) throw new Error('Nenhum vídeo aberto no Dangai.')
  return pastaDe(audio.path)
}

/** O ultimo desenho gravado com este nome. */
const gravadoCom = (nome: string, todos: readonly DesenhoNoDisco[]): DesenhoNoDisco | undefined =>
  todos.filter((d) => d.nome.toLowerCase() === nome.toLowerCase()).sort((a, b) => a.receita.localeCompare(b.receita, undefined, { numeric: true })).at(-1)

async function rascunhoDe(p: PedidoDoDesenho, nome: string): Promise<Rascunho> {
  const chave = `${pastaDoVideo()}|${nome.toLowerCase()}`
  let base = rascunhos.get(chave) ?? null
  if (!base && p.codigo === undefined) {
    const d = gravadoCom(nome, valor(await window.dangai.lerDesenhos([`${pastaDoVideo()}\\Imagens`])))
    if (!d) throw new Error(`Ainda não existe o desenho "${nome}": mande o "codigo" (uma função quadro(t)).`)
    base = { receita: valor(await window.dangai.abrirDesenho(d.receita)), guardada: d.receita, onde: {} }
  }
  const mudou = p.codigo !== undefined || p.imagens !== undefined || p.momentos !== undefined || p.fundo !== undefined
  const r: Rascunho = {
    receita: {
      codigo: p.codigo === undefined ? base!.receita.codigo : valor(await window.dangai.lerCodigoDoDesenho(p.codigo)),
      apoio: mudou ? null : (base?.receita.apoio ?? null),
      imagens: p.imagens ?? base?.receita.imagens ?? {},
      momentos: p.momentos ?? base?.receita.momentos ?? {},
      fundo: p.fundo ?? base?.receita.fundo ?? 'cheio',
    },
    guardada: mudou ? null : (base?.guardada ?? null),
    onde: p.cenas || p.em !== undefined || p.ate !== undefined ? { ...(p.cenas ? { cenas: p.cenas, metade: p.metade } : {}), ...(p.em !== undefined ? { em: p.em } : {}), ...(p.ate !== undefined ? { ate: p.ate } : {}) } : (base?.onde ?? {}),
  }
  for (const n of [...Object.keys(r.receita.imagens), ...Object.keys(r.receita.momentos)]) if (!NOME_NO_CODIGO.test(n)) throw new Error(`"${n}" não serve de nome no código: use letras sem acento, números e "_".`)
  rascunhos.set(chave, r)
  return r
}

type Alvo = { cena: number; metade: 'cima' | 'baixo'; de: number; ate: number } | { por: 'cima'; de: number; ate: number }

/** Os trechos do video que ele vai ocupar. */
function alvosDe(r: Rascunho): Alvo[] {
  const s = agora()
  const regua = { palavras: s.transcript?.words ?? [], cenas: s.plan?.scenes ?? [], duracao: s.audio?.durationSec ?? 0 }
  if (r.receita.fundo === 'transparente') {
    if (r.onde.cenas) throw new Error('Desenho de fundo transparente entra por cima do vídeo: diga "em" e "ate", não "cenas".')
    if (r.onde.em === undefined || r.onde.ate === undefined) throw new Error('Diga de quando a quando o desenho fica por cima: "em" e "ate" (palavras ou segundos).')
    const [de, ate] = [instanteDe(r.onde.em, regua), instanteDe(r.onde.ate, regua)]
    if (ate - de < 2 / VIDEO_FPS) throw new Error('O fim do desenho vem antes do começo.')
    return [{ por: 'cima', de, ate }]
  }
  if (!r.onde.cenas || r.onde.cenas.length === 0) throw new Error('Diga em quais "cenas" o desenho entra (os números). Ele toma o lugar do clipe delas. Para ficar por cima, use fundo: "transparente".')
  const metade = r.onde.metade ?? 'cima'
  return [...new Set(r.onde.cenas.map((c) => {
    const i = typeof c === 'number' ? c - 1 : regua.cenas.findIndex((x) => { const t = instanteDe(c, regua) + 0.5 / VIDEO_FPS; return t >= x.start && t < x.end })
    if (!regua.cenas[i]) throw new Error(`Não existe a cena ${c} (o vídeo tem ${regua.cenas.length}).`)
    if (metade === 'baixo' && s.plan!.scenes[i]!.imageIndexB === null) throw new Error(`A tela não está dividida na cena ${i + 1}.`)
    return i
  }))].map((cena) => ({ cena, metade, de: regua.cenas[cena]!.start, ate: regua.cenas[cena]!.end }))
}

/** Uma foto por cena com nome proprio: a janela, e o fim de cada gesto. */
function instantesDaFolha(p: PedidoDoDesenho, alvos: readonly Alvo[], momentos: Record<string, number>): number[] {
  const s = agora()
  const regua = { palavras: s.transcript?.words ?? [], cenas: s.plan?.scenes ?? [], duracao: s.audio?.durationSec ?? 0 }
  const pedidos = p.fotos?.map((o) => instanteDe(o, regua)) ?? alvos.flatMap((a) => [a.de + 1 / VIDEO_FPS, ...Object.values(momentos).flatMap((t) => [t + 0.12, t + 0.6]).filter((t) => t > a.de && t < a.ate), a.ate - 2 / VIDEO_FPS])
  const quadros = [...new Set(pedidos.map((t) => Math.max(0, Math.round(t * VIDEO_FPS))))].sort((a, b) => a - b)
  if (quadros.length > MAXIMO_DE_FOTOS) {
    if (p.fotos) throw new Error(`São ${quadros.length} fotos: peça até ${MAXIMO_DE_FOTOS} de cada vez.`)
    return Array.from({ length: MAXIMO_DE_FOTOS }, (_, i) => quadros[Math.round((i * (quadros.length - 1)) / (MAXIMO_DE_FOTOS - 1))]! / VIDEO_FPS)
  }
  return quadros.map((q) => q / VIDEO_FPS)
}

export async function pedirDesenho(p: PedidoDoDesenho): Promise<RespostaDoDesenho> {
  const s = agora()
  if (!s.audio || !s.plan) throw new Error('Nenhum vídeo montado no Dangai.')
  if (p.regravar) {
    const { gravados, avisos } = await regravar(p.nome ? { nome: nomeLimpo(p.nome) } : 'atrasados')
    return { fotos: [], momentos: {}, trechos: [], avisos, gravados, feito: null }
  }
  const nome = nomeLimpo(p.nome ?? '')
  const r = await rascunhoDe(p, nome)
  const palavras = s.transcript?.words ?? []
  const momentos = momentosEmSegundos(r.receita.momentos, palavras)
  const alvos = alvosDe(r)
  const { width, height } = medidasDo(s.formato)
  const avisos: string[] = []
  for (const [n, t] of Object.entries(momentos)) if (!alvos.some((a) => t >= a.de - 0.05 && t <= a.ate + 0.05)) avisos.push(`O momento "${n}" cai em ${t.toFixed(2)} s, fora do trecho do desenho.`)
  const trechos = alvos.map(({ de, ate }) => ({ de, ate }))

  if (!p.gravar) {
    const instantes = instantesDaFolha(p, alvos, momentos)
    const escala = Math.min(1, Math.max(0.1, p.escala ?? 0.34))
    const fundos = r.receita.fundo === 'transparente' ? (await verOVideo({ em: instantes, escala })).map((q) => q.jpeg) : null
    const f = valor(await window.dangai.fotosDoDesenho({ receita: r.receita, momentos, largura: width, altura: height, instantes, fundos, escala }))
    avisos.push(...f.queixas)
    if (f.mudaSozinho) avisos.push('O mesmo instante saiu diferente na segunda vez: o desenho guarda alguma coisa de um quadro para o outro. Tudo tem de sair do "t", senão a emenda pula.')
    const fala = (t: number): string => palavras.findLast((w) => w.start <= t + 0.02 && w.end > t - 0.4)?.text ?? ''
    return { fotos: f.fotos.map((jpeg, i) => ({ t: instantes[i]!, jpeg, fala: fala(instantes[i]!) })), momentos, trechos, avisos, gravados: [], feito: null }
  }

  // O codigo mudou: os outros clipes do mesmo desenho saem junto, senao a emenda entre eles pula.
  await relerDesenhos()
  const ocupados = new Set(alvos.map((a) => ('cena' in a ? `${a.cena}${a.metade}` : '')))
  const outros = r.guardada ? [] : Object.values(useDesenhos.getState().usos).filter((u) => u.desenho.nome.toLowerCase() === nome.toLowerCase() && !ocupados.has(chaveDoLugar(u.lugar)))
  const daVez: (Alvo | DesenhoEmUso)[] = [...alvos, ...outros]
  const plano = planejarGravacao(daVez.map((quem) => ({ quem, de: quem.de, ate: quem.ate })), s.audio.durationSec)
  const g = await gravando(nome, () =>
    window.dangai.gravarDesenho({ pastaDoVideo: pastaDoVideo(), nome, receita: r.receita, naReceita: r.guardada, momentos, largura: width, altura: height, clipes: plano.map((c, i) => ({ nome: plano.length > 1 ? `${nome} ${i + 1}` : nome, deQuadro: c.deQuadro, quadros: c.quadros })) }),
  )
  r.guardada = g.desenho.receita
  const passos: PassoDaEdicao[] = []
  const trocas: Regravado[] = []
  plano.forEach((c, i) => {
    const arquivo = g.arquivos[i]!
    for (const { quem, entrada } of c.usos) {
      if ('lugar' in quem) trocas.push({ lugar: quem.lugar, arquivo, entrada })
      else if ('por' in quem) passos.push({ tipo: 'imagem', arquivo, em: quem.de, ate: quem.ate, inicio: entrada, preencher: true })
      else if (quem.metade === 'baixo') passos.push({ tipo: 'cena', cena: quem.cena + 1, clipeB: arquivo, entradaB: entrada, focoXB: 0.5, focoYB: 0.5, efeitoB: 'nenhum', parallaxB: false, espelharB: false })
      else passos.push({ tipo: 'cena', cena: quem.cena + 1, clipe: arquivo, entrada, focoX: 0.5, focoY: 0.5, efeito: 'nenhum', parallax: false, espelhar: false, giro: 0 })
    }
  })
  mesmoVideo(s, alvos)
  const feito = await fazerPassos(passos, {}, trocas)
  await relerDesenhos()
  return { fotos: [], momentos, trechos, avisos: [...avisos, ...g.queixas, ...feito.avisos], gravados: g.arquivos, feito }
}

/** Gravar leva alguns segundos, e o editor continua dele: o video ainda e o mesmo? */
function mesmoVideo(antes: ProjectState, alvos: readonly Alvo[]): void {
  const s = agora()
  if (s.audio?.path !== antes.audio?.path || s.projectPath !== antes.projectPath) throw new Error('Outro projeto foi aberto enquanto o desenho gravava. O clipe ficou na pasta "Imagens".')
  for (const a of alvos) {
    if (!('cena' in a)) continue
    const c = s.plan?.scenes[a.cena]
    if (!c || Math.abs(c.start - a.de) > 0.02 || Math.abs(c.end - a.ate) > 0.02) throw new Error(`A cena ${a.cena + 1} mudou enquanto o desenho gravava. O clipe ficou na pasta "Imagens": grave de novo.`)
  }
}

async function gravando<T>(nome: string, fn: () => Promise<{ ok: true; value: T } | { ok: false; error: string }>): Promise<T> {
  if (useDesenhos.getState().gravando) throw new Error('Já estou gravando outro desenho.')
  useDesenhos.setState({ gravando: { nome, feitos: 0, total: 0 } })
  try {
    return valor(await fn())
  } finally {
    useDesenhos.setState({ gravando: null })
  }
}

export const cancelarGravacao = (): void => void window.dangai.cancelarDesenho()

/**
 * REGRAVAR: o mesmo codigo, com os momentos onde as palavras estao agora. Um arquivo
 * novo (o de antes fica, para o Ctrl+Z), em todos os lugares em que o desenho aparece.
 */
export async function regravar(quais: LugarDoDesenho | { nome: string } | 'atrasados'): Promise<{ gravados: string[]; avisos: string[] }> {
  await relerDesenhos()
  const usos = Object.values(useDesenhos.getState().usos)
  const s = agora()
  if (!s.audio) throw new Error('Nenhum vídeo aberto no Dangai.')
  const escolhidos = quais === 'atrasados' ? usos.filter((u) => u.motivo) : 'nome' in quais ? usos.filter((u) => u.desenho.nome.toLowerCase() === quais.nome.toLowerCase()) : usos.filter((u) => chaveDoLugar(u.lugar) === chaveDoLugar(quais))
  if (escolhidos.length === 0) {
    if (quais === 'atrasados') return { gravados: [], avisos: ['Nenhum desenho ficou para trás: está tudo em dia.'] }
    throw new Error('nome' in quais ? `O desenho "${quais.nome}" não está em nenhuma cena deste vídeo.` : 'Este clipe não é um desenho gravado pelo Dangai.')
  }
  const palavras = s.transcript?.words ?? []
  const { width, height } = medidasDo(s.formato)
  const gravados: string[] = []
  const trocas: Regravado[] = []
  for (const receita of new Set(escolhidos.map((u) => u.desenho.receita))) {
    const todos = usos.filter((u) => u.desenho.receita === receita)
    // O mesmo clipe usado longe da fala dele (na abertura, por exemplo) fica como esta.
    const daqui = todos.filter((u) => aindaEDaqui(u.desenho, u, palavras))
    if (daqui.length === 0) throw new Error('Aqui este clipe está longe da fala que ele acompanha: não há o que acertar.')
    const lento = daqui.find((u) => 'cena' in u.lugar && u.velocidade !== 1 && s.plan!.scenes[u.lugar.cena]!.imageIndexB !== null)
    if (lento && 'cena' in lento.lugar) throw new Error(`A cena ${lento.lugar.cena + 1} está com a velocidade mudada e a tela dividida: volte a velocidade para 1x antes de regravar.`)
    const d = daqui[0]!.desenho
    const aberta = valor(await window.dangai.abrirDesenho(receita))
    const momentos = momentosDeAgora(d, daqui, palavras)
    const plano = planejarGravacao(daqui.map((quem) => ({ quem, de: quem.de, ate: quem.ate })), s.audio.durationSec)
    const g = await gravando(d.nome, () =>
      window.dangai.gravarDesenho({ pastaDoVideo: pastaDoVideo(), nome: d.nome, receita: aberta, naReceita: receita, momentos, largura: width, altura: height, clipes: plano.map((c) => ({ nome: c.usos[0]!.quem.arquivo.replace(/\.[^.]+$/, ''), deQuadro: c.deQuadro, quadros: c.quadros })) }),
    )
    gravados.push(...g.arquivos)
    plano.forEach((c, i) => c.usos.forEach(({ quem, entrada }) => trocas.push({ lugar: quem.lugar, arquivo: g.arquivos[i]!, entrada, de: quem.de, ate: quem.ate })))
  }
  if (agora().audio?.path !== s.audio.path || agora().projectPath !== s.projectPath) throw new Error('Outro projeto foi aberto enquanto o desenho gravava.')
  await porOsRegravados(trocas)
  await relerDesenhos()
  return { gravados, avisos: [] }
}

/** O desenho deste lugar do video, se houver (o objeto so muda quando a conta muda). */
export const useDesenhoEm = (lugar: LugarDoDesenho | null): DesenhoEmUso | undefined => useDesenhos((d) => (lugar ? d.usos[chaveDoLugar(lugar)] : undefined))

export const imagemDoLugar = (s: Pick<ProjectState, 'plan'>, l: LugarDoDesenho): number | null => ('clipe' in l ? null : imagemDaMetade(s.plan, l.cena, l.metade))
