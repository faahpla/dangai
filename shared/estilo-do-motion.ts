import { z } from 'zod'
import { caixaDoAnime, caixaDoRosto, ehDividido, type LugarDoRosto, type RostoDoProjeto } from './rosto'

/**
 * (15/12) O MOTION SEM CARA DE TEMPLATE: "quero que nao tenha tanta cara de
 * template, tenta ver o que e possivel fazer para isso nao acontecer."
 *
 * O que denunciava: todo motion centralizado, entrando sempre do mesmo jeito,
 * na mesma letra, num tempo que nao tem a ver com o que ele diz. Aqui ficam as
 * escolhas que faltavam, e a conta delas:
 *
 * - a COMPOSICAO (centro, encostado num lado, ou solta: palavra grande, palavra
 *   pequena, linha fora do lugar);
 * - a ENTRADA de cada palavra;
 * - o ACABAMENTO da letra (limpa, impressa, contornada, recortada em papel);
 * - a MARCA da palavra de destaque (cor, marca-texto, risco e circulo a mao);
 * - o FUNDO (escurecer, linhas de acao, reticula de manga);
 * - os PASSOS: animar de 2 em 2 ou de 3 em 3 quadros, como o anime e desenhado;
 * - a SEMENTE: as irregularidades. Outra semente, outro desenho;
 * - NA FALA: cada palavra entra quando ele a diz.
 *
 * So conta, sem React: o preview e os pedacos paralelos do render veem o mesmo.
 */

export const COMPOSICOES = ['centro', 'esquerda', 'direita', 'solta'] as const
export const ENTRADAS = ['modelo', 'impacto', 'corte', 'maquina', 'varrer', 'foco'] as const
export const ACABAMENTOS = ['limpo', 'impresso', 'contorno', 'papel'] as const
export const MARCAS = ['cor', 'marca-texto', 'risco', 'circulo'] as const
export const FUNDOS = ['escuro', 'linhas', 'reticula'] as const

export const camposDoEstilo = {
  composicao: z.enum(COMPOSICOES).catch('centro').default('centro'),
  entrada: z.enum(ENTRADAS).catch('modelo').default('modelo'),
  acabamento: z.enum(ACABAMENTOS).catch('limpo').default('limpo'),
  marca: z.enum(MARCAS).catch('cor').default('cor'),
  fundo: z.enum(FUNDOS).catch('escuro').default('escuro'),
  /** Quantos quadros cada desenho fica parado: 1 = liso, 2 e 3 = como anime. */
  passos: z.number().int().min(1).max(4).default(1),
  /** As irregularidades. 0 = nenhuma (o desenho reto de antes). */
  semente: z.number().int().min(0).default(0),
  /** Cada palavra entra quando ele a diz (so onde o texto bate com a fala). */
  naFala: z.boolean().default(false),
  /** A largura que o motion pode usar, em fracao da tela: menor ao lado do rosto. */
  largura: z.number().min(0.25).max(1).default(1),
}
const estiloSchema = z.object(camposDoEstilo)
export type EstiloDoMotion = z.infer<typeof estiloSchema>
type Letra = { fonte: string; negrito: boolean; italico: boolean; maiusculas: boolean }

export type Composicao = (typeof COMPOSICOES)[number]
export type Entrada = (typeof ENTRADAS)[number]

