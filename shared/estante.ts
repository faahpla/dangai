import type { LibraryClip } from './channels'

/**
 * A ESTANTE (2.30): como achar uma cena na Biblioteca sem rolar "uma lista insana".
 *
 * Tudo sai do indice que ja esta na memoria: nada aqui le o disco. Tres passos,
 * como numa plataforma de streaming -- a capa (o anime, o manga, o filme), a
 * temporada, e o NUMERO do episodio numa grade de quadradinhos.
 */

const pad = (n: number): string => String(n).padStart(2, '0')

/**
 * A etiqueta do episodio, na mesma forma que a pasta do AnCut usa. Num quadrinho
 * de manga, o capitulo: "Mangá · Capítulo 45".
 */
export function chaveEpisodio(clip: LibraryClip): string {
  if (clip.manga) return `Mangá · ${clip.manga.capitulo}`
  // (18/11) Os arquivos soltos da pasta: "Soltos", ou a subpasta ("Baixados").
  if (clip.solto) return clip.solto.pasta ?? 'Soltos'
  if (clip.broll) return `B-roll · ${clip.broll.titulo}`
  if (clip.filme) return clip.filme.ano ? `Filme · ${clip.filme.ano}` : 'Filme'
  return `S${pad(clip.season)}E${pad(clip.episode)}`
}

export type TipoDaEstante = 'anime' | 'manga' | 'filme' | 'outros'

export const tipoDe = (c: LibraryClip): TipoDaEstante => (c.manga ? 'manga' : c.filme ? 'filme' : c.solto || c.broll ? 'outros' : 'anime')

export interface ItemDaEstante {
  nome: string
  /** O que ha dentro, por tipo: quantas partes (episodios, capitulos...) e quantas cenas. */
  tipos: Readonly<Partial<Record<TipoDaEstante, { partes: number; cenas: number }>>>
  cenas: number
  /** A miniatura de uma cena que representa a serie. Vazia = sem nenhuma. */
  capa: string
}

/**
 * A capa: uma cena SO com o personagem que mais aparece na serie (o rosto dele e o
 * que se reconhece de longe), do meio das que servem -- a primeira de todas e
 * quase sempre a abertura ou uma tela preta. Sem personagem, a do meio.
 */
function capaDe(clips: readonly LibraryClip[], conta: ReadonlyMap<string, number>): string {
  const visiveis = clips.filter((c) => c.thumbUrl)
  if (visiveis.length === 0) return ''
  let principal = ''
  for (const [nome, n] of conta) if (n > (conta.get(principal) ?? 0)) principal = nome
  const dele = principal ? visiveis.filter((c) => c.characters.length === 1 && c.characters[0] === principal && c.duration >= 1.5) : []
  const lista = dele.length > 0 ? dele : visiveis.some((c) => !c.manga) ? visiveis.filter((c) => !c.manga) : visiveis
  // No manga a primeira pagina e a capa do capitulo.
  return (lista[0]!.manga ? lista[0]! : lista[Math.floor(lista.length / 2)]!).thumbUrl
}

