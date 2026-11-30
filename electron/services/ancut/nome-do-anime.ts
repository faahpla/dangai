import { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { bancoDoAncut } from '../mesclar'

/**
 * O NOME DO ANIME QUE JA MORA NA PASTA (30/11).
 *
 * O arquivo da Erai-raws ("Black Clover (TV) - 115") dava ao motor o nome
 * "Black Clover (TV)", e o motor criava um anime novo, sem ninguem batizado,
 * na MESMA pasta do "Black Clover 2nd Season" com 46 personagens: o batismo
 * vinha sem nenhuma sugestao e o reconhecimento nao reconhecia ninguem.
 *
 * Antes de cortar, o Dangai olha (so leitura) quem ja tem episodios naquela
 * pasta: se o nome digitado nao tem personagens e outro anime da pasta tem,
 * o corte vai com o nome DELE. Nome com personagens proprios fica como esta.
 */
export interface AnimeNaPasta {
  titulo: string
  episodios: number
  personagens: number
  /** Sem AniList/MAL: nasceu do nome do arquivo. */
  local: boolean
}

/** Os animes do banco com episodios em `pasta` (o caminho inteiro da pasta do anime). */
export function animesNaPasta(pasta: string): AnimeNaPasta[] {
  const caminho = bancoDoAncut()
  if (!caminho || !pasta) return []
  const db = new DatabaseSync(caminho, { readOnly: true })
  try {
    db.exec('PRAGMA busy_timeout = 5000')
    const prefixo = `${pasta.replace(/[\\/]+$/, '').replace(/\//g, '\\').toLowerCase()}\\`
    const linhas = db
      .prepare(
        `SELECT a.title AS titulo, count(DISTINCT e.id) AS episodios,
           (a.anilist_id IS NULL AND a.mal_id IS NULL) AS local,
           (SELECT count(*) FROM character c WHERE c.anime_id = a.id AND c.embedding IS NOT NULL) AS personagens
         FROM anime a JOIN episode e ON e.anime_id = a.id
         WHERE substr(lower(replace(e.output_root, '/', '\\')), 1, ?) = ?
         GROUP BY a.id`,
      )
      .all(prefixo.length, prefixo) as { titulo: string; episodios: number; personagens: number; local: number }[]
    return linhas.map((l) => ({
      titulo: String(l.titulo),
      episodios: Number(l.episodios),
      personagens: Number(l.personagens),
      local: Number(l.local) === 1,
    }))
  } catch {
    return []
  } finally {
    db.close()
  }
}

/** O nome a mandar ao motor: o digitado, ou o do anime batizado da mesma pasta. */
export function nomeParaOMotor(digitado: string, animes: readonly AnimeNaPasta[]): string {
  const nome = digitado.trim()
  const proprio = animes.find((a) => a.titulo.trim().toLowerCase() === nome.toLowerCase())
  // Do AniList: temporada com elenco proprio, de proposito -- fica.
  if (proprio && !proprio.local) return nome
  const melhor = [...animes]
    .filter((a) => a.personagens > (proprio?.personagens ?? 0) && a !== proprio)
    .sort((a, b) => b.personagens - a.personagens || b.episodios - a.episodios)[0]
  return melhor ? melhor.titulo : nome
}

export function pastaInteira(saida: string, pastaDoAnime: string): string {
  return join(saida, pastaDoAnime)
}