export const NOMES_DO_ESTILO = {
  composicao: {
    centro: { nome: 'Centro', dica: 'Tudo alinhado no meio' },
    esquerda: { nome: 'Esquerda', dica: 'Encostado na esquerda, como página de revista' },
    direita: { nome: 'Direita', dica: 'Encostado na direita' },
    solta: { nome: 'Solta', dica: 'A palavra de destaque fica grande, as de ligação ficam pequenas e as linhas saem do lugar' },
  },
  entrada: {
    modelo: { nome: 'Do modelo', dica: 'O movimento próprio de cada cena' },
    impacto: { nome: 'Impacto', dica: 'Cada palavra cai na tela e o quadro treme' },
    corte: { nome: 'Corte seco', dica: 'Cada palavra aparece de uma vez' },
    maquina: { nome: 'Máquina', dica: 'Letra por letra, como máquina de escrever' },
    varrer: { nome: 'Varrer', dica: 'Aparece da esquerda para a direita' },
    foco: { nome: 'Foco', dica: 'Sai do desfoque, devagar' },
  },
  acabamento: {
    limpo: { nome: 'Limpa', dica: 'A letra lisa' },
    impresso: { nome: 'Impressa', dica: 'Borda irregular e falhas de tinta, como carimbo' },
    contorno: { nome: 'Contorno', dica: 'Borda grossa em volta, como título de mangá' },
    papel: { nome: 'Recorte', dica: 'Cada palavra num pedaço de papel cortado' },
  },
  marca: {
    cor: { nome: 'Só a cor', dica: 'A palavra *entre asteriscos* muda de cor' },
    'marca-texto': { nome: 'Marca-texto', dica: 'Uma passada de caneta por trás da palavra' },
    risco: { nome: 'Sublinhado', dica: 'Um risco feito à mão embaixo da palavra' },
    circulo: { nome: 'Círculo', dica: 'Um círculo feito à mão em volta da palavra' },
  },
  fundo: {
    escuro: { nome: 'Escurecer', dica: 'O vídeo atrás escurece' },
    linhas: { nome: 'Linhas de ação', dica: 'As linhas de impacto do mangá, apontando para o texto' },
    reticula: { nome: 'Retícula', dica: 'Os pontinhos de impressão do mangá' },
  },
} as const

export interface EstiloPronto {
  id: string
  nome: string
  dica: string
  estilo: Pick<EstiloDoMotion, 'composicao' | 'entrada' | 'acabamento' | 'marca' | 'fundo' | 'passos'> & Letra
}

/** Os estilos prontos: um clique muda a letra, a entrada e o desenho juntos. As fontes vem com o Windows. */
export const ESTILOS: readonly EstiloPronto[] = [
  {
    id: 'limpo', nome: 'Limpo', dica: 'Liso e centralizado, com rastro de movimento',
    estilo: { composicao: 'centro', entrada: 'modelo', acabamento: 'limpo', marca: 'cor', fundo: 'escuro', passos: 1, fonte: '', negrito: true, italico: false, maiusculas: false },
  },
  {
    id: 'manga', nome: 'Mangá', dica: 'Letra contornada que cai com impacto, linhas de ação e movimento de anime',
    estilo: { composicao: 'solta', entrada: 'impacto', acabamento: 'contorno', marca: 'cor', fundo: 'linhas', passos: 2, fonte: '', negrito: true, italico: true, maiusculas: true },
  },
  {
    id: 'recorte', nome: 'Recorte', dica: 'Pedaços de papel colados na tela, um por palavra',
    estilo: { composicao: 'solta', entrada: 'corte', acabamento: 'papel', marca: 'cor', fundo: 'reticula', passos: 3, fonte: 'pc:Arial Black', negrito: false, italico: false, maiusculas: true },
  },
  {
    id: 'impresso', nome: 'Impresso', dica: 'Tinta falhada, palavras de tamanhos diferentes, corte seco',
    estilo: { composicao: 'solta', entrada: 'corte', acabamento: 'impresso', marca: 'cor', fundo: 'escuro', passos: 2, fonte: 'pc:Impact', negrito: false, italico: false, maiusculas: true },
  },
  {
    id: 'revista', nome: 'Revista', dica: 'Letra com serifa na esquerda e um sublinhado feito à mão',
    estilo: { composicao: 'esquerda', entrada: 'foco', acabamento: 'limpo', marca: 'risco', fundo: 'escuro', passos: 1, fonte: 'pc:Georgia', negrito: false, italico: false, maiusculas: false },
  },
  {
    id: 'anotado', nome: 'Anotado', dica: 'Como quem marca um texto com caneta',
    estilo: { composicao: 'esquerda', entrada: 'varrer', acabamento: 'limpo', marca: 'marca-texto', fundo: 'escuro', passos: 1, fonte: '', negrito: true, italico: false, maiusculas: false },
  },
  {
    id: 'dossie', nome: 'Dossiê', dica: 'Máquina de escrever, com falhas de tinta',
    estilo: { composicao: 'esquerda', entrada: 'maquina', acabamento: 'impresso', marca: 'circulo', fundo: 'escuro', passos: 2, fonte: 'pc:Courier New', negrito: true, italico: false, maiusculas: false },
  },
]

// --------------------------------------------------------------- o sorteio