/** Todas as series, em ordem alfabetica. Uma passada pelo acervo (20 mil cenas: uns 10 ms). */
export function montarEstante(clips: readonly LibraryClip[]): ItemDaEstante[] {
  const series = new Map<string, { clips: LibraryClip[]; partes: Map<TipoDaEstante, Set<string>>; cenas: Map<TipoDaEstante, number>; nomes: Map<string, number> }>()
  for (const c of clips) {
    let s = series.get(c.anime)
    if (!s) series.set(c.anime, (s = { clips: [], partes: new Map(), cenas: new Map(), nomes: new Map() }))
    s.clips.push(c)
    const tipo = tipoDe(c)
    const partes = s.partes.get(tipo) ?? new Set<string>()
    partes.add(chaveEpisodio(c))
    s.partes.set(tipo, partes)
    s.cenas.set(tipo, (s.cenas.get(tipo) ?? 0) + 1)
    for (const nome of c.characters) s.nomes.set(nome, (s.nomes.get(nome) ?? 0) + 1)
  }
  return [...series.entries()]
    .map(([nome, s]) => ({
      nome,
      tipos: Object.fromEntries([...s.partes].map(([t, p]) => [t, { partes: p.size, cenas: s.cenas.get(t) ?? 0 }])),
      cenas: s.clips.length,
      capa: capaDe(s.clips, s.nomes),
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base', numeric: true }))
}

export interface ParteDaSerie {
  chave: string
  /** O que se escreve no quadradinho; null = nao tem numero, vira uma linha com o nome. */
  numero: string | null
  nome: string
  cenas: number
}

export interface IndiceDaSerie {
  temporadas: { numero: number; episodios: ParteDaSerie[] }[]
  capitulos: ParteDaSerie[]
  /** Filme, B-roll e arquivos soltos. */
  outros: ParteDaSerie[]
  /** O episodio de numero mais alto: e o recem-cortado, o que ele vem buscar. */
  maisNovo: ParteDaSerie | null
}

/** O numero no fim do nome do capitulo: "Capítulo 45", "Vol 3 Cap 12.5". */
function numeroDoCapitulo(nome: string): string | null {
  const m = /(\d+(?:[.,]\d+)?)\s*$/.exec(nome) ?? /^\D*(\d+(?:[.,]\d+)?)\b/.exec(nome)
  return m ? String(Number(m[1]!.replace(',', '.'))).replace('.', ',') : null
}

/** As partes de UMA serie: temporadas com os numeros, capitulos, e o resto. */
export function indiceDaSerie(clips: readonly LibraryClip[], serie: string): IndiceDaSerie {
  const temporadas = new Map<number, Map<number, ParteDaSerie>>()
  const capitulos = new Map<string, ParteDaSerie>()
  const outros = new Map<string, ParteDaSerie>()
  for (const c of clips) {
    if (c.anime !== serie) continue
    const chave = chaveEpisodio(c)
    const tipo = tipoDe(c)
    if (tipo === 'anime') {
      const eps = temporadas.get(c.season) ?? new Map<number, ParteDaSerie>()
      temporadas.set(c.season, eps)
      const e = eps.get(c.episode)
      if (e) e.cenas += 1
      else eps.set(c.episode, { chave, numero: String(c.episode), nome: chave, cenas: 1 })
    } else {
      const onde = tipo === 'manga' ? capitulos : outros
      const e = onde.get(chave)
      if (e) e.cenas += 1
      else {
        const nome = c.manga ? c.manga.capitulo : chave
        onde.set(chave, { chave, numero: c.manga ? numeroDoCapitulo(nome) : null, nome, cenas: 1 })
      }
    }
  }
  // Dois capitulos com o mesmo numero ("Cap 5" e "Vol 5"): os quadradinhos seriam iguais, entao viram linhas.
  const quantos = new Map<string, number>()
  for (const c of capitulos.values()) if (c.numero) quantos.set(c.numero, (quantos.get(c.numero) ?? 0) + 1)
  const lista = [...capitulos.values()]
    .map((c) => (c.numero && quantos.get(c.numero)! > 1 ? { ...c, numero: null } : c))
    .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true }))

  const temps = [...temporadas.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([numero, eps]) => ({ numero, episodios: [...eps.entries()].sort((a, b) => a[0] - b[0]).map(([, e]) => e) }))
  return {
    temporadas: temps,
    capitulos: lista,
    outros: [...outros.values()].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { numeric: true })),
    maisNovo: temps.at(-1)?.episodios.at(-1) ?? null,
  }
}

/** Quantos quadradinhos por vez: acima disso a temporada se divide em faixas ("1–50", "51–100"). */
export const POR_FAIXA = 50

export function faixasDe(partes: readonly ParteDaSerie[]): { nome: string; partes: readonly ParteDaSerie[] }[] {
  if (partes.length <= POR_FAIXA + 10) return [{ nome: '', partes }]
  const faixas: { nome: string; partes: readonly ParteDaSerie[] }[] = []
  for (let i = 0; i < partes.length; i += POR_FAIXA) {
    const pedaco = partes.slice(i, i + POR_FAIXA)
    faixas.push({ nome: `${pedaco[0]!.numero ?? i + 1}–${pedaco.at(-1)!.numero ?? i + pedaco.length}`, partes: pedaco })
  }
  return faixas
}

/** As series cujo nome bate com a busca: todas as palavras digitadas, sem acento nem caixa. */
export function seriesDaBusca(estante: readonly ItemDaEstante[], texto: string): ItemDaEstante[] {
  const limpo = (t: string): string => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const palavras = limpo(texto).split(/\s+/).filter(Boolean)
  if (palavras.length === 0) return []
  return estante.filter((i) => palavras.every((p) => limpo(i.nome).includes(p)))
}
