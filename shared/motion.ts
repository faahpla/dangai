import { z } from 'zod'
import { imagemDoAnimeSchema, MODELOS_DE_ANIME } from './anime'
import { MODELOS_CLEAN } from './clean'
import { camposDoEstilo, temposDaFala, type PalavraDita } from './estilo-do-motion'
import { QUADROS_DO_ALERTA, quadrosDoAlerta } from './spoiler'

/**
 * (2.24) AS CENAS DE MOTION: "coisas de motion de qualidade, sem cara de IA".
 *
 * Um clipe da faixa de video (tipo 'motion') com um MODELO pronto -- ficha do
 * personagem, titulo, numero que roda, citacao, versus... -- e so o texto, a
 * letra e as cores para ele trocar. Como o texto livre, herda posicao,
 * tamanho, quadros-chave, fades e transicoes do clipe.
 *
 * Aqui mora a conta pura (o tempo de cada peca, sem React): o preview, o
 * render em pedacos paralelos e o teste veem o mesmo numero no mesmo quadro.
 *
 * O jeito dos movimentos, que e o que separa isto de um fade de modelo pronto:
 * - a entrada arranca rapido e assenta devagar (expo), e a saida faz o
 *   contrario, na metade do tempo;
 * - as pecas entram uma DEPOIS da outra, e nao todas juntas;
 * - o que corre deixa rastro (o borrao do obturador), medido pela velocidade.
 */

export const MODELOS_DE_MOTION = [
  'ficha',
  'titulo',
  'numero',
  'citacao',
  'versus',
  'lugar',
  'ranking',
  'lista',
  'capitulo',
  // (2.25) A cena vira desenho junto com a letra (shared/anime.ts).
  ...MODELOS_DE_ANIME,
  // (2.26) O dia a dia: a cena abre espaco para o texto, e continua tocando (shared/clean.ts).
  ...MODELOS_CLEAN,
  // (2.31) O quadro da lista: os itens moram no projeto (shared/quadro.ts), e nao aparece na galeria.
  'quadro',
  // (2.31) A pagina de explicacao: tudo dela mora no clipe (shared/pagina.ts), e tambem nao aparece na galeria.
  'pagina',
  // (2.32) O alerta de spoiler (shared/spoiler.ts): o video vira manga. Tem botao proprio.
  'spoiler',
] as const
export type ModeloDeMotion = (typeof MODELOS_DE_MOTION)[number]
/** Estes nascem de um botao proprio, com o que so eles tem: ninguem vira um deles trocando de modelo. */
const COM_BOTAO_PROPRIO: ReadonlySet<ModeloDeMotion> = new Set<ModeloDeMotion>(['quadro', 'pagina', 'spoiler'])
export const temBotaoProprio = (m: ModeloDeMotion): boolean => COM_BOTAO_PROPRIO.has(m)

