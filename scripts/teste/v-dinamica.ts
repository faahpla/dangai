/**
 * (2.26) A dinamica entre ele, a tela dividida e o anime (shared/dinamica.ts):
 * a troca no tempo, os blocos que se partem e se juntam, e a sugestao.
 */
import assert from 'node:assert/strict'
import { sceneSchema, type ScenePlan } from '../../shared/contract'
import { blocosParaSugerir, divisaoDele, divisaoNoFormato, instanteDaTroca, modoDoLugar, pintarATela, sugerirATela, trechosDaTela } from '../../shared/dinamica'

const ok = (nome: string, f: () => void): void => {
  f()
  console.log(`ok  ${nome}`)
}
const tempos = [0, 3, 7, 10, 16]
const images = tempos.slice(1).map((_, i) => ({ id: `i${i}`, path: `c${i}.mp4` }))
const cena = (i: number, extra = {}): unknown => ({ imageIndex: i, imageIndexB: null, start: tempos[i], end: tempos[i + 1], effect: 'zoom-in', intensity: 0.1, transitionIn: 'cut', sourceStart: 1, ...extra })
const plan = { scenes: images.map((_, i) => sceneSchema.parse(cena(i))) } as ScenePlan
const lugares = (p: ScenePlan): string[] => p.scenes.map((c) => `${c.start.toFixed(1)} ${c.rosto ?? '-'}`)
const seguido = (p: ScenePlan): void => {
  assert.equal(p.scenes[0]!.start, 0)
  p.scenes.forEach((c, i) => assert.ok(c.end > c.start && (i === 0 || p.scenes[i - 1]!.end === c.start), `buraco no bloco ${i}`))
}

ok('a troca no meio do bloco parte so ele, e o clipe continua de onde estava', () => {
  const r = pintarATela(plan, images, 5, 10, 'baixo')
  assert.deepEqual(lugares(r.plan), ['0.0 -', '3.0 -', '5.0 baixo', '7.0 baixo', '10.0 -'])
  assert.equal(r.plan.scenes[2]!.sourceStart, 3)
  assert.equal(r.images.length, 5)
  r.plan.scenes.forEach((c, i) => assert.equal(c.imageIndex, i))
  assert.deepEqual(r.blocos, [2, 3])
  seguido(r.plan)
})

ok('voltar atras devolve os mesmos blocos: nao sobra corte', () => {
  const ida = pintarATela(plan, images, 5, 10, 'baixo')
  const meio = pintarATela(ida.plan, ida.images, 5, 10, 'cheio')
  assert.equal(meio.plan.scenes.length, 5)
  const volta = pintarATela({ ...meio.plan, scenes: meio.plan.scenes.map((c) => ({ ...c, rosto: c.rosto ?? ('nenhum' as const) })) }, meio.images, 5, 10, 'nenhum')
  assert.deepEqual(volta.plan.scenes.map((c) => c.start), [0, 3, 7, 10])
  assert.deepEqual(volta.images.map((x) => x.id), images.map((x) => x.id))
  volta.plan.scenes.forEach((c, i) => assert.equal(c.imageIndex, i))
})

ok('corte em que ele mexeu depois nao se junta', () => {
  const ida = pintarATela(plan, images, 5, 7, 'baixo')
  const mexido = { ...ida.plan, scenes: ida.plan.scenes.map((c, i) => ({ ...c, rosto: 'baixo' as const, ...(i === 2 ? { escala: 1.5 } : {}) })) }
  assert.equal(pintarATela(mexido, ida.images, 5, 7, 'baixo').plan.scenes.length, 5)
})

ok('nada de lasca, e trancada vale o bloco inteiro', () => {
  assert.equal(pintarATela(plan, images, 3.05, 7, 'cheio').plan.scenes.length, 4)
  const t = pintarATela(plan, images, 5, 10, 'cheio', true)
  assert.deepEqual(lugares(t.plan), ['0.0 -', '3.0 cheio', '7.0 cheio', '10.0 -'])
})

ok('a escolha dele continua no mesmo bloco', () => {
  const r = pintarATela(plan, images, 5, 7, 'cheio')
  assert.deepEqual([0, 1, 2, 3].map(r.paraOnde), [0, 1, 3, 4])
})

