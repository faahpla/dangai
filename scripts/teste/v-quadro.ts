/**
 * (2.31) O QUADRO DA LISTA: onde cada item e dito, o que esta aceso em cada
 * clipe, os paineis, e os capitulos do YouTube. So as contas.
 */
import assert from 'node:assert/strict'
import { acharNaFala, caixasDoQuadro, capitulosDo, clipeDoItem, fotoNoPainel, quadroDaListaSchema, quadroNoClipe, relogio, textoDosCapitulos } from '../../shared/quadro'

const ok = (nome: string, f: () => void): void => {
  f()
  console.log(`ok  ${nome}`)
}
/** Uma fala inventada: 0,3 s por palavra, e o ponto deixa um respiro. */
function falar(texto: string): { text: string; start: number; end: number }[] {
  let t = 0
  return texto.split(/\s+/).map((text) => {
    const w = { text, start: t, end: t + 0.28 }
    t += /[.!?]$/.test(text) ? 1 : 0.3
    return w
  })
}
const em = (p: { text: string; start: number }[], palavra: string, vez = 0): number => p.filter((x) => x.text.startsWith(palavra))[vez]!.start

const LISTA = falar(
  'Hoje tem garoto, forma negra e união de uma vez só. O corpo dele pagou por cada uma e ninguém percebeu isso até agora. ' +
    'A primeira é o Garoto Sem Magia. Nenhum chifre e nenhum poder, só vontade de vencer todo mundo ali. ' +
    'A segunda é a Forma Negra. Nasce um chifre e ele não manda em mais nada, quem manda é o demônio. ' +
    'Diferente da forma negra, a União Demoníaca tem quatro chifres. Só que dura cinco minutos e depois ele cai no chão.',
)

ok('acha cada item na ordem, e a abertura que cita todos nao engana', () => {
  const r = acharNaFala(['Garoto sem magia', 'Forma Negra', 'União Demoníaca'], LISTA)
  // "A primeira" (o ordinal) ou o nome: os dois caem na mesma frase.
  assert.ok(r[0] && Math.abs(r[0].frase - em(LISTA, 'primeira') + 0.3) < 1e-6)
  assert.ok(r[1] && r[1].at >= em(LISTA, 'segunda') - 1e-6 && r[1].at <= em(LISTA, 'Forma') + 1e-6)
  assert.equal(r[2]?.at, em(LISTA, 'União'))
})
ok('sem acento, com outra caixa, e o que ele nao diz fica em branco', () => {
  const r = acharNaFala(['forma negra', 'uniao demoniaca', 'Zetten'], LISTA)
  assert.ok(r[0] && r[1] && r[1].at > r[0].at)
  assert.equal(r[2], null)
  assert.deepEqual(acharNaFala(['a', 'b'], []), [null, null])
})
ok('lista comprida nao trava a conta', () => {
  const p = falar(Array.from({ length: 3000 }, (_, i) => `nome${i % 30} fala`).join(' '))
  const t = Date.now()
  acharNaFala(Array.from({ length: 30 }, (_, i) => `nome${i}`), p)
  assert.ok(Date.now() - t < 1500, `${Date.now() - t} ms`)
})
ok('o clipe acende no nome e acaba num corte perto', () => {
  const c = clipeDoItem({ at: 10, frase: 9 }, [2, 11.6, 14], 60)
  assert.deepEqual([c.at, +c.em.toFixed(3), +c.dur.toFixed(3)], [9, 1, 2.6])
  // Nome longe do comeco da frase: entra logo antes dele.
  assert.equal(clipeDoItem({ at: 10, frase: 5 }, [], 60).at, 9.4)
  // No comeco do video nao da para entrar antes.
  const z = clipeDoItem({ at: 0.2, frase: 0.2 }, [], 60)
  assert.deepEqual([z.at, z.em], [0, 0.2])
})

const quadro = quadroDaListaSchema.parse({ titulo: 'Formas', itens: ['a', 'b', 'c'].map((id) => ({ id, nome: `Item ${id}` })) })
const clipe = (id: string, at: number, item: string | null, dur = 2) => ({ id, at, dur, quadro: { item, em: 0.6 } })
ok('aceso = o que os clipes de antes acenderam; mover um clipe refaz a conta', () => {
  const l = [clipe('0', 0, null), clipe('1', 5, 'a'), clipe('2', 10, 'b'), clipe('3', 20, 'c')]
  const e = (id: string, lista = l) => quadroNoClipe(quadro, lista, id)!
  assert.deepEqual(e('0').itens.map((i) => i.aceso), [false, false, false])
  assert.equal(e('0').atual, -1)
  assert.deepEqual([e('2').atual, ...e('2').itens.map((i) => i.aceso)], [1, true, false, false])
  assert.deepEqual(e('3', [l[0]!, l[1]!, { ...l[2]!, at: 30 }, l[3]!]).itens.map((i) => i.aceso), [true, false, false])
  assert.equal(quadroNoClipe(quadro, [{ id: 'x', at: 0 }], 'x'), null)
})
ok('dois quadros colados seguem direto: um nao fecha e o outro nao abre', () => {
  const l = [clipe('0', 3, null, 2), clipe('1', 5, 'a', 2), clipe('2', 9, 'b')]
  assert.deepEqual([quadroNoClipe(quadro, l, '0')!.entra, quadroNoClipe(quadro, l, '0')!.sai], [true, false])
  assert.deepEqual([quadroNoClipe(quadro, l, '1')!.entra, quadroNoClipe(quadro, l, '1')!.sai], [false, true])
})

