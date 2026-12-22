import { ataquePerto, cenasNoQuadro, encostarNoSom, mapaDasPalavras, noQuadro, volumeDaVoz } from '../../shared/ataque-da-fala'
import { conferirSincronia } from '../../shared/conferir'
import { regrasDaLegendaSchema, REGRAS_DA_LEGENDA_PADRAO, VIDEO_FPS, type Scene, type Transcript, type Word } from '../../shared/contract'
import { buildCaptions, corteNaPalavra } from '../../shared/legendas'
import { boundariesFrom } from '../../shared/rhythm'
import { cortesAutomaticos } from '../../shared/trecho'

/**
 * BLOCO, LEGENDA E ONDA NO MESMO PONTO (2.30): a palavra encosta onde a onda
 * abre, o corte vai para ela, e a legenda entra no quadro do corte.
 */
let falhas = 0
const ok = (nome: string, certo: boolean, extra = ''): void => {
  if (!certo) falhas++
  console.log(`${certo ? 'ok  ' : 'ERRO'} ${nome}${extra ? ` (${extra})` : ''}`)
}
const perto = (a: number, b: number, e = 0.011): boolean => Math.abs(a - b) <= e

// ---------------------------------------------------------- o som
const TAXA = 16000
const FALAS: [number, number][] = [[0.5, 0.9], [1.2, 1.6], [1.75, 2.2]]
const som = new Float32Array(TAXA * 3)
let semente = 7
const ruido = (): number => ((semente = (semente * 16807) % 2147483647) / 2147483647) * 2 - 1
for (let i = 0; i < som.length; i++) {
  const t = i / TAXA
  const fala = FALAS.some(([a, b]) => t >= a && t < b)
  som[i] = ruido() * 0.0008 + (fala ? 0.3 * Math.sin(2 * Math.PI * 140 * t) : 0)
}
const db = volumeDaVoz(som, TAXA)
ok('acha a subida com a marca atrasada', perto(ataquePerto(db, 1.24, 0) ?? -1, 1.2))
ok('e com a marca adiantada', perto(ataquePerto(db, 1.15, 0) ?? -1, 1.2))
ok('no meio da fala corrida nao inventa', ataquePerto(db, 1.42, 1.3) === null)
const encostadas = encostarNoSom([{ start: 0.54, end: 0.95 }, { start: 1.24, end: 1.7 }, { start: 1.78, end: 2.2 }], db)
ok('as tres palavras no som', encostadas.every((w, i) => perto(w.start, FALAS[i]![0])), encostadas.map((w) => w.start.toFixed(3)).join(' '))
ok('nenhuma passa por cima da outra', encostadas.every((w, i) => i === 0 || encostadas[i - 1]!.end <= w.start + 1e-9))

// ---------------------------------------------------------- os quadros
const cena = (start: number, end: number): Scene => ({ start, end }) as Scene
const q = cenasNoQuadro([cena(0, 1.01), cena(1.01, 1.02), cena(1.02, 3)])
ok('corte em cima do quadro', q.slice(1).every((s) => perto(s.start * VIDEO_FPS, Math.round(s.start * VIDEO_FPS), 1e-6)))
ok('nenhum bloco some e nao ha buraco', q.every((s, i) => s.end > s.start && (i === 0 || q[i - 1]!.end === s.start)))
ok('o fim do video nao muda', q.at(-1)!.end === 3)

// ---------------------------------------------------------- o mapa
const mapa = mapaDasPalavras([{ start: 1 }, { start: 2 }, { start: 3 }], [{ start: 0.95 }, { start: 1.98 }, { start: 3 }])
ok('quem estava na palavra continua nela', perto(mapa(2), 1.98, 1e-9))
ok('entre duas, fica entre as duas', mapa(1.5) > 0.95 && mapa(1.5) < 1.98)
ok('antes da primeira e depois da ultima', perto(mapa(0.3), 0.3, 1e-9) && perto(mapa(3.4), 3.4, 1e-9))

// ---------------------------------------------------------- a legenda no corte
const falas = 'Asta puxou a espada do chão e o demônio fugiu.'.split(' ')
const words: Word[] = falas.map((text, i) => ({ text, start: 0.513 + i * 0.31, end: 0.513 + i * 0.31 + 0.29 }))
const transcript: Transcript = { source: 'script', words, segments: [], text: falas.join(' '), cutCandidates: [] }
const corte = noQuadro(words[6]!.start)
const comCorte = buildCaptions(transcript, REGRAS_DA_LEGENDA_PADRAO, [corte])
ok('a legenda entra no quadro do corte', comCorte.some((c) => c.from === Math.round(corte * VIDEO_FPS)))
ok('sem o corte, nada muda para quem nao passa', buildCaptions(transcript, REGRAS_DA_LEGENDA_PADRAO).length > 0)
ok('corte entre "a" e "espada" volta para antes do "a"', perto(corteNaPalavra(words[3]!.start, words), words[2]!.start, 1e-9))
ok('corte longe de palavra fica onde esta', corteNaPalavra(0.1, words) === 0.1)
const divide = cortesAutomaticos([{ paths: ['a'], peso: 1 }, { paths: ['b'], peso: 1 }], words, words[1]!.start, words[4]!.end)
ok('a divisao automatica nao separa "a espada"', divide[0] !== 3, String(divide[0]))
ok('a fronteira e o comeco da fala, nao o meio da pausa', perto(boundariesFrom(words)[0]!.at, words[1]!.start, 1e-9))

// ---------------------------------------------------------- o ajuste antigo
const velho = { ...REGRAS_DA_LEGENDA_PADRAO, adiantar: 0.04 } as Record<string, unknown>
delete velho['noSom']
ok('o adiantar padrao antigo vira zero', regrasDaLegendaSchema.parse(velho).adiantar === 0)
ok('outro valor dele fica', regrasDaLegendaSchema.parse({ ...velho, adiantar: 0.1 }).adiantar === 0.1)
ok('40 ms escolhidos agora ficam', regrasDaLegendaSchema.parse({ ...velho, noSom: true }).adiantar === 0.04)

// ---------------------------------------------------------- o aviso
const cenas = [0, 1, 2, 3, 4].map((t) => cena(t, t + 1))
const leg = cenas.map((s) => ({ from: Math.round(s.start * VIDEO_FPS) + 2 }))
ok('projeto antigo desencontrado avisa', conferirSincronia(cenas, leg, { alinhado: true }).length === 1)
ok('depois de arrumado, nunca mais', conferirSincronia(cenas, leg, { alinhado: true, noSom: true }).length === 0)
ok('tudo junto nao avisa', conferirSincronia(cenas, cenas.map((s) => ({ from: Math.round(s.start * VIDEO_FPS) })), { alinhado: true }).length === 0)

console.log(falhas === 0 ? '\nTudo certo.' : `\n${falhas} falha(s).`)
process.exit(falhas === 0 ? 0 : 1)