ok('mil trocas ao acaso: sem buraco, sem imagem solta, sem amontoar cortes', () => {
  let p: { plan: ScenePlan; images: { id: string; path: string }[] } = { plan, images }
  let s = 7
  const r = (): number => (s = (s * 16807) % 2147483647) / 2147483647
  for (let i = 0; i < 1000; i++) {
    const de = r() * 15
    p = pintarATela(p.plan, p.images, de, Math.min(16, de + 0.3 + r() * 5), (['cheio', 'baixo', 'nenhum'] as const)[Math.floor(r() * 3)]!)
    seguido(p.plan)
    assert.equal(new Set(p.plan.scenes.map((c) => c.imageIndex)).size, p.images.length)
    assert.ok(p.plan.scenes.every((c) => p.images[c.imageIndex]!.path === `c${tempos.findIndex((t, n) => c.start >= t && c.start < tempos[n + 1]!)}.mp4`))
  }
  const fim = pintarATela(p.plan, p.images, 0, 16, 'cheio')
  assert.equal(fim.plan.scenes.length, 4)
})

ok('a troca cai no corte perto, senao no comeco da palavra', () => {
  const w = [4.1, 4.6, 5.2].map((start) => ({ start }))
  assert.equal(instanteDaTroca(4.2, [4.3, 9], w), 4.3)
  assert.equal(instanteDaTroca(4.7, [9], w), 4.6)
  assert.equal(instanteDaTroca(7, [9], w), 7)
  // Tocando, a mao chega atrasada: a palavra que ja comecou ganha da seguinte.
  assert.equal(instanteDaTroca(5.05, [9], w), 5.2)
  assert.equal(instanteDaTroca(5.05, [9], w, true), 4.6)
})

ok('a divisao que ele ja usa', () => {
  assert.equal(divisaoDele(['cheio', 'cima', undefined, 'cima', 'baixo'], false), 'cima')
  assert.equal(divisaoDele([], false), 'baixo')
  assert.equal(divisaoDele([], true), 'direita')
})

ok('virar o video vira a divisao, e voltar devolve', () => {
  const l = ['nenhum', 'cheio', 'cima', 'baixo', 'janela'] as const
  assert.deepEqual(l.map((x) => divisaoNoFormato(x, true)), ['nenhum', 'cheio', 'esquerda', 'direita', 'janela'])
  assert.deepEqual(l.map((x) => divisaoNoFormato(divisaoNoFormato(x, true), false)), [...l])
})

ok('a sugestao: as tres telas, sem piscar, sem repetir demais, e ele no fim', () => {
  // 40 s, blocos de ~1,4 s, frase nova a cada tres blocos; sem cena no comeco e numa frase do meio.
  const blocos = Array.from({ length: 28 }, (_, i) => ({ de: i * 1.4, ate: (i + 1) * 1.4, temCena: i > 1 && i !== 12 && i !== 13, comecaFrase: i % 3 === 0, virada: i === 24 }))
  const l = sugerirATela(blocos, 'baixo', 'short')
  blocos.forEach((b, i) => assert.ok(b.temCena || l[i] === 'cheio', 'sem cena so cabe ele'))
  const t = trechosDaTela(blocos.map((b, i) => ({ de: b.de, ate: b.ate, lugar: l[i]!, falta: false })))
  assert.deepEqual(new Set(t.map((x) => modoDoLugar(x.lugar))), new Set(['eu', 'dividido', 'anime']))
  assert.equal(t.at(-1)!.lugar, 'cheio')
  for (const x of t) {
    const dura = x.ate - x.de
    assert.ok(dura >= 1.3, `pisca em ${x.de}`)
    assert.ok(dura <= 6.5, `parado ${dura} s em ${x.de}`)
  }
  t.forEach((x, i) => assert.ok(i === 0 || modoDoLugar(t[i - 1]!.lugar) !== modoDoLugar(x.lugar)))
})

ok('um bloco comprido a frente faz trocar antes dele', () => {
  const l = sugerirATela([[0, 2.8, false], [2.8, 4.8, true], [4.8, 9.4, true], [9.4, 12, true]].map(([de, ate, temCena]) => ({ de: de as number, ate: ate as number, temCena: temCena as boolean, comecaFrase: de === 2.8, virada: false })), 'baixo', 'short')
  assert.deepEqual(l, ['cheio', 'baixo', 'nenhum', 'baixo'])
})

ok('a fala diz onde a frase comeca e onde ela vira', () => {
  const w = 'Ele vence. Só que ninguém viu. Fim'.split(' ').map((text, i) => ({ text, start: i }))
  const b = blocosParaSugerir([[0, 2], [2, 4], [4, 6], [6, 7]].map(([de, ate]) => ({ de: de!, ate: ate!, temCena: true })), w)
  assert.deepEqual(b.map((x) => x.comecaFrase), [true, true, false, true])
  assert.deepEqual(b.map((x) => x.virada), [false, true, false, false])
})

console.log('v-dinamica: tudo certo')