/** Um sorteio que da sempre a mesma sequencia para a mesma semente. */
export function sorteio(semente: number, sal = 0): () => number {
  let h = (Math.imul(semente + 1, 2654435761) ^ Math.imul(sal + 1, 1597334677)) | 0
  return () => {
    h = (h + 0x6d2b79f5) | 0
    let t = Math.imul(h ^ (h >>> 15), 1 | h)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Uma semente nova (nunca 0, que e "sem irregularidade"). */
export const novaSemente = (): number => 1 + Math.floor(Math.random() * 99_998)

/**
 * OUTRO JEITO: um estilo pronto que os motions vizinhos nao usaram. Quatro
 * motions seguidos com a mesma entrada e o que mais entrega um modelo pronto.
 */
export function outroEstilo(usados: readonly string[], acaso: number): EstiloPronto {
  const recentes = usados.slice(-3)
  const livres = ESTILOS.filter((e) => !recentes.includes(e.id))
  const lista = livres.length > 0 ? livres : ESTILOS
  return lista[Math.min(lista.length - 1, Math.floor(acaso * lista.length))]!
}

/** Qual estilo pronto este motion usa, ou null se ele misturou por conta propria. */
export function estiloDe(m: EstiloPronto['estilo']): string | null {
  return ESTILOS.find((e) => (Object.keys(e.estilo) as (keyof EstiloPronto['estilo'])[]).every((c) => e.estilo[c] === m[c]))?.id ?? null
}

// ------------------------------------------------------------- a composicao

/** As palavras de ligacao: pequenas na composicao solta. */
const LIGACAO = new Set(
  'a o e as os um uma de da do das dos em na no nas nos por pelo pela para pra com sem que se ao aos ou é seu sua mas nem já'.split(' '),
)
const pura = (t: string): string =>
  t
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]/gu, '')

export interface LinhaSolta {
  /** Os indices das palavras, na ordem do texto. */
  palavras: number[]
  /** Multiplica o corpo. */
  tamanho: number
  /** Deslocamento da linha, em fracao da largura util (-0,5 a 0,5). */
  fora: number
}

/**
 * A COMPOSICAO SOLTA: as palavras viram linhas de tamanhos diferentes. A de
 * destaque ganha a linha dela, grande; as de ligacao ficam juntas, pequenas; o
 * resto, medio. Cada linha sai um pouco do lugar, pelo sorteio.
 */
export function linhasSoltas(palavras: readonly { texto: string; destaque: boolean }[], semente: number): LinhaSolta[] {
  const r = sorteio(semente, 7)
  const peso = (p: { texto: string; destaque: boolean }): 'grande' | 'media' | 'pequena' => {
    if (p.destaque) return 'grande'
    const t = p.texto.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
    return LIGACAO.has(t) ? 'pequena' : 'media'
  }
  const linhas: { palavras: number[]; peso: ReturnType<typeof peso>; letras: number }[] = []
  // Sem nenhuma palavra de destaque, a mais comprida manda.
  const temDestaque = palavras.some((p) => p.destaque)
  const maior = palavras.reduce((m, p, i) => (p.texto.length > (palavras[m]?.texto.length ?? 0) ? i : m), 0)
  palavras.forEach((p, i) => {
    const q = !temDestaque && i === maior && palavras.length > 1 ? 'grande' : peso(p)
    const ultima = linhas.at(-1)
    const cabe = q === 'grande' ? 11 : q === 'media' ? 14 : 18
    if (ultima && ultima.peso === q && ultima.letras + 1 + p.texto.length <= cabe) {
      ultima.palavras.push(i)
      ultima.letras += 1 + p.texto.length
    } else linhas.push({ palavras: [i], peso: q, letras: p.texto.length })
  })
  let lado = r() < 0.5 ? -1 : 1
  return linhas.map((l) => {
    const fora = semente === 0 || linhas.length < 2 ? 0 : lado * (0.03 + r() * 0.11)
    lado = -lado
    return { palavras: l.palavras, tamanho: l.peso === 'grande' ? 1.3 : l.peso === 'media' ? 0.82 : 0.5, fora }
  })
}

// ---------------------------------------------------------------- na fala

export interface PalavraDita {
  text: string
  start: number
}

/** A palavra entra um tico antes da voz: junto, parece atrasada. */
const ANTES_DA_VOZ_SEC = 0.07

/**
 * QUANDO ELE DIZ CADA PALAVRA, em segundos do clipe. Casa o texto do motion com
 * a fala daquele trecho (a maior sequencia em comum: ele pode escrever menos do
 * que diz) e preenche o que nao casou entre as vizinhas. null = o texto nao e o
 * que ele esta dizendo ali, e a entrada volta a ser a do modelo.
 */
