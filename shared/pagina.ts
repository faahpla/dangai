import { z } from 'zod'
import { imagemDoAnimeSchema } from './anime'

/**
 * (2.31) A PAGINA DE EXPLICACAO: uma arte so, que se monta junto com a fala. Tem
 * tres usos: os PODERES de alguem, QUEM SE LIGA COM QUEM, e a CONTA na tela. Mora
 * inteira no clipe dela. Aqui esta a conta (onde cada painel cai, quando cada
 * item entra, os numeros); quem pinta e src/remotion/Pagina.tsx.
 */

export const USOS_DA_PAGINA = ['poderes', 'ligacao', 'conta'] as const
export type UsoDaPagina = (typeof USOS_DA_PAGINA)[number]

export const INFO_DO_USO: Readonly<Record<UsoDaPagina, { nome: string; dica: string; principal: string; item: string; exemplo: readonly string[]; min: number; max: number }>> = {
  poderes: { nome: 'Os poderes', dica: 'O personagem no meio, e cada poder entra quando você diz', principal: 'De quem é (ex.: Asta)', item: 'Poder', exemplo: ['Antimagia', 'Espada matadora de demônios'], min: 1, max: 6 },
  ligacao: { nome: 'Quem se liga com quem', dica: 'Uma linha sai dele até cada pessoa, com a palavra no meio', principal: 'De quem se fala (ex.: Asta)', item: 'Pessoa', exemplo: ['Yuno', 'Liebe'], min: 1, max: 3 },
  conta: { nome: 'A conta na tela', dica: 'O número grande muda quando você soma ou tira', principal: 'O que se conta (ex.: vida que sobra)', item: 'Número', exemplo: ['100 anos', '-40 do contrato'], min: 2, max: 6 },
}

export const itemDaPaginaSchema = z.object({
  id: z.string(),
  /** O poder, a pessoa, ou o numero ("100 anos", "-40 do contrato"). */
  nome: z.string().max(80).default(''),
  /** So na ligacao: a palavra em cima da linha. */
  elo: z.string().max(40).default(''),
  imagem: imagemDoAnimeSchema.nullable().default(null),
  /** Quando entra, em segundos do clipe. */
  em: z.number().min(0).max(120).default(0.6),
})
export type ItemDaPagina = z.infer<typeof itemDaPaginaSchema>