const corHex = z.string().regex(/^#[0-9a-fA-F]{6}$/)

export const motionDoClipeSchema = z.object({
  modelo: z.enum(MODELOS_DE_MOTION).catch('titulo').default('titulo'),
  /** O texto principal. *Entre asteriscos* sai na cor de destaque. */
  titulo: z.string().max(400).default('Título'),
  /** A segunda linha: o cargo, a legenda do numero, o autor, o outro lado do versus... */
  apoio: z.string().max(1000).default(''),
  /** So no ranking: a posicao. */
  extra: z.string().max(40).default(''),
  cor: corHex.default('#ffffff'),
  corDeDestaque: corHex.default('#ffc400'),
  /** So no capitulo: o painel que cobre a tela. */
  corDoFundo: corHex.default('#0c0c0e'),
  /** Nome da fonte, como no texto livre. Vazio = a Inter que vem no app. */
  fonte: z.string().default(''),
  negrito: z.boolean().default(true),
  italico: z.boolean().default(false),
  maiusculas: z.boolean().default(false),
  /** Multiplica o tamanho do modelo. */
  tamanho: z.number().min(0.3).max(3).default(1),
  /** Quanto o video atras escurece, para o texto ler bem. */
  escurecer: z.number().min(0).max(1).default(0.35),
  /** A pressa da entrada: 1 = normal, 2 = o dobro. */
  ritmo: z.number().min(0.4).max(2.5).default(1),
  /** Sair animado (senao, some no corte). */
  sair: z.boolean().default(true),
  // O jeito dele (shared/estilo-do-motion.ts): composicao, entrada, acabamento...
  ...camposDoEstilo,
  /** (2.25) So nas cenas de anime: o nome em katakana (vazio = o app escreve), a segunda cor, e as cenas congeladas. */
  jp: z.string().max(40).default(''),
  kanji: z.string().max(8).default(''),
  /** O quanto chegar perto do rosto, nos cartazes com foto (1 = a conta do desenho). */
  aproximar: z.number().min(0.5).max(2.5).default(1),
  /** Pagina clara ou escura, nos cartazes. null = a de cada modelo. */
  pagina: z.enum(['clara', 'escura']).nullable().catch(null).default(null),
  cor2: corHex.default('#2348e0'),
  imagemA: imagemDoAnimeSchema.nullable().default(null),
  imagemB: imagemDoAnimeSchema.nullable().default(null),
})
export type MotionDoClipe = z.infer<typeof motionDoClipeSchema>

export interface InfoDoModelo {
  nome: string
  dica: string
  /** O que ele escreve em cada campo. `null` = o modelo nao usa o campo. */
  campos: { titulo: string; apoio: string | null; extra: string | null }
  exemplo: Partial<MotionDoClipe>
  /** Com quantos segundos o clipe nasce, e onde no quadro (% do centro). */
  dur: number
  y: { vertical: number; horizontal: number }
}

export const INFO_DO_MODELO: Record<ModeloDeMotion, InfoDoModelo> = {
  ficha: {
    nome: 'Ficha do personagem',
    dica: 'Nome e quem é, com a barra que cresce do lado',
    campos: { titulo: 'Nome', apoio: 'Quem é', extra: null },
    exemplo: { titulo: 'Nome do personagem', apoio: 'Quem ele é na história', escurecer: 0.45 },
    dur: 3.5,
    y: { vertical: 18, horizontal: 26 },
  },
  titulo: {
    nome: 'Título',
    dica: 'As palavras sobem uma a uma, com rastro de movimento',
    campos: { titulo: 'Título', apoio: 'Linha de baixo (opcional)', extra: null },
    exemplo: { titulo: 'O título do *vídeo*', apoio: '' },
    dur: 3,
    y: { vertical: 0, horizontal: 0 },
  },
  numero: {
    nome: 'Número',
    dica: 'Os algarismos rodam até parar no valor, como um contador de verdade',
    campos: { titulo: 'Número', apoio: 'O que ele conta', extra: null },
    exemplo: { titulo: '1.200', apoio: 'capítulos publicados', escurecer: 0.5 },
    dur: 3.5,
    y: { vertical: 0, horizontal: 0 },
  },
  citacao: {
    nome: 'Citação',
    dica: 'Uma fala que aparece no ritmo da leitura, com o autor embaixo',
    campos: { titulo: 'Fala', apoio: 'Quem disse', extra: null },
    exemplo: { titulo: 'A fala do personagem, do jeito que ele *disse*.', apoio: 'Quem disse', escurecer: 0.6 },
    dur: 5,
    y: { vertical: 0, horizontal: 0 },
  },
  versus: {
    nome: 'Versus',
    dica: 'Dois nomes entram de lados opostos e batem no meio',
    campos: { titulo: 'Lado A', apoio: 'Lado B', extra: null },
    exemplo: { titulo: 'Lado A', apoio: 'Lado B', maiusculas: true, escurecer: 0.5 },
    dur: 3,
    y: { vertical: 0, horizontal: 0 },
  },
  lugar: {
    nome: 'Lugar e data',
    dica: 'Discreto, de filme: a linha abre e o nome do lugar aparece',
    campos: { titulo: 'Lugar', apoio: 'Data ou época', extra: null },
    exemplo: { titulo: 'Nome do lugar', apoio: 'Doze anos antes', maiusculas: true, escurecer: 0.4 },
    dur: 3.5,
    y: { vertical: 0, horizontal: 0 },
  },
  ranking: {
    nome: 'Posição da lista',
    dica: 'O número gigante em contorno e o item na frente dele',
    campos: { titulo: 'Item', apoio: 'Detalhe (opcional)', extra: 'Número' },
    exemplo: { titulo: 'Nome do item', apoio: 'Por que ele está aqui', extra: '3', escurecer: 0.5 },
    dur: 3,
    y: { vertical: 0, horizontal: 0 },
  },
  lista: {
    nome: 'Lista',
    dica: 'Um item por linha, entrando um de cada vez',
    campos: { titulo: 'Título', apoio: 'Itens (um por linha)', extra: null },
    exemplo: { titulo: 'O que mudou', apoio: 'Primeiro item\nSegundo item\nTerceiro item', escurecer: 0.6 },
    dur: 5,
    y: { vertical: 0, horizontal: 0 },
  },
  capitulo: {
    nome: 'Capítulo',
    dica: 'Um painel cobre a tela, mostra o título e sai: a virada de assunto',
    campos: { titulo: 'Título', apoio: 'Linha de cima (opcional)', extra: null },
    exemplo: { titulo: 'O *segundo* ato', apoio: 'Parte 2', escurecer: 0 },
    dur: 2.6,
    y: { vertical: 0, horizontal: 0 },
  },
  entrada: {
    nome: 'Entrada do personagem',
    dica: 'Ele salta do fundo, com o nome em japonês gigante atrás e o nome cortado na lâmina na frente',
    campos: { titulo: 'Nome', apoio: 'Quem é (opcional)', extra: null },
    exemplo: { titulo: 'Nome', apoio: 'Quem ele é' },
    dur: 2.8,
    y: { vertical: 0, horizontal: 0 },
  },
  golpe: {
    nome: 'Golpe',
    dica: 'Uma lâmina parte a tela em duas, e o nome do golpe aparece no corte',
    campos: { titulo: 'Nome do golpe', apoio: null, extra: null },
    exemplo: { titulo: 'Nome do golpe', apoio: '' },
    dur: 2.2,
    y: { vertical: 0, horizontal: 0 },
  },
  manga: {
    nome: 'Página de mangá',
    dica: 'A cena vira quadrinhos com retícula, batendo um a um, e ele sai do último',
    campos: { titulo: 'Caixa do narrador', apoio: null, extra: null },
    exemplo: { titulo: 'O que aconteceu ali', apoio: '' },
    dur: 3.2,
    y: { vertical: 0, horizontal: 0 },
  },
  impacto: {
    nome: 'Palavra gigante',
    dica: 'As palavras enchem a tela e batem uma a uma, com a cena em mangá atrás',
    campos: { titulo: 'O que aparece', apoio: null, extra: null },
    exemplo: { titulo: 'Ele *perdeu* tudo', apoio: '' },
    dur: 2.4,
    y: { vertical: 0, horizontal: 0 },
  },
  duelo: {
    nome: 'Duelo',
    dica: 'A tela rasgada por um raio, um personagem de cada lado',
    campos: { titulo: 'Quem está em cima', apoio: 'Quem está embaixo', extra: null },
    exemplo: { titulo: 'Lado A', apoio: 'Lado B' },
    dur: 2.6,
    y: { vertical: 0, horizontal: 0 },
  },
  posto: {
    nome: 'Número da lista',
    dica: 'O número do tamanho da tela com a cena dentro, e o personagem saindo dele',
    campos: { titulo: 'Item', apoio: 'Detalhe (opcional)', extra: 'Número' },
    exemplo: { titulo: 'Nome do item', apoio: '', extra: '3' },
    dur: 2.6,
    y: { vertical: 0, horizontal: 0 },
  },
  episodio: {
    nome: 'Cartão de episódio',
    dica: 'O sol chapado, o personagem dentro dele e o título, como no começo do episódio',
    campos: { titulo: 'Título', apoio: 'Linha de cima (opcional)', extra: null },
    exemplo: { titulo: 'O título da parte', apoio: 'Parte 1' },
    dur: 2.8,
    y: { vertical: 0, horizontal: 0 },
  },
  fala: {
    nome: 'Balão de fala',
    dica: 'O balão de grito do mangá, com a ponta virada para o rosto de quem fala',
    campos: { titulo: 'Fala', apoio: 'Quem disse (opcional)', extra: null },
    exemplo: { titulo: 'Eu não vou desistir!', apoio: '' },
    dur: 2.8,
    y: { vertical: 0, horizontal: 0 },
  },
  cartaz: {
    nome: 'Pôster',
    dica: 'O nome estica pela página inteira, com o personagem na frente dele, e tudo mergulha na cor',
    campos: { titulo: 'Nome', apoio: 'Frase à mão (opcional)', extra: 'Palavra de lado (opcional)' },
    exemplo: { titulo: 'Nome', apoio: '' },
    dur: 3.4,
    y: { vertical: 0, horizontal: 0 },
  },
  perfil: {
    nome: 'Perfil',
    dica: 'Página escura, nome gigante, o personagem em preto e branco e três retratos embaixo',
    campos: { titulo: 'Nome', apoio: 'Quem é (opcional)', extra: 'Linha do alto (opcional)' },
    exemplo: { titulo: 'Nome', apoio: 'Quem ele é na história' },
    dur: 3.8,
    y: { vertical: 0, horizontal: 0 },
  },
  muro: {
    nome: 'Spray na cena',
    dica: 'A cena continua a mesma, e o nome é pintado nela, atrás do personagem',
    campos: { titulo: 'Nome', apoio: 'Escrito no chão (opcional)', extra: null },
    exemplo: { titulo: 'Nome', apoio: '' },
    dur: 3.2,
    y: { vertical: 0, horizontal: 0 },
  },
  olhar: {
    nome: 'Olhar',
    dica: 'Minimalista: a página em branco, uma palavra, e uma fresta com os olhos que se abre',
    campos: { titulo: 'Palavra ou nome', apoio: 'Linha de baixo (opcional)', extra: null },
    exemplo: { titulo: 'Nome', apoio: '' },
    dur: 3.2,
    y: { vertical: 0, horizontal: 0 },
  },
  retrato: {
    nome: 'Retrato',
    dica: 'Minimalista: uma foto na página vazia, com a cabeça dele passando da moldura',
    campos: { titulo: 'Nome', apoio: 'Linha de baixo (opcional)', extra: null },
    exemplo: { titulo: 'Nome', apoio: 'Quem ele é' },
    dur: 3.2,
    y: { vertical: 0, horizontal: 0 },
  },
  nome: {
    nome: 'Nome por trás',
    dica: 'A cena encolhe um pouco e o nome sobe de trás dela. Nunca tampa o rosto de ninguém',
    campos: { titulo: 'Nome', apoio: 'Quem é (opcional)', extra: null },
    exemplo: { titulo: 'Nome', apoio: 'Quem ele é na história', escurecer: 0 },
    dur: 2.6,
    y: { vertical: 0, horizontal: 0 },
  },
  palavra: {
    nome: 'Palavra janela',
    dica: 'A câmera sai de dentro da letra, a cena continua tocando na palavra, e a câmera entra de novo',
    campos: { titulo: 'Palavra ou frase curta', apoio: null, extra: null },
    exemplo: { titulo: 'palavra', apoio: '', escurecer: 0 },
    dur: 1.9,
    y: { vertical: 0, horizontal: 0 },
  },
  fonte: {
    nome: 'Lombada',
    dica: 'A cena anda para o lado e mostra uma tira com o capítulo ou o episódio, como a lombada de um mangá',
    campos: { titulo: 'De onde saiu', apoio: 'Detalhe (opcional)', extra: null },
    exemplo: { titulo: 'Capítulo 331', apoio: 'Mangá', escurecer: 0 },
    dur: 2.8,
    y: { vertical: 0, horizontal: 0 },
  },
  passo: {
    nome: 'Próximo da lista',
    dica: 'A cena abre espaço e o número troca, da altura da tela. Quem vê sabe quanto falta, e fica',
    campos: { titulo: 'Item', apoio: null, extra: 'Qual de quantos (2/5)' },
    exemplo: { titulo: 'Nome do item', apoio: '', extra: '2/5', escurecer: 0 },
    dur: 2,
    y: { vertical: 0, horizontal: 0 },
  },
  dado: {
    nome: 'Número que empurra',
    dica: 'O número cresce contando e empurra a cena para baixo',
    campos: { titulo: 'Número', apoio: 'O que ele conta', extra: null },
    exemplo: { titulo: '8x', apoio: 'mais rápido', escurecer: 0 },
    dur: 2.6,
    y: { vertical: 0, horizontal: 0 },
  },
  apontar: {
    nome: 'Repare aqui',
    dica: 'A câmera chega no detalhe e o resto da cena apaga. Arraste na prévia até o lugar certo',
    campos: { titulo: 'O que é', apoio: 'Detalhe (opcional)', extra: null },
    exemplo: { titulo: 'Repare aqui', apoio: '', escurecer: 0 },
    dur: 2.4,
    y: { vertical: 0, horizontal: 0 },
  },
  quadro: {
    nome: 'Quadro da lista',
    dica: 'Todos os itens apagados; o da vez acende e vira a cena',
    campos: { titulo: 'Título', apoio: null, extra: null },
    exemplo: { titulo: 'Quadro da lista', apoio: '', escurecer: 0, sair: false },
    dur: 2.4,
    y: { vertical: 0, horizontal: 0 },
  },
  pagina: {
    nome: 'Página de explicação',
    dica: 'Uma arte que se monta junto com a fala',
    campos: { titulo: 'Título', apoio: null, extra: null },
    exemplo: { titulo: 'Página de explicação', apoio: '', escurecer: 0, sair: false },
    dur: 5,
    y: { vertical: 0, horizontal: 0 },
  },
  spoiler: {
    nome: 'Alerta de spoiler',
    dica: 'O vídeo vira mangá e o aviso bate na tela',
    campos: { titulo: 'Palavra', apoio: 'De onde', extra: 'Capítulo' },
    exemplo: { titulo: 'SPOILER', apoio: 'DO MANGÁ', escurecer: 0, corDeDestaque: '#e8192c' },
    dur: QUADROS_DO_ALERTA / (24000 / 1001),
    y: { vertical: 0, horizontal: 0 },
  },
}

export function novoMotion(modelo: ModeloDeMotion, jeito: Partial<MotionDoClipe> = {}): MotionDoClipe {
  return motionDoClipeSchema.parse({ ...jeito, ...INFO_DO_MODELO[modelo].exemplo, modelo })
}

// --- O tempo ------------------------------------------------------------------

const limita = (v: number): number => (v < 0 ? 0 : v > 1 ? 1 : v)

/** Arranca rapido, assenta devagar. Comeca em 0 e termina em 1, exatos. */
export function assenta(u: number): number {
  const t = limita(u)
  return (1 - 2 ** (-10 * t)) / (1 - 2 ** -10)
}
/** O contrario: demora a sair do lugar e some correndo. */
export function escapa(u: number): number {
  const t = limita(u)
  return (2 ** (9 * t) - 1) / (2 ** 9 - 1)
}

export interface TempoDaPeca {
  /** Quando a peca comeca a entrar, em segundos do clipe. */
  atraso: number
  /** Quanto leva para assentar. */
  dur: number
  /** O atraso ja e a hora certa (a da fala): nem o ritmo nem o aperto mexem nele. */
  naHora?: boolean
}

/** Quanto dura a saida de um motion. Clipe curto sai mais depressa. */
export function duracaoDaSaida(totalSec: number, ritmo: number): number {
  return Math.min(0.45 / ritmo, totalSec * 0.25)
}

/**
 * Onde uma peca esta no instante `t`: `entra` vai de 0 a 1 na entrada, `sai`
 * de 0 a 1 na saida. Num clipe curto demais para a entrada inteira, ela e
 * comprimida -- a peca sempre chega a assentar antes de sair.
 */
export function momentoDaPeca(
  t: number,
  totalSec: number,
  peca: TempoDaPeca,
  motion: Pick<MotionDoClipe, 'ritmo' | 'sair'>,
): { entra: number; sai: number } {
  const ritmo = motion.ritmo
  const saida = motion.sair ? duracaoDaSaida(totalSec, ritmo) : 0
  const cabe = Math.max(0.1, totalSec - saida)
  if (peca.naHora) {
    const de = Math.min(peca.atraso, Math.max(0, cabe - 0.1))
    const leva = Math.max(1e-3, Math.min(peca.dur / ritmo, cabe - de))
    return { entra: assenta((t - de) / leva), sai: saida > 0 ? escapa((t - (totalSec - saida)) / saida) : 0 }
  }
  const fimDaEntrada = (peca.atraso + peca.dur) / ritmo
  const aperto = fimDaEntrada > cabe ? cabe / fimDaEntrada : 1
  const inicio = (peca.atraso / ritmo) * aperto
  const dur = Math.max(1e-3, (peca.dur / ritmo) * aperto)
  return {
    entra: assenta((t - inicio) / dur),
    sai: saida > 0 ? escapa((t - (totalSec - saida)) / saida) : 0,
  }
}

/**
 * O RASTRO: quanto a peca andou (px) durante o obturador vira o desvio do
 * borrao. Uma caixa de comprimento L tem desvio L / raiz(12); o obturador fica
 * aberto 70% do quadro, um pouco mais que o meio quadro do cinema, porque o
 * video tem 24 quadros e o movimento aqui e rapido.
 */
export function desvioDoRastro(pxPorQuadro: number): number {
  const d = (Math.abs(pxPorQuadro) * 0.7) / Math.sqrt(12)
  return d < 0.4 ? 0 : Math.min(d, 90)
}

/** Quando ele diz cada palavra do titulo e cada item (a lista), em segundos do clipe. */
export interface FalaDoMotion {
  titulo: number[] | null
  itens: number[] | null
}

/** Com "na fala" ligado, a hora de cada palavra deste motion. null = nada casou, e vale a entrada de sempre. */
export function falaDoMotion(m: MotionDoClipe, at: number, dur: number, palavras: readonly PalavraDita[]): FalaDoMotion | null {
  if (!m.naFala || palavras.length === 0) return null
  const titulo = temposDaFala(palavrasDoMotion(m.titulo).flat().map((p) => p.texto), palavras, at, dur)
  let itens: number[] | null = null
  if (m.modelo === 'lista') {
    const linhas = itensDaLista(m.apoio).map((x) => palavrasDoMotion(x).flat().map((p) => p.texto))
    const tempos = temposDaFala(linhas.flat(), palavras, at, dur)
    let i = 0
    if (tempos)
      itens = linhas.map((l) => {
        const t = tempos[i] ?? 0
        i += l.length
        return t
      })
  }
  return titulo || itens ? { titulo, itens } : null
}

/** Os itens da lista: um por linha, ate oito. */
export const itensDaLista = (apoio: string): string[] =>
  apoio
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)
    .slice(0, 8)