export function temposDaFala(texto: readonly string[], fala: readonly PalavraDita[], at: number, dur: number): number[] | null {
  const alvo = texto.map(pura)
  const n = alvo.length
  const janela = fala.filter((p) => p.start >= at - 0.35 && p.start < at + dur - 0.15).map((p) => ({ t: pura(p.text), s: p.start }))
  if (n === 0 || janela.length === 0) return null
  const m = janela.length
  const c = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1))
  const bate = (i: number, j: number): boolean => alvo[i] !== '' && alvo[i] === janela[j]!.t
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) c[i]![j] = bate(i, j) ? 1 + c[i + 1]![j + 1]! : Math.max(c[i + 1]![j]!, c[i]![j + 1]!)
  const contaveis = alvo.filter((x) => x !== '').length
  if (contaveis === 0 || c[0]![0]! / contaveis < 0.5) return null
  const tempos: (number | null)[] = new Array<number | null>(n).fill(null)
  for (let i = 0, j = 0; i < n && j < m; ) {
    if (bate(i, j) && c[i]![j] === 1 + c[i + 1]![j + 1]!) tempos[i++] = Math.max(0, janela[j++]!.s - at - ANTES_DA_VOZ_SEC)
    else if (c[i + 1]![j]! >= c[i]![j + 1]!) i++
    else j++
  }
  return preencher(tempos)
}

/** As que nao casaram: repartidas entre as vizinhas que casaram. */
function preencher(t: readonly (number | null)[]): number[] {
  return t.map((v, i) => {
    if (v !== null) return v
    let a = i - 1
    while (a >= 0 && t[a] === null) a--
    let b = i + 1
    while (b < t.length && t[b] === null) b++
    const va = a >= 0 ? t[a]! : null
    const vb = b < t.length ? t[b]! : null
    if (va !== null && vb !== null) return va + ((vb - va) * (i - a)) / (b - a)
    return va !== null ? va + 0.12 * (i - a) : Math.max(0, vb! - 0.12 * (b - i))
  })
}

// ------------------------------------------------------------ com o rosto

/**
 * LONGE DO ROSTO DELE. Onde um motion nasce quando ele esta na tela: abaixo do
 * queixo quando e so ele, na emenda quando a tela divide e o texto e curto, na
 * parte do anime quando o texto e grande. `x` e `y` em % a partir do centro.
 * `rostoLimpo`: linhas de acao e reticula passariam por cima dele; so escurece.
 */
export function lugarLongeDoRosto(
  modelo: string,
  lugar: LugarDoRosto,
  rosto: Pick<RostoDoProjeto, 'divisao' | 'janela'>,
  deitado: boolean,
  padrao: { x: number; y: number },
): { x: number; y: number; largura: number; composicao?: Composicao; tamanho?: number; rostoLimpo?: true } {
  // O capitulo e um painel: cobre tudo, ele tambem.
  if (lugar === 'nenhum' || modelo === 'capitulo') return { ...padrao, largura: 1 }
  return { ...foraDoRosto(modelo, lugar, rosto, deitado, padrao), ...(lugar === 'janela' ? {} : { rostoLimpo: true as const }) }
}

function foraDoRosto(
  modelo: string,
  lugar: LugarDoRosto,
  rosto: Pick<RostoDoProjeto, 'divisao' | 'janela'>,
  deitado: boolean,
  padrao: { x: number; y: number },
): { x: number; y: number; largura: number; composicao?: Composicao; tamanho?: number } {
  const curto = modelo === 'titulo' || modelo === 'ficha' || modelo === 'lugar' || modelo === 'numero'
  const meio = (inicio: number, tamanho: number): number => Math.round((inicio + tamanho / 2 - 0.5) * 1000) / 10
  if (lugar === 'cheio') {
    // Deitado, o pe da tela e baixo: numa linha so, e menor.
    if (curto) return deitado ? { x: 0, y: 28, largura: 1, composicao: 'centro', tamanho: 0.72 } : { x: 0, y: 24, largura: 1 }
    // Texto grande: no horizontal, ao lado dele; em pe, do peito para baixo.
    return deitado ? { x: -26, y: 0, largura: 0.46, composicao: 'esquerda' } : { x: 0, y: 26, largura: 1 }
  }
  if (lugar === 'janela') {
    const j = caixaDoRosto('janela', 'janela', rosto, deitado ? 16 / 9 : 9 / 16)
    const embaixo = j.y + j.h / 2 > 0.5
    return { x: 0, y: embaixo ? Math.min(padrao.y, -14) : Math.max(padrao.y, 14), largura: 1 }
  }
  const a = caixaDoAnime(lugar, lugar, rosto)
  if (lugar === 'esquerda' || lugar === 'direita') return { x: meio(a.x, a.w), y: 0, largura: Math.max(0.25, a.w) }
  if (curto && ehDividido(lugar)) return { x: 0, y: lugar === 'cima' ? meio(rosto.divisao, 0) : meio(1 - rosto.divisao, 0), largura: 1 }
  return { x: 0, y: meio(a.y, a.h), largura: 1 }
}

