import type { AvisoDoMedidor } from './medidor'
import type { UsoDaPagina } from './pagina'
import type { IdDoJeito } from './texto'

/**
 * (2.31) A MESCLA POR FORA DA TELA: as funcoes do Long Form (texto na palavra,
 * quadro da lista, pagina de explicacao, alerta de spoiler, parar a musica, deixar a cena falar)
 * pedidas numa lista, para um modulo usar. Quem faz e src/store/mescla.ts, com as
 * MESMAS acoes dos botoes: cada passo e um Ctrl+Z.
 */

/** Um ponto do video: os segundos, ou as palavras que ele diz ali. */
export type Onde = number | string

export type PassoDaMescla =
  | { tipo: 'texto'; em: Onde; vez?: number; jeito: IdDoJeito; /** No lugar do que ele diz ali. */ texto?: string }
  | { tipo: 'parar-musica'; em: Onde; vez?: number; /** Sem isto: ate a frase acabar. */ ate?: Onde }
  | { tipo: 'voltar-musica'; em: Onde; vez?: number }
  | { tipo: 'quadro'; titulo?: string; itens: readonly { nome: string; em?: Onde }[]; abertura?: boolean; comSom?: boolean }
  | { tipo: 'pagina'; em: Onde; vez?: number; uso: UsoDaPagina; nome: string; itens: readonly { nome: string; elo?: string }[]; cor?: string; comSom?: boolean }
  | { tipo: 'spoiler'; em: Onde; vez?: number; /** Sem isto: o que ele cita por ali. Vazio: sem capitulo. */ capitulo?: string | number; /** O selo fica no canto ate aqui. */ ate?: Onde; comSom?: boolean }
  | {
      tipo: 'cena-fala'
      em: Onde
      vez?: number
      /** So olhar: devolve as cenas e as falas que vem depois do bloco, sem mudar nada. */
      ver?: boolean
      de?: number
      ate?: number
      /** Escrever a fala na tela. Sem isto: so quando a legenda e em portugues. */
      escrever?: boolean
      /** A traducao das falas do trecho, na ordem: entra no lugar da legenda (e ja liga o escrever). */
      textos?: readonly string[]
      musica?: 'para' | 'baixa'
    }

export interface FeitoDaMescla {
  tipo: PassoDaMescla['tipo']
  ok: boolean
  /** Onde caiu (segundos do video), ou por que nao deu. */
  em: number | null
  detalhe: string
  dados?: unknown
}

export interface ResultadoDaMescla {
  feitos: FeitoDaMescla[]
  /** Como o video ficou: o mesmo "Equilibrio" da aba Video. */
  equilibrio: { artes: number; sons: number; respiros: number; avisos: AvisoDoMedidor[] } | null
}

const limpa = (s: string): string[] =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9%]+/)
    .filter(Boolean)

/** Onde ele diz estas palavras (a `vez`-esima vez, contando de 1). null = nao diz. */
export function ondeDiz(oQue: string, palavras: readonly { text: string; start: number }[], vez = 1): number | null {
  const alvo = limpa(oQue)
  if (alvo.length === 0) return null
  // "guarda-chuva" e uma palavra na transcricao e duas aqui: cada pedaco lembra de qual veio.
  const fala = palavras.flatMap((p) => limpa(p.text).map((t) => ({ t, start: p.start })))
  let falta = Math.max(1, vez)
  for (let i = 0; i + alvo.length <= fala.length; i++) {
    if (!alvo.every((a, k) => fala[i + k]!.t === a)) continue
    if (--falta === 0) return fala[i]!.start
  }
  return null
}

/**
 * A ordem de fazer: a cena que fala empurra o resto do video, entao vai por
 * ultimo, e do fim para o comeco. Assim os segundos pedidos valem para todos.
 */
export function ordemDaMescla<T extends { passo: PassoDaMescla; t: number }>(lista: readonly T[]): T[] {
  const empurra = (x: T): boolean => x.passo.tipo === 'cena-fala' && x.passo.ver !== true
  return [...lista.filter((x) => !empurra(x)), ...lista.filter(empurra).sort((a, b) => b.t - a.t)]
}
