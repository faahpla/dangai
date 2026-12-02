/**
 * A PAUSA PARA O MEME (02/12): as contas de shared/pausa.ts.
 * `npx tsx --tsconfig tsconfig.node.json scripts/teste/v-pausa.ts`.
 *
 * - o ponto nunca cai no meio de uma palavra (vai para a ponta mais perto);
 * - antes do ponto nada anda; do ponto em diante tudo anda o tamanho do meme;
 * - a etapa de Audio ganha a pausa: o trecho que passa pelo ponto se divide,
 *   os de depois andam, e a velocidade (110%) entra na conta;
 * - a transcricao levada pelo mapa: palavra antes fica, palavra depois anda.
 */
import { pontoDaPausa, mapaDaPausa, edicaoComPausa, alinharFronteira, cortarNoPonto, dividirLegendasNoPonto, mesmoCaminho } from '../../shared/pausa.ts'
import { novaEdicao, CADEIA_PADRAO, temposDa, mesmosTempos } from '../../shared/edicao-de-audio.ts'
import { transcricaoNosTemposNovos } from '../../shared/reajustar-tempos.ts'

let falhas = 0
const ok = (nome: string, c: boolean, d = ''): void => {
  console.log((c ? '  ok    ' : '  FALHA ') + nome + (d ? `  -- ${d}` : ''))
  if (!c) falhas++
}
const perto = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6

const palavras = [
  { start: 1.0, end: 1.4 },
  { start: 1.5, end: 2.2 },
  { start: 2.6, end: 3.0 },
]
console.log('onde a pausa entra')
ok('no meio da palavra, mais perto do fim: logo depois do fim', perto(pontoDaPausa(2.0, palavras, 10), 2.202))
ok('no meio da palavra, mais perto do comeco: logo antes do comeco', perto(pontoDaPausa(1.6, palavras, 10), 1.498))
ok('a agulha bem no fim de uma palavra: sai dela', perto(pontoDaPausa(2.2, palavras, 10), 2.202))
ok('entre palavras: fica onde ele pos', perto(pontoDaPausa(2.4, palavras, 10), 2.4))
ok('nunca no zero nem no fim', pontoDaPausa(0, [], 10) > 0 && pontoDaPausa(10, [], 10) < 10)

console.log('o mapa')
const m = mapaDaPausa(pontoDaPausa(2.0, palavras, 10), 3)
ok('antes do ponto nao anda', perto(m(2.0), 2.0))
ok('o que vem depois do ponto anda o tamanho do meme', perto(m(2.6), 5.6) && perto(m(2.3), 5.3))

console.log('a transcricao')
const t = transcricaoNosTemposNovos({ words: palavras, segments: [], cutCandidates: [] }, m)
ok('as duas primeiras palavras ficam', perto(t.words[0]!.start, 1.0) && perto(t.words[1]!.end, 2.2))
ok('a terceira anda 3 s', perto(t.words[2]!.start, 5.6) && perto(t.words[2]!.end, 6.0))

console.log('a etapa de Audio')
const e = novaEdicao('C:/gravacao.wav', 10, { ...CADEIA_PADRAO, velocidade: 110 })
// A narracao a 110%: o segundo 2 do video e o 2,2 da linha da etapa.
const p = edicaoComPausa(e, 2, 3, 'C:/narracao (pausa 1).wav')
const [a, b] = [...p.trechos].sort((x, y) => x.em - y.em)
ok('o trecho que passa pelo ponto vira dois', p.trechos.length === e.trechos.length + 1)
ok('o primeiro acaba no ponto (a 110%)', a !== undefined && perto(a.ate - a.de, 2.2))
ok('o segundo continua a gravacao de onde parou, depois do silencio', b !== undefined && perto(b.de, a!.ate) && perto(b.em, 2.2 + 3.3))
ok('a saida e a narracao com a pausa', p.saida === 'C:/narracao (pausa 1).wav')
ok('os tempos guardados sao os da edicao nova (o proximo Pronto nao mexe em nada)', mesmosTempos(p.tempos!, temposDa(p)))

console.log('a fronteira colada no ponto')
const cenas = [
  { start: 0, end: 10.38, sourceStart: 0 },
  { start: 10.38, end: 13, sourceStart: 1 },
]
const alinhadas = alinharFronteira(cenas, 10.389)
ok('a fronteira a menos de um quadro antes vai para o ponto', perto(alinhadas[0]!.end, 10.389) && perto(alinhadas[1]!.start, 10.389))
ok('o clipe de depois anda junto (continua de onde para)', perto(alinhadas[1]!.sourceStart, 1.009))
ok('fronteira longe do ponto fica', perto(alinharFronteira(cenas, 11)[1]!.start, 10.38))

console.log('o que toca no ponto')
const sons = cortarNoPonto(
  [
    { id: 'musica', at: 0, durationSec: 60, inicioSec: 5, usarSec: null, fadeInSec: 1, fadeOutSec: 2 },
    { id: 'antes', at: 0, durationSec: 3, inicioSec: 0, usarSec: null },
    { id: 'depois', at: 12, durationSec: 3, inicioSec: 0, usarSec: null },
  ],
  10,
)
const [m1, m2] = sons.filter((x) => x.id.startsWith('musica'))
ok('a musica que toca no ponto vira duas', sons.length === 4 && m1 !== undefined && m2 !== undefined)
ok('a primeira acaba no ponto, com o fade de entrada', perto(m1!.usarSec!, 10) && m1!.fadeInSec === 1 && m1!.fadeOutSec === 0)
ok('a segunda continua o arquivo de onde parou, com o fade de saida', perto(m2!.at, 10) && perto(m2!.inicioSec, 15) && perto(m2!.usarSec!, 45) && m2!.fadeOutSec === 2)
ok('o que acaba antes ou comeca depois nao e cortado', sons.some((x) => x.id === 'antes') && sons.some((x) => x.id === 'depois'))

console.log('a legenda editada dos dois lados')
const legendas = dividirLegendasNoPonto(
  [{ from: 240, durationInFrames: 60, words: [{ text: 'torre.', from: 240, durationInFrames: 10 }, { text: 'Depois,', from: 260, durationInFrames: 12 }] }],
  250,
)
ok('vira duas', legendas.length === 2)
ok('a primeira acaba no ponto', legendas[0]!.from === 240 && legendas[0]!.from + legendas[0]!.durationInFrames === 250)
ok('a segunda comeca na primeira palavra dela e vai ate o fim de antes', legendas[1]!.from === 260 && legendas[1]!.from + legendas[1]!.durationInFrames === 300)
ok('mesmo arquivo com barra e maiuscula diferentes', mesmoCaminho('D:/x/N.wav', 'd:\\x\\n.wav'))

console.log(falhas === 0 ? '\nTUDO PASSOU' : `\n${falhas} FALHA(S)`)
process.exit(falhas === 0 ? 0 : 1)