// ---------------------------------------------------------------- as cores

const rgb = (hex: string): [number, number, number] => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]

/** Preto ou branco: o que se le em cima desta cor. */
export function corDeCima(hex: string): string {
  const [r, g, b] = rgb(hex)
  return 0.299 * r + 0.587 * g + 0.114 * b > 150 ? '#111114' : '#ffffff'
}

/**
 * A COR DA CENA: a cor mais viva da imagem, acertada para se ler por cima do
 * video. Cinza e marrom nao contam; cena sem cor nenhuma devolve null.
 */
export function corVivaDa(pixels: ArrayLike<number>): string | null {
  const CAIXAS = 24
  const soma = Array.from({ length: CAIXAS }, () => ({ peso: 0, x: 0, y: 0, s: 0 }))
  let total = 0
  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const r = pixels[i]! / 255
    const g = pixels[i + 1]! / 255
    const b = pixels[i + 2]! / 255
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    const d = max - min
    total++
    if (max < 0.2 || d / max < 0.35) continue
    const h = (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) / 6
    const s = d / max
    // Pele e madeira moram no laranja apagado: so contam se forem vivas de verdade.
    const pele = h > 0.02 && h < 0.13 && s < 0.6 ? 0.15 : 1
    const peso = s * s * max * pele
    const c = soma[Math.min(CAIXAS - 1, Math.floor(h * CAIXAS))]!
    c.peso += peso
    c.x += Math.cos(h * 2 * Math.PI) * peso
    c.y += Math.sin(h * 2 * Math.PI) * peso
    c.s += s * peso
  }
  const melhor = soma.reduce((a, b) => (b.peso > a.peso ? b : a))
  if (total === 0 || melhor.peso / total < 0.004) return null
  const h = (Math.atan2(melhor.y, melhor.x) / (2 * Math.PI) + 1) % 1
  const s = Math.min(0.95, Math.max(0.72, melhor.s / melhor.peso))
  // Azul e roxo sao escuros para o olho: sobem mais.
  const l = h > 0.55 && h < 0.85 ? 0.7 : 0.58
  const f = (n: number): string => {
    const k = (n + h * 12) % 12
    const v = l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(v * 255).toString(16).padStart(2, '0')
  }
  return `#${f(0)}${f(8)}${f(4)}`
}

// ------------------------------------------------------ os tracos feitos a mao

/** O risco embaixo da palavra, numa caixa 100x20: vai, e as vezes volta. */
export function riscoAMao(semente: number): string {
  const r = sorteio(semente, 31)
  const j = (n: number): number => (r() - 0.5) * n
  const ida = `M ${(1 + r() * 3).toFixed(1)} ${(8 + j(5)).toFixed(1)} C 30 ${(5 + j(5)).toFixed(1)}, 66 ${(7 + j(6)).toFixed(1)}, ${(97 + j(3)).toFixed(1)} ${(6 + j(5)).toFixed(1)}`
  return r() < 0.55 ? ida : `${ida} C 80 ${(11 + j(3)).toFixed(1)}, 46 ${(12 + j(3)).toFixed(1)}, ${(22 + r() * 24).toFixed(1)} ${(14 + j(4)).toFixed(1)}`
}

/** Em que ponto da volta a mao comeca o circulo (radianos, 0 = direita, no sentido do relogio). */
export const inicioDoCirculo = (semente: number): number => -2.2 + (sorteio(semente, 36)() - 0.5) * 0.8