// --- O texto --------------------------------------------------------------------

export interface PalavraDoMotion {
  texto: string
  destaque: boolean
}

/** As linhas e as palavras, com as *de destaque* marcadas. O asterisco sozinho e so um asterisco. */
export function palavrasDoMotion(texto: string, maiusculas = false): PalavraDoMotion[][] {
  const t = maiusculas ? texto.toLocaleUpperCase('pt-BR') : texto
  return t.split(/\r?\n/).map((linha) => {
    const saida: PalavraDoMotion[] = []
    let fim = 0
    const por = (pedaco: string, destaque: boolean): void => {
      const partes = pedaco.split(/\s+/)
      partes.forEach((p, i) => {
        if (p === '') return
        const anterior = saida.at(-1)
        // Colado no pedaco anterior (*vídeo*.): a pontuacao fica na mesma palavra.
        if (i === 0 && anterior && !colou && /^[.,;:!?…)"”’]+$/.test(p)) anterior.texto += p
        else saida.push({ texto: p, destaque })
      })
      colou = /\s$/.test(pedaco)
    }
    let colou = true
    for (const m of linha.matchAll(/\*([^*\n]+)\*/g)) {
      por(linha.slice(fim, m.index), false)
      por(m[1]!, true)
      fim = m.index + m[0].length
    }
    por(linha.slice(fim), false)
    return saida
  })
}

/** O mesmo texto sem os asteriscos de destaque (o nome do clipe na faixa). */
export function semDestaque(texto: string): string {
  return texto.replace(/\*([^*\n]+)\*/g, '$1').replace(/\s+/g, ' ').trim()
}

/**
 * O tamanho da letra que cabe: a palavra mais comprida nunca passa da largura
 * util. `largura` media de um caractere em fracao do corpo (letra pesada ~0,62;
 * em maiusculas ~0,72).
 */
export function corpoQueCabe(base: number, linhas: readonly (readonly PalavraDoMotion[])[], util: number, maiusculas: boolean): number {
  const maior = Math.max(1, ...linhas.flat().map((p) => p.texto.length))
  return Math.min(base, util / (maior * (maiusculas ? 0.72 : 0.62)))
}

/** Uma casa do numero: o algarismo que roda, ou o resto ("." "%" "M") que so entra. */
export type CasaDoNumero = { algarismo: number; ordem: number } | { texto: string }

/** As casas, da esquerda para a direita; `ordem` conta os algarismos. */
export function casasDoNumero(valor: string): CasaDoNumero[] {
  let ordem = 0
  return [...valor].map((c) => (/\d/.test(c) ? { algarismo: Number(c), ordem: ordem++ } : { texto: c }))
}

/**
 * A LEGENDA DA PASSAGEM. A legenda dele mora no meio da tela, bem onde o motion
 * e o cartao aparecem: dois textos disputando o mesmo lugar e nenhum dos dois
 * se le. Enquanto um clipe com `semLegenda` esta no ar ela sai, e volta depois
 * -- apagando e acendendo em poucos quadros, e nao num corte.
 */
export function legendaNaTela(
  frame: number,
  clipes: readonly { from: number; durationInFrames: number; semLegenda?: boolean | undefined; motion?: { modelo: string } | null | undefined }[],
  quadros = 5,
): number {
  let o = 1
  for (const c of clipes) {
    if (!c.semLegenda) continue
    const antes = c.from - frame
    // Do alerta de spoiler, so a parte que cobre a tela: com o selo no canto a legenda volta.
    const dura = c.motion?.modelo === 'spoiler' ? quadrosDoAlerta(c.durationInFrames) : c.durationInFrames
    const depois = frame - (c.from + dura - 1)
    const fora = Math.max(antes, depois, 0)
    o = Math.min(o, fora / quadros)
  }
  return Math.min(1, o)
}