export const paginaSchema = z.object({
  uso: z.enum(USOS_DA_PAGINA).default('poderes'),
  /** O nome do personagem; na conta, o que se conta. */
  nome: z.string().max(80).default(''),
  imagem: imagemDoAnimeSchema.nullable().default(null),
  cor: z.string().regex(/^#[0-9a-fA-F]{6}$/).default('#ffc400'),
  itens: z.array(itemDaPaginaSchema).max(6).default([]),
})
export type Pagina = z.infer<typeof paginaSchema>

// ------------------------------------------------------------- os paineis

export interface CaixaDaPagina {
  x: number
  y: number
  w: number
  h: number
}
export interface DesenhoDaPagina {
  principal: CaixaDaPagina
  itens: CaixaDaPagina[]
  /** So na ligacao: de onde a linha sai, onde chega, e o meio dela. */
  linhas: { x1: number; y1: number; x2: number; y2: number }[]
}

/** Parte um lado em pedacos iguais, com o vao entre eles. */
const partes = (total: number, n: number, vao: number): { de: number; tam: number }[] => {
  const tam = (total - vao * (n - 1)) / n
  return Array.from({ length: n }, (_, i) => ({ de: i * (tam + vao), tam }))
}

/**
 * Deitado, o personagem fica no meio (ou a esquerda, com um item so) e os itens
 * dos lados. Em pe ele fica EMBAIXO: o que o aplicativo cobre ali e o peito dele,
 * nunca o nome de um poder.
 */
export function caixasDaPagina(uso: UsoDaPagina, n: number, W: number, H: number, vao: number): DesenhoDaPagina {
  const deitado = W >= H
  if (uso === 'conta' || n === 0) return { principal: { x: 0, y: 0, w: W, h: H }, itens: [], linhas: [] }
  if (uso === 'ligacao') {
    if (deitado) {
      const principal = { x: 0, y: 0, w: W * 0.37, h: H }
      const x = W * 0.63
      const itens = partes(H, n, vao).map((p) => ({ x, y: p.de, w: W - x, h: p.tam }))
      return { principal, itens, linhas: itens.map((c) => ({ x1: principal.w, y1: c.y + c.h / 2, x2: x, y2: c.y + c.h / 2 })) }
    }
    const y = H * 0.6
    const itens = partes(W, n, vao).map((p) => ({ x: p.de, y: 0, w: p.tam, h: H * 0.36 }))
    return { principal: { x: 0, y, w: W, h: H - y }, itens, linhas: itens.map((c) => ({ x1: c.x + c.w / 2, y1: y, x2: c.x + c.w / 2, y2: c.h })) }
  }
  if (deitado) {
    if (n === 1) {
      const w = W * 0.46
      return { principal: { x: 0, y: 0, w, h: H }, itens: [{ x: w + vao, y: 0, w: W - w - vao, h: H }], linhas: [] }
    }
    const w = W * 0.36
    const lado = (W - w) / 2 - vao
    const x = lado + vao
    // Um de cada lado, alternando: o olho vai e volta com a fala.
    const esquerda = partes(H, Math.ceil(n / 2), vao)
    const direita = partes(H, Math.floor(n / 2), vao)
    const itens = Array.from({ length: n }, (_, i) => {
      const p = (i % 2 === 0 ? esquerda : direita)[Math.floor(i / 2)]!
      return { x: i % 2 === 0 ? 0 : x + w + vao, y: p.de, w: lado, h: p.tam }
    })
    return { principal: { x, y: 0, w, h: H }, itens, linhas: [] }
  }
  const y = H * 0.52
  const fileiras = n <= 3 ? Array.from({ length: n }, () => 1) : n === 4 ? [2, 2] : n === 5 ? [2, 2, 1] : [2, 2, 2]
  const alturas = partes(y - vao, fileiras.length, vao)
  const itens = fileiras.flatMap((q, l) => partes(W, q, vao).map((p) => ({ x: p.de, y: alturas[l]!.de, w: p.tam, h: alturas[l]!.tam })))
  return { principal: { x: 0, y, w: W, h: H - y }, itens, linhas: [] }
}

// --------------------------------------------------------------- a conta

export type Operacao = '+' | '-' | '×' | '÷' | '='
export interface NumeroDaConta {
  op: Operacao | null
  valor: number
  /** O que vem colado: "R$ " antes, "%" ou " anos" depois. */
  antes: string
  depois: string
  casas: number
  milhar: boolean
}

const SINAL: Readonly<Record<string, Operacao>> = { '+': '+', '-': '-', '−': '-', '–': '-', '—': '-', x: '×', X: '×', '×': '×', '*': '×', '÷': '÷', '/': '÷', ':': '÷', '=': '=' }

/** "-40 do contrato", "R$ 90.000", "x2", "= 60 anos". null = nao ha numero nenhum. */
export function lerNumero(texto: string): NumeroDaConta | null {
  const m = /^\s*([+\-−–—xX×*÷/:=])?\s*([^\d+\-−–—=]*?)(\d[\d.]*(?:,\d+)?)\s*(.*)$/s.exec(texto)
  if (!m) return null
  const [, sinal, antes, numero, resto] = m
  // "1.200" e mil e duzentos; "1.5" e um e meio.
  const comMilhar = /^\d{1,3}(?:\.\d{3})+(?:,|$)/.test(numero!)
  const limpo = comMilhar ? numero!.replace(/\./g, '').replace(',', '.') : numero!.replace(/\.$/, '').replace(',', '.')
  const valor = Number(limpo)
  if (!Number.isFinite(valor)) return null
  const depois = resto!.trim()
  return {
    op: sinal ? SINAL[sinal]! : null,
    valor,
    antes: antes!.trim() ? `${antes!.trim()} ` : '',
    depois: depois === '' ? '' : /^[%°ºª]/.test(depois) ? depois : ` ${depois}`,
    casas: limpo.split('.')[1]?.length ?? 0,
    milhar: comMilhar || valor >= 10000,
  }
}

export function escreverNumero(v: number, f: Pick<NumeroDaConta, 'casas' | 'milhar'>): string {
  const [int, dec] = Math.abs(v).toFixed(f.casas).split('.')
  return `${v < 0 ? '-' : ''}${f.milhar ? int!.replace(/\B(?=(\d{3})+$)/g, '.') : int}${dec ? `,${dec}` : ''}`
}

export interface PassoDaConta {
  em: number
  /** O que entra embaixo do numero grande ("-40"), e a legenda dele. Vazio = o primeiro numero. */
  sinal: string
  legenda: string
  de: number
  para: number
  /** O que cerca o numero grande a partir daqui: "5 minutos x60 = 300 segundos" troca de unidade no meio. */
  antes: string
  depois: string
}
export interface ContaPronta {
  passos: PassoDaConta[]
  casas: number
  milhar: boolean
}

/** A conta inteira, passo a passo. Item sem numero e pulado. */
export function montarConta(itens: readonly Pick<ItemDaPagina, 'nome' | 'em'>[]): ContaPronta | null {
  const lidos = itens.flatMap((i) => {
    const n = lerNumero(i.nome)
    return n ? [{ n, em: i.em }] : []
  })
  const primeiro = lidos[0]
  if (!primeiro) return null
  const casas = Math.min(2, Math.max(...lidos.map((l) => (l.n.op === '×' || l.n.op === '÷' ? 0 : l.n.casas))))
  let v = primeiro.n.op === '-' ? -primeiro.n.valor : primeiro.n.valor
  const passos: PassoDaConta[] = [{ em: primeiro.em, sinal: '', legenda: '', de: v, para: v, antes: primeiro.n.antes, depois: primeiro.n.depois }]
  const unidade = primeiro.n.depois.trim().toLowerCase()
  for (const { n, em } of lidos.slice(1)) {
    const op = n.op ?? '+'
    const de = v
    // "-20%" de um numero que nao e porcentagem tira um quinto dele.
    const porcento = n.depois.startsWith('%') && !unidade.startsWith('%')
    const q = porcento && (op === '+' || op === '-') ? (Math.abs(v) * n.valor) / 100 : n.valor
    v = op === '+' ? v + q : op === '-' ? v - q : op === '×' ? v * q : op === '÷' ? (q === 0 ? v : v / q) : n.valor
    v = Number(v.toFixed(casas))
    const escrito = `${op === '=' ? '' : op}${n.antes}${escreverNumero(n.valor, n)}${porcento || n.depois.startsWith('%') ? '%' : ''}`
    const legenda = n.depois.replace(/^%/, '').trim()
    const antes = passos.at(-1)!
    // O resultado diz a unidade dele, e a conta que levou ate ele (x60) ja sai nela: o numero nao passa por "300 minutos".
    const nova = op === '=' && (n.antes !== '' || n.depois !== '') ? { antes: n.antes, depois: n.depois } : { antes: antes.antes, depois: antes.depois }
    if (op === '=' && /^[×÷]/.test(antes.sinal)) Object.assign(antes, nova)
    passos.push({ em, sinal: op === '=' ? '' : escrito, legenda: legenda.toLowerCase() === unidade ? '' : legenda, de, para: v, ...nova })
  }
  return { passos, casas, milhar: primeiro.n.milhar || passos.some((p) => Math.abs(p.para) >= 10000) }
}

/** Quanto a parcela fica parada embaixo antes de entrar no numero, e quanto leva entrando. */
export const PARADA_SEC = 0.75
export const ENTRANDO_SEC = 0.3
const CONTANDO_SEC = 0.45

/** O que esta na tela neste instante da conta. */
export function contaEm(c: ContaPronta, t: number): { valor: number; /** O passo que ja entrou no numero. */ no: number; mudou: number; parcela: { passo: number; entra: number } | null } {
  let valor = c.passos[0]!.para
  let mudou = -1
  let no = 0
  let parcela: { passo: number; entra: number } | null = null
  c.passos.forEach((p, i) => {
    if (i === 0 || t < p.em) return
    // Parcela seguida de outra entra mais cedo: nunca duas embaixo ao mesmo tempo.
    const seguinte = c.passos[i + 1]?.em ?? Infinity
    const parada = p.sinal === '' ? 0 : Math.max(0.15, Math.min(PARADA_SEC, seguinte - p.em - ENTRANDO_SEC - 0.1))
    const bate = p.em + parada + (p.sinal === '' ? 0 : ENTRANDO_SEC)
    if (t < bate) {
      valor = p.de
      parcela = { passo: i, entra: Math.min(1, Math.max(0, (t - p.em - parada) / ENTRANDO_SEC)) }
      return
    }
    parcela = null
    const k = Math.min(1, (t - bate) / CONTANDO_SEC)
    valor = p.de + (p.para - p.de) * (1 - (1 - k) ** 3)
    mudou = bate
    no = i
  })
  return { valor, no, mudou, parcela }
}

// ------------------------------------------------------- achar na narracao

interface Palavra {
  text: string
  start: number
  end: number
}
const simples = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9%.,]/g, '').replace(/[.,]+$/, '')
const nua = (t: string): string => simples(t).replace(/[^a-z0-9]/g, '')
const MIUDAS = new Set(['a', 'o', 'as', 'os', 'e', 'de', 'do', 'da', 'dos', 'das', 'um', 'uma', 'em', 'no', 'na', 'com', 'para', 'por', 'que', 'ele', 'ela'])
const FIM_DE_FRASE = /[.!?…]["”')]*$/

const UNIDADES: Readonly<Record<string, number>> = {
  um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, catorze: 14, quatorze: 14, quinze: 15,
  dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100, cento: 100,
  duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300, quatrocentos: 400, quatrocentas: 400, quinhentos: 500, quinhentas: 500, seiscentos: 600, seiscentas: 600,
  setecentos: 700, setecentas: 700, oitocentos: 800, oitocentas: 800, novecentos: 900, novecentas: 900,
}
const GRANDES: Readonly<Record<string, number>> = { mil: 1e3, milhao: 1e6, milhoes: 1e6, bilhao: 1e9, bilhoes: 1e9 }

export interface NumeroNaFala {
  valor: number
  at: number
  /** O indice da primeira e da ultima palavra. */
  de: number
  ate: number
  porcento: boolean
}

/** Os numeros que ele diz, em algarismos ou por extenso ("cinco mil e duzentos"). "um" sozinho e artigo, nao numero. */
export function numerosDaFala(palavras: readonly Palavra[]): NumeroNaFala[] {
  const saida: NumeroNaFala[] = []
  const valorDe = (p: string): number | null => {
    if (/^\d/.test(p)) return lerNumero(p)?.valor ?? null
    return UNIDADES[p] ?? null
  }
  for (let i = 0; i < palavras.length; i++) {
    let total = 0
    let parcial: number | null = null
    let porcento = false
    let k = i
    let fim = i - 1
    while (k < palavras.length) {
      const p = simples(palavras[k]!.text)
      const v = valorDe(p)
      if (v !== null) {
        // Dois numeros seguidos sem "e" sao dois numeros ("cinco, dez").
        // "cento e vinte e dois" junta; "dez e cinquenta" e "5 e 10" sao dois numeros.
        if (parcial !== null && (nua(palavras[k - 1]!.text) !== 'e' || /^\d/.test(p) || v >= (parcial % 100 === 0 ? 100 : parcial % 10 === 0 && parcial % 100 !== 10 ? 10 : 0))) break
        parcial = (parcial ?? 0) + v
        porcento = p.endsWith('%')
      } else if (GRANDES[p] && (parcial !== null || p === 'mil')) {
        total += (parcial ?? 1) * GRANDES[p]
        parcial = null
      } else if (!(p === 'e' && k > i && fim === k - 1 && k + 1 < palavras.length && (valorDe(simples(palavras[k + 1]!.text)) !== null))) break
      else {
        k++
        continue
      }
      fim = k
      // Virgula ou ponto depois do numero: acabou.
      if (/[,.;:!?…]$/.test(palavras[k]!.text) || porcento) break
      k++
    }
    if (fim < i) continue
    const soArtigo = fim === i && /^uma?$/.test(simples(palavras[i]!.text))
    if (!soArtigo) {
      if (nua(palavras[fim + 1]?.text ?? '') === 'por' && nua(palavras[fim + 2]?.text ?? '') === 'cento') {
        porcento = true
        fim += 2
      }
      saida.push({ valor: total + (parcial ?? 0), at: palavras[i]!.start, de: i, ate: fim, porcento })
    }
    i = fim
  }
  return saida
}

const TIRA = /^(menos|tira|tirar|tirou|tirando|tiram|perde|perder|perdeu|perdem|descont|gast|custa|custou|cai|caiu|pag)/
const POE = /^(mais|ganha|ganhou|ganhar|ganham|soma|somar|some|aumenta|aumentou|sobe|subiu|receb)/
const DA = /^(sobra|sobram|sobrou|sobraram|resta|restam|restou|restaram|fica|ficam|ficou|total)/

/** A conta que ele fala daqui para a frente, ja escrita: "100 anos", "-40", "= 60 anos". */
export function contaDaFala(palavras: readonly Palavra[], de: number, ate = de + 25): string[] {
  const nums = numerosDaFala(palavras).filter((n) => n.at >= de - 0.05 && n.at < ate)
  const saida: string[] = []
  let unidade = ''
  nums.slice(0, INFO_DO_USO.conta.max).forEach((n, i) => {
    let op: Operacao = '+'
    for (let k = n.de - 1; k >= Math.max(0, n.de - 4); k--) {
      if (FIM_DE_FRASE.test(palavras[k]!.text)) break
      const p = nua(palavras[k]!.text)
      if (TIRA.test(p)) op = '-'
      else if (DA.test(p)) op = '='
      else if (!POE.test(p)) continue
      break
    }
    const seguinte = palavras[n.ate + 1]
    const palavra = seguinte && !/[,.;:!?…]$/.test(palavras[n.ate]!.text) ? seguinte.text.replace(/[^\p{L}]/gu, '') : ''
    const nome = palavra.length >= 3 && !MIUDAS.has(nua(palavra)) && !UNIDADES[nua(palavra)] ? palavra : ''
    if (nua(nome) === 'vezes') op = '×'
    if (i === 0) unidade = nua(nome)
    const extra = n.porcento ? '%' : nome && op !== '×' && (i === 0 || nua(nome) !== unidade) ? ` ${nome}` : ''
    saida.push(`${i === 0 ? '' : op === '×' ? 'x' : op === '=' ? '= ' : op}${escreverNumero(n.valor, { casas: Number.isInteger(n.valor) ? 0 : 1, milhar: n.valor >= 10000 })}${extra}`)
  })
  return saida.length >= 2 ? saida : []
}

/** Onde este nome e dito, daqui para a frente. O mais cedo entre os que batem melhor. */
function acharNome(nome: string, palavras: readonly Palavra[], ditas: readonly string[], de: number, ate: number): number | null {
  const quer = nome.split(/\s+/).map(nua).filter((t) => t && !MIUDAS.has(t))
  if (quer.length === 0) return null
  let melhor: { t: number; nota: number } | null = null
  palavras.forEach((p, i) => {
    if (p.start < de || p.start >= ate || !quer.includes(ditas[i]!)) return
    const janela = ditas.slice(i, i + quer.length + 3)
    const onde = quer.map((q) => janela.indexOf(q)).filter((k) => k >= 0)
    // Juntas valem mais: em "mais rapido e mais forte", o "mais forte" e o segundo "mais".
    const nota = onde.length / quer.length - 0.02 * Math.max(...onde)
    if (nota >= 0.45 && nota > (melhor?.nota ?? 0) + 1e-9) melhor = { t: p.start, nota }
  })
  return (melhor as { t: number } | null)?.t ?? null
}

/** Quando cada item e dito, a partir de `de`. null = ele nao diz. Na conta, cada numero vem depois do anterior. */
export function acharItens(uso: UsoDaPagina, nomes: readonly string[], palavras: readonly Palavra[], de: number, alcance = 45): (number | null)[] {
  const ditas = palavras.map((p) => nua(p.text))
  if (uso !== 'conta') return nomes.map((n) => acharNome(n, palavras, ditas, de - 0.05, de + alcance))
  const nums = numerosDaFala(palavras)
  let desde = de - 0.05
  return nomes.map((nome) => {
    const n = lerNumero(nome)
    if (!n) return null
    const achado = nums.find((x) => x.at >= desde && x.at < de + alcance && Math.abs(x.valor - n.valor) < 1e-6)
    if (achado) desde = achado.at + 0.05
    return achado?.at ?? null
  })
}

/** Quanto tempo a pagina precisa para assentar antes do primeiro item, e para se ler o ultimo. */
const ANTES_SEC = 0.55
const DEPOIS_SEC = 1.7
const ENTRE_SEC = 0.8
export const MAIOR_PAGINA_SEC = 30

export interface TempoDaPagina {
  at: number
  dur: number
  /** De cada item, em segundos do clipe. */
  ems: number[]
}

/**
 * O clipe inteiro: entra na agulha (ou na frase em que ele comeca a falar disso,
 * quando e bem mais adiante), cada item na hora em que e dito, e sai num corte ou
 * no fim da frase do ultimo.
 */
export function tempoDaPagina(p: { uso: UsoDaPagina; achados: readonly (number | null)[]; agulha: number; palavras: readonly Palavra[]; cortes: readonly number[]; fimDoVideo: number; /** As outras artes de tela cheia: a pagina nao entra por cima delas. */ cheias?: readonly { de: number; ate: number }[] }): TempoDaPagina {
  const { achados, palavras, cortes, fimDoVideo, cheias = [] } = p
  const ditos = achados.filter((a): a is number => a !== null)
  const inicioDaFrase = (t: number): number => {
    let k = palavras.findLastIndex((x) => x.start <= t + 0.01)
    if (k < 0) return t
    while (k > 0 && !FIM_DE_FRASE.test(palavras[k - 1]!.text)) k--
    return palavras[k]!.start
  }
  let at = p.agulha
  const primeiro = ditos.length > 0 ? Math.min(...ditos) : null
  if (primeiro !== null) {
    if (primeiro - at > 5) at = Math.max(at, primeiro - 3, Math.min(primeiro - ANTES_SEC, inicioDaFrase(primeiro)))
    // Dito logo de cara: a pagina entra um pouco antes, para o item nao nascer junto com ela.
    else if (primeiro - at < ANTES_SEC) at = Math.max(0, primeiro - ANTES_SEC)
  }
  const perto = cortes.filter((c) => Math.abs(c - at) <= 0.35 && (primeiro === null || c <= primeiro - 0.3)).sort((a, b) => Math.abs(a - at) - Math.abs(b - at))[0]
  if (perto !== undefined) at = perto
  // Encostada na arte de antes, ela espera essa acabar (e nunca engole o primeiro item).
  const antes = Math.max(-1, ...cheias.filter((c) => c.de < at + 0.01 && c.ate > at && c.ate <= (primeiro ?? at + 1) + 0.25).map((c) => c.ate))
  if (antes > at) at = antes
  at = Math.min(at, Math.max(0, fimDoVideo - 1))
  // O que ele nao diz entra logo depois do anterior, sem empurrar os que ele diz.
  // Nenhum e dito e ja vem outra arte: eles entram mais juntos, para a pagina acabar antes dela.
  const proxima = Math.min(...cheias.filter((c) => c.de > at + 0.5).map((c) => c.de))
  const cabe = (proxima - at - ANTES_SEC - 1) / Math.max(1, achados.length - 1)
  const entre = primeiro === null && cabe >= 0.45 ? Math.min(ENTRE_SEC, cabe) : ENTRE_SEC
  let ultimo = ANTES_SEC - entre
  const ems = achados.map((a) => {
    const em = a !== null ? Math.max(0.1, a - at) : Math.min(MAIOR_PAGINA_SEC - 1, ultimo + entre)
    ultimo = Math.max(ultimo, em)
    return em
  })
  const fimDosItens = at + Math.max(0, ...ems)
  let fim = fimDosItens + (p.uso === 'conta' ? DEPOIS_SEC + PARADA_SEC : DEPOIS_SEC)
  const k = palavras.findIndex((x) => x.end > fimDosItens + 0.05 && FIM_DE_FRASE.test(x.text))
  if (k >= 0 && palavras[k]!.end > fim && palavras[k]!.end - fimDosItens <= 4) fim = palavras[k]!.end
  const corte = cortes.filter((c) => c > fimDosItens + 1.2 && Math.abs(c - fim) <= 1).sort((a, b) => Math.abs(a - fim) - Math.abs(b - fim))[0]
  if (corte !== undefined) fim = corte
  const depois = cheias.filter((c) => c.de > fimDosItens + 0.8).map((c) => c.de)
  fim = Math.min(fim, fimDoVideo, at + MAIOR_PAGINA_SEC, ...depois)
  return { at, dur: Math.max(0.8, fim - at), ems }
}