/** O circulo em volta, numa caixa 100x100: passa do ponto em que comecou. */
export function circuloAMao(semente: number): string {
  const r = sorteio(semente, 37)
  const inicio = inicioDoCirculo(semente)
  const volta = 2 * Math.PI + 0.35 + r() * 0.45
  const N = 72
  const torto = r() * 0.3
  let d = ''
  for (let i = 0; i <= N; i++) {
    const t = i / N
    const a = inicio + volta * t
    const raio = 46 + (t - 0.5) * 5 + Math.sin(a * 2 + torto) * 1.6
    d += `${i === 0 ? 'M' : 'L'} ${(50 + Math.cos(a) * raio).toFixed(1)} ${(50 + Math.sin(a) * raio).toFixed(1)} `
  }
  return d.trim()
}

/** A passada do marca-texto, numa caixa 100x100, com as pontas tortas. */
export function passadaAMao(semente: number): string {
  const r = sorteio(semente, 41)
  const v = (base: number, n: number): string => (base + (r() - 0.5) * n).toFixed(1)
  return `M ${v(1, 3)} ${v(14, 14)} L ${v(35, 10)} ${v(9, 8)} L ${v(70, 10)} ${v(7, 8)} L ${v(99, 3)} ${v(11, 14)} L ${v(98, 4)} ${v(88, 14)} L ${v(62, 10)} ${v(93, 8)} L ${v(28, 10)} ${v(91, 8)} L ${v(2, 4)} ${v(92, 12)} Z`
}

/** O contorno do pedaco de papel, para o clip-path: cortado a tesoura, nunca reto. */
export function papelCortado(semente: number, sal: number): string {
  const r = sorteio(semente, 100 + sal)
  const p: string[] = []
  const borda = (de: [number, number], ate: [number, number], n: number): void => {
    for (let i = 0; i < n; i++) {
      const t = i / n
      const x = de[0] + (ate[0] - de[0]) * t
      const y = de[1] + (ate[1] - de[1]) * t
      const dentro = r()
      const deitada = de[1] === ate[1]
      p.push(
        `${(deitada ? x : x + (de[0] > 50 ? -1 : 1) * dentro * 3).toFixed(1)}% ${(deitada ? y + (de[1] > 50 ? -1 : 1) * dentro * 8 : y).toFixed(1)}%`,
      )
    }
  }
  borda([0, 0], [100, 0], 4)
  borda([100, 0], [100, 100], 2)
  borda([100, 100], [0, 100], 4)
  borda([0, 100], [0, 0], 2)
  return `polygon(${p.join(', ')})`
}

/**
 * AS LINHAS DE ACAO: riscos finos que apontam para o texto, vindos de fora da
 * tela. Num so caminho, em px do quadro.
 */
export function linhasDeAcao(semente: number, W: number, H: number, cx: number, cy: number): string {
  const r = sorteio(semente, 53)
  const longe = Math.hypot(W, H)
  const N = 84
  let d = ''
  for (let i = 0; i < N; i++) {
    const a = ((i + (r() - 0.5) * 0.9) / N) * 2 * Math.PI
    const cos = Math.cos(a)
    const sin = Math.sin(a)
    // Ate onde a linha entra: uma elipse em volta do texto, com ponta irregular.
    const dentro = (0.36 + r() * 0.24) / Math.hypot(cos / W, sin / H)
    const grossa = (0.0025 + r() * r() * 0.013) * longe
    const bx = cx + cos * longe
    const by = cy + sin * longe
    d += `M${(cx + cos * dentro).toFixed(1)} ${(cy + sin * dentro).toFixed(1)}L${(bx - sin * grossa).toFixed(1)} ${(by + cos * grossa).toFixed(1)}L${(bx + sin * grossa).toFixed(1)} ${(by - cos * grossa).toFixed(1)}Z`
  }
  return d
}

/** A RETICULA: pontos que crescem para longe do texto. Num so caminho. */
export function reticulaDeManga(W: number, H: number, cx: number, cy: number): string {
  const passo = Math.min(W, H) / 26
  let d = ''
  for (let l = 0, y = 0; y < H + passo; l++, y = (l * passo) / Math.SQRT2)
    for (let x = l % 2 ? passo / 2 : 0; x < W + passo; x += passo) {
      const longe = Math.hypot((x - cx) / W, (y - cy) / H)
      const raio = passo * 0.52 * Math.min(1, Math.max(0, (longe - 0.22) / 0.62))
      if (raio < 0.8) continue
      const q = raio.toFixed(1)
      d += `M${(x - raio).toFixed(1)} ${y.toFixed(1)}a${q} ${q} 0 1 0 ${(raio * 2).toFixed(1)} 0a${q} ${q} 0 1 0 -${(raio * 2).toFixed(1)} 0`
    }
  return d
}
