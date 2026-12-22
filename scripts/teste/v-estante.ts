/**
 * A estante da Biblioteca (2.30): capas, temporadas e os episodios por numero.
 * npx tsx --tsconfig tsconfig.node.json scripts/teste/v-estante.ts
 */
import type { LibraryClip } from '../../shared/channels'
import { chaveEpisodio, faixasDe, indiceDaSerie, montarEstante, seriesDaBusca } from '../../shared/estante'

let falhas = 0
const ok = (nome: string, certo: boolean, detalhe = ''): void => {
  if (!certo) falhas += 1
  console.log(`${certo ? 'ok   ' : 'FALHA'} ${nome}${certo ? '' : ` -- ${detalhe}`}`)
}
let n = 0
const cena = (anime: string, season: number, episode: number, extra: Partial<LibraryClip> = {}): LibraryClip => {
  n += 1
  return { id: `c${n}`, path: `X:/${n}.mp4`, thumbUrl: `t${n}`, thumbPath: '', keyframe: '', anime, animeTitle: anime, season, episode, shot: String(n), start: 0, duration: 2, characters: [], ...extra }
}
const manga = (capitulo: string, pagina = 1): LibraryClip => cena('Bleach', 0, 0, { duration: 0, manga: { capitulo, pagina, quadro: null } })

const clips: LibraryClip[] = []
for (let e = 1; e <= 170; e++) clips.push(cena('Black Clover', 1, e), cena('Black Clover', 1, e))
clips.push(cena('Bleach', 17, 2), cena('Bleach', 2, 1), cena('Bleach', 0, 1))
const oIchigo = cena('Bleach', 17, 3, { characters: ['Kurosaki, Ichigo'] })
clips.push(cena('Bleach', 17, 3, { characters: ['Kurosaki, Ichigo', 'Kuchiki, Rukia'] }), oIchigo)
clips.push(manga('Capítulo 9'), manga('Capítulo 45'), manga('Capítulo 10', 1), manga('Capítulo 10', 2), manga('Cap. Especial'))
clips.push(cena('Bleach', 0, 0, { broll: { titulo: 'Trailer', numero: 1 } }))
clips.push(cena('Enrolados', 0, 0, { filme: { titulo: 'Enrolados', ano: 2010 } }))
clips.push(cena('Ação', 1, 1))

const estante = montarEstante(clips)
ok('uma capa por serie, em ordem alfabetica (o acento nao joga para o fim)', estante.map((i) => i.nome).join() === 'Ação,Black Clover,Bleach,Enrolados', estante.map((i) => i.nome).join())
const bleach = estante.find((i) => i.nome === 'Bleach')!
ok('conta os episodios, os capitulos e o resto separados', bleach.tipos.anime?.partes === 4 && bleach.tipos.manga?.partes === 4 && bleach.tipos.outros?.partes === 1, JSON.stringify(bleach.tipos))
ok('a capa e uma cena so com quem mais aparece', bleach.capa === oIchigo.thumbUrl, bleach.capa)
ok('filme fica na aba dos filmes', !!estante.find((i) => i.nome === 'Enrolados')?.tipos.filme && !estante.find((i) => i.nome === 'Enrolados')?.tipos.anime)
ok('nenhuma cena se perde na conta', estante.reduce((s, i) => s + i.cenas, 0) === clips.length)

const indice = indiceDaSerie(clips, 'Bleach')
ok('temporadas em ordem', indice.temporadas.map((t) => t.numero).join() === '0,2,17')
ok('o mais novo e o ultimo da ultima temporada', indice.maisNovo?.chave === 'S17E03', indice.maisNovo?.chave)
ok('capitulos pelo numero, e nao pela letra', indice.capitulos.filter((c) => c.numero).map((c) => c.numero).join() === '9,10,45', indice.capitulos.map((c) => c.nome).join())
ok('capitulo sem numero vira linha com o nome', indice.capitulos.some((c) => c.numero === null && c.nome === 'Cap. Especial'))
ok('as duas paginas do capitulo 10 sao uma parte so', indice.capitulos.find((c) => c.numero === '10')?.cenas === 2)
ok('toda chave do indice acha as cenas dela', [...indice.temporadas.flatMap((t) => t.episodios), ...indice.capitulos, ...indice.outros].every((p) => clips.filter((c) => c.anime === 'Bleach' && chaveEpisodio(c) === p.chave).length === p.cenas))
const repetidos = indiceDaSerie([manga('Vol 5'), manga('Cap 5')], 'Bleach').capitulos
ok('dois capitulos com o mesmo numero mostram o nome', repetidos.length === 2 && repetidos.every((c) => c.numero === null))

const faixas = faixasDe(indiceDaSerie(clips, 'Black Clover').temporadas[0]!.episodios)
ok('170 episodios viram faixas de 50', faixas.map((f) => f.nome).join() === '1–50,51–100,101–150,151–170', faixas.map((f) => f.nome).join())
ok('nenhum episodio some nas faixas', faixas.reduce((s, f) => s + f.partes.length, 0) === 170)
ok('temporada comum nao tem faixa', faixasDe(indice.temporadas[2]!.episodios).length === 1)

ok('a busca acha a serie sem acento e fora de ordem', seriesDaBusca(estante, 'clover bla').length === 1 && seriesDaBusca(estante, 'acao').length === 1)
ok('busca vazia nao lista serie', seriesDaBusca(estante, '  ').length === 0)

const muitas = Array.from({ length: 22000 }, (_, i) => cena(`Serie ${i % 40}`, 1 + (i % 3), 1 + (i % 60), { characters: [`P${i % 90}`] }))
const t0 = performance.now()
montarEstante(muitas)
const ms = performance.now() - t0
ok('22 mil cenas viram estante rapido', ms < 400, `${ms.toFixed(0)} ms`)
console.log(`     (${ms.toFixed(0)} ms)`)

console.log(falhas === 0 ? '\nTudo certo.' : `\n${falhas} falha(s).`)
process.exit(falhas === 0 ? 0 : 1)