ok('os paineis cobrem o quadro sem furo, em pe e deitado, de 2 a 30', () => {
  for (const [W, H] of [[1920, 1080], [1080, 1920]] as const)
    for (let n = 2; n <= 30; n++)
      for (const atual of [-1, 0, n - 1, Math.floor(n / 2)])
        for (const abre of [0, 0.5, 1]) {
          const c = caixasDoQuadro(n, W, H, atual, abre, 0, 8)
          assert.equal(c.length, n)
          assert.ok(c.every((k) => k.w > 40 && k.h > 40 && k.x > -1e-6 && k.y > -1e-6 && k.x + k.w < W + 1e-6 && k.y + k.h < H + 1e-6), `${n} ${atual} ${W}`)
          const area = c.reduce((a, k) => a + k.w * k.h, 0)
          assert.ok(area > W * H * 0.93 && area <= W * H + 1, `area ${n}: ${area / (W * H)}`)
          if (atual >= 0 && abre === 1) assert.ok(c[atual]!.w * c[atual]!.h > (W * H) / n, 'o da vez fica maior')
        }
})
ok('no fim o painel da vez e o quadro inteiro, e os outros estao fora', () => {
  for (const [W, H] of [[1920, 1080], [1080, 1920]] as const)
    for (const n of [2, 5, 9, 23]) {
      const c = caixasDoQuadro(n, W, H, 1, 1, 1, 8)
      const eu = c[1]!
      assert.ok(Math.abs(eu.x) < 1e-6 && Math.abs(eu.y) < 1e-6 && Math.abs(eu.w - W) < 1e-6 && Math.abs(eu.h - H) < 1e-6)
      c.forEach((k, i) => i !== 1 && assert.ok(k.x >= W - 1e-6 || k.x + k.w <= 1e-6 || k.y >= H - 1e-6 || k.y + k.h <= 1e-6, `${n}/${i} ficou na tela`))
    }
})
ok('a foto cobre o painel, com o rosto dentro; no quadro inteiro e a cena inteira', () => {
  const img = { largura: 1920, altura: 1080, rosto: { x: 0.8, y: 0.3 } }
  for (const [w, h] of [[380, 1080], [900, 400], [1920, 1080]] as const) {
    const f = fotoNoPainel(img, w, h)
    assert.ok(f.x <= 1e-6 && f.y <= 1e-6 && f.x + f.w >= w - 1e-6 && f.y + f.h >= h - 1e-6)
    const rx = f.x + 0.8 * f.w
    assert.ok(rx > 0 && rx < w)
  }
  assert.deepEqual(fotoNoPainel(img, 1920, 1080), { x: 0, y: 0, w: 1920, h: 1080 })
})

ok('os capitulos: 0:00 primeiro, e o aviso quando o YouTube nao aceitaria', () => {
  const l = [clipe('1', 25, 'a'), clipe('2', 70, 'b'), clipe('3', 3700, 'c')]
  const r = capitulosDo(quadro, l, [], 4000)
  assert.equal(textoDosCapitulos(r.capitulos), '0:00 Introdução\n0:25 Item a\n1:10 Item b\n1:01:40 Item c')
  assert.equal(r.falta, null)
  // O primeiro item logo no comeco vira o 0:00.
  assert.deepEqual(capitulosDo(quadro, [clipe('1', 4, 'a'), clipe('2', 30, 'b'), clipe('3', 60, 'c')], [], 90).capitulos[0], { at: 0, nome: 'Item a' })
  assert.match(capitulosDo(quadro, [clipe('1', 4, 'a'), clipe('2', 30, 'b')], [], 90).falta!, /3 ou mais/)
  assert.match(capitulosDo(quadro, [clipe('1', 20, 'a'), clipe('2', 24, 'b'), clipe('3', 60, 'c')], [], 90).falta!, /menos de 10/)
  // Sem lista: os marcadores com nome.
  assert.equal(textoDosCapitulos(capitulosDo(null, [], [{ at: 40, nota: 'Parte 2' }, { at: 15, nota: 'Parte 1' }, { at: 50, nota: '' }], 100).capitulos), '0:00 Introdução\n0:15 Parte 1\n0:40 Parte 2')
  assert.deepEqual(capitulosDo(null, [], [], 100), { capitulos: [], falta: null })
  assert.equal(relogio(59.99), '0:59')
})
