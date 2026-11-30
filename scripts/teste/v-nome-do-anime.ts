/**
 * O NOME DO ANIME QUE JA MORA NA PASTA (30/11): "Black Clover (TV)" (do nome
 * do arquivo, sem ninguem batizado) corta como "Black Clover 2nd Season" (46
 * personagens), que tem episodios na mesma pasta.
 * `npx tsx --tsconfig tsconfig.node.json scripts/teste/v-nome-do-anime.ts`.
 */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'

let falhas = 0
const ok = (nome: string, c: boolean, d = ''): void => {
  console.log((c ? '  ok    ' : '  FALHA ') + nome + (d ? `  -- ${d}` : ''))
  if (!c) falhas++
}

const dir = mkdtempSync(join(tmpdir(), 'dg-nome-'))
const banco = join(dir, 'index.db')
const db = new DatabaseSync(banco)
db.exec(`CREATE TABLE anime (id INTEGER PRIMARY KEY, title TEXT, anilist_id INT, mal_id INT);
  CREATE TABLE episode (id INTEGER PRIMARY KEY, anime_id INT, output_root TEXT);
  CREATE TABLE character (id INTEGER PRIMARY KEY, anime_id INT, name TEXT, embedding BLOB);
  INSERT INTO anime VALUES (35, 'Black Clover 2nd Season', 195604, NULL), (37, 'Black Clover (TV)', NULL, NULL), (40, 'Outro', NULL, NULL);
  INSERT INTO episode VALUES (1, 35, 'D:\\Animes\\Black Clover\\S01E117'), (2, 35, 'D:\\Animes\\Black Clover\\S01E118'),
    (3, 37, 'D:\\Animes\\Black Clover\\S01E115'), (4, 40, 'D:\\Animes\\Black Clover Extra\\S01E01');
  INSERT INTO character VALUES (1, 35, 'Asta', x'00'), (2, 35, 'Yuno', x'00'), (3, 40, 'Fulano', x'00'), (4, 37, 'Yami', x'00');`)
db.close()
process.env['DANGAI_ANCUT_BANCO'] = banco

void (async () => {
  const { animesNaPasta, nomeParaOMotor } = await import('../../electron/services/ancut/nome-do-anime.ts')
  const animes = animesNaPasta('D:\\Animes\\Black Clover')
  ok('so os animes da pasta (nao a "Black Clover Extra")', animes.map((a) => a.titulo).sort().join() === 'Black Clover (TV),Black Clover 2nd Season', JSON.stringify(animes))
  ok('"Black Clover (TV)" vira o anime batizado da pasta', nomeParaOMotor('Black Clover (TV)', animes) === 'Black Clover 2nd Season')
  ok('nome novo numa pasta com anime batizado: tambem', nomeParaOMotor('black clover', animes) === 'Black Clover 2nd Season')
  ok('o local com poucos batizados tambem cede ao da pasta', nomeParaOMotor('Black Clover (TV)', animes) === 'Black Clover 2nd Season')
  ok('o anime com personagens fica como esta', nomeParaOMotor('Black Clover 2nd Season', animes) === 'Black Clover 2nd Season')
  ok('pasta sem ninguem batizado: o digitado', nomeParaOMotor('Novo Anime', animesNaPasta('D:\\Animes\\Nada')) === 'Novo Anime')
  ok('barra no fim e "/" tambem acham', animesNaPasta('D:/Animes/Black Clover/').length === 2)
  rmSync(dir, { recursive: true, force: true })
  console.log(falhas === 0 ? '\nTUDO PASSOU' : `\n${falhas} FALHA(S)`)
  process.exit(falhas === 0 ? 0 : 1)
})()
