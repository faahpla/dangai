/**
 * (2.26) O clean (a cena que se mexe), o equilibrio do video, as sugestoes do
 * roteiro e a area do TikTok/Reels/Shorts. Sem app aberto: so as contas.
 */
import assert from 'node:assert/strict'
import { areaDe, debaixoDe, faixasCobertas } from '../../shared/area-do-app'
import { cenaDoClean, cleanSemLegenda, contando, emBloco, fimNaPassagem, MODELOS_CLEAN, passoDe } from '../../shared/clean'
import { cabeMomento, encaixarNosCortes, equilibrioDo, versaoClean, type ClipeNaTela } from '../../shared/equilibrio'
import { emLetraAlta } from '../../shared/letras-do-cartaz'
import { INFO_DO_MODELO, motionDoClipeSchema, novoMotion } from '../../shared/motion'
import { circuloDePincel } from '../../shared/pincel'
import { sugestoesDoRoteiro } from '../../shared/onde-cabe'

const ok = (nome: string, f: () => void): void => {
  f()
  console.log(`ok  ${nome}`)
}
const perto = (a: number, b: number, e = 1e-6): boolean => Math.abs(a - b) <= e

ok('a cena comeca e termina inteira, e sempre cobre a janela dela', () => {
  for (const modelo of MODELOS_CLEAN)
    for (const deitado of [false, true])
      for (const composicao of ['esquerda', 'direita'])
        for (const tamanho of [0.6, 1, 1.5]) {
          const m = { modelo, tamanho, composicao, sair: true }
          const total = INFO_DO_MODELO[modelo].dur
          for (const t of [0, total]) {
            const c = cenaDoClean(m, t, total, deitado, 10, -20)
            assert.ok([c.x, c.y, c.dx, c.dy].every((v) => perto(v, 0)) && perto(c.w, 1) && perto(c.h, 1) && perto(c.escala, 1), `${modelo} em ${t}`)
          }
          for (let q = 0; q <= 60; q++) {
            const c = cenaDoClean(m, (q / 60) * total, total, deitado, 10, -20)
            // Onde a imagem cai, depois de escalar em volta do ponto e andar.
            const esq = c.cx - c.cx * c.escala + c.dx
            const topo = c.cy - c.cy * c.escala + c.dy
            assert.ok(esq <= c.x + 1e-9 && esq + c.escala >= c.x + c.w - 1e-9, `${modelo} descobre o lado no quadro ${q}`)
            assert.ok(topo <= c.y + 1e-9 && topo + c.escala >= c.y + c.h - 1e-9, `${modelo} descobre em cima ou embaixo no quadro ${q}`)
          }
        }
})

ok('o nome e o numero seguram o alto da imagem: as cabecas nao saem', () => {
  for (const modelo of ['nome', 'dado'] as const) {
    const c = cenaDoClean({ modelo, tamanho: 1, composicao: 'esquerda', sair: true }, 1.4, 2.6, true)
    const cortado = (c.y - (0.5 - 0.5 * c.escala + c.dy)) / c.escala
    assert.ok(cortado < 0.06, `${modelo} corta ${cortado.toFixed(3)} do alto`)
  }
})

ok('o numero conta com a cara do que ele escreveu', () => {
  assert.equal(contando('1.200', 0.4), '480')
  assert.equal(contando('12.500 fãs', 0.5), '6.250 fãs')
  assert.equal(contando('4,5x', 0.5), '2,2x')
  assert.equal(contando('R$ 90%', 1), 'R$ 90%')
  assert.equal(contando('sem numero', 0.3), 'sem numero')
  for (const c of '%+/$') assert.equal(emLetraAlta(c, 100).letras.length, 1, `a letra alta nao desenha ${c}`)
})

ok('o bloco de palavras nao perde nem parte palavra', () => {
  for (const t of ['magia', 'ele nunca teve chance contra o Licht', 'a b c d e f g h i j', 'Pneumoultramicroscopicossilicovulcanoconiotico']) {
    const l = emBloco(t, 9)
    assert.equal(l.join(' '), t)
    assert.ok(l.length <= 4)
  }
  assert.deepEqual(emBloco('  ', 9), [])
})

ok('a palavra janela acaba logo depois do corte', () => {
  assert.ok(perto(fimNaPassagem(10, 1.9, [10.5, 11.6, 14], 60), 1.8))
  assert.equal(fimNaPassagem(10, 1.9, [10.5, 14], 60), 1.9)
})

ok('o pincel: o mesmo desenho sempre, e o circulo e um circulo', () => {
  assert.deepEqual(circuloDePincel(9), circuloDePincel(9))
  for (let s = 0; s < 40; s++) {
    const raios = circuloDePincel(s).cerdas.flatMap((c) => [...c.d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => Math.hypot(Number(m[1]), Number(m[2]))))
    assert.ok(Math.min(...raios) > 0.8 && Math.max(...raios) < 1.22, `semente ${s}: ${Math.min(...raios)} a ${Math.max(...raios)}`)
  }
})

ok('qual passo, e de quantos', () => {
  assert.deepEqual(passoDe('2/5'), { n: 2, de: 5 })
  assert.deepEqual(passoDe('3 de 4'), { n: 3, de: 4 })
  assert.deepEqual(passoDe('7'), { n: 7, de: 0 })
  assert.deepEqual(passoDe(''), { n: 1, de: 0 })
})

ok('todo clean nasce valido e volta igual do arquivo', () => {
  for (const m of MODELOS_CLEAN) {
    const novo = novoMotion(m, { pagina: 'escura' })
    assert.equal(novo.pagina, 'escura')
    assert.deepEqual(motionDoClipeSchema.parse(JSON.parse(JSON.stringify(novo))), novo)
  }
  assert.ok(cleanSemLegenda('palavra') && !cleanSemLegenda('nome'))
})

// O short do Adam Smasher, de onde veio a queixa: quatro letras grandes em 20 s.
const video = { duracao: 85.6, formato: 'short' as const, comRosto: false }
const clipe = (id: string, modelo: string, at: number, dur: number): ClipeNaTela => ({ id, tipo: 'motion', at, dur, motion: { modelo, titulo: id } })
const smasher = [clipe('t', 'titulo', 16.95, 2.35), clipe('e', 'entrada', 19.3, 1.9), clipe('d', 'duelo', 26.1, 2.46), clipe('i', 'impacto', 34.39, 1.7), clipe('m', 'muro', 56.97, 1.6)]

ok('o equilibrio acha onde amontoou', () => {
  const e = equilibrioDo(smasher, video)
  assert.equal(e.cabem, 3)
  assert.equal(e.nivel, 'carregado')
  assert.ok(e.avisos.some((a) => a.id === 'e') && e.avisos.some((a) => a.id === 'i'))
  assert.ok(!e.avisos.some((a) => a.id === 'm'))
  assert.equal(equilibrioDo([], video).nivel, 'limpo')
})

ok('trocar os fortes colados pelo clean resolve', () => {
  const leve = smasher.map((c) => (c.id === 'e' || c.id === 'i' || c.id === 't' ? { ...c, motion: { ...c.motion!, modelo: 'nome' } } : c))
  const sem = equilibrioDo(leve.filter((c) => c.id !== 't'), video)
  assert.equal(sem.avisos.length, 0)
  assert.equal(sem.nivel, 'equilibrado')
})

ok('clean colado em clean tambem polui', () => {
  const e = equilibrioDo([clipe('a', 'nome', 10, 2.6), clipe('b', 'dado', 13, 2.6), clipe('c', 'fonte', 30, 2.6)], video)
  assert.deepEqual(e.avisos.map((a) => a.id), ['b'])
})

ok('onde cabe mais um momento', () => {
  const e = equilibrioDo([clipe('a', 'entrada', 10, 2)], video)
  assert.equal(cabeMomento(e, 14, 2, video).cabe, false)
  assert.equal(cabeMomento(e, 14, 2, video).aPartirDe, 22)
  assert.equal(cabeMomento(e, 30, 2, video).cabe, true)
})

ok('o momento forte encosta no corte, sem pular para a frente', () => {
  assert.deepEqual(encaixarNosCortes(10.2, 2.4, [10, 12.5, 15]), { at: 10, dur: 2.5 })
  assert.equal(encaixarNosCortes(9.8, 2.4, [10, 15]).at, 9.8)
})

ok('a versao clean leva o mesmo texto', () => {
  assert.deepEqual(versaoClean({ modelo: 'entrada', titulo: ' Adam  Smasher', apoio: 'Arasaka', extra: '' }), { modelo: 'nome', titulo: 'Adam Smasher', apoio: 'Arasaka', extra: '' })
  assert.equal(versaoClean({ modelo: 'nome', titulo: 'x', apoio: '', extra: '' }), null)
})

ok('as sugestoes saem do que foi dito, e com respiro', () => {
  const texto = 'Hoje a gente vai falar de poder. Isso muda tudo no mundo dos magos. Quem chega primeiro é o Asta, que treina sem parar. Depois o Asta volta e luta outra vez contra todo mundo que apareceu na frente dele. No capítulo 331 do mangá ele vence. Mas ninguém esperava o que veio depois disso tudo acontecer ali no fim da batalha final.'
  // Do manga: o alerta de spoiler, que ja leva o capitulo, toma o lugar da fonte. Sem a palavra, a fonte.
  for (const [dito, modelo, titulo] of [[texto, 'spoiler', 'SPOILER'], [texto.replace(' do mangá', ''), 'fonte', 'Capítulo 331']] as const) {
    const palavras = dito.split(' ').map((text, i) => ({ text, start: i * 0.4, end: i * 0.4 + 0.35 }))
    const s = sugestoesDoRoteiro(palavras, 30)
    assert.equal(s.filter((x) => x.titulo === 'Asta').length, 1)
    assert.deepEqual(s.filter((x) => x.modelo === 'fonte' || x.modelo === 'spoiler').map((x) => [x.modelo, x.titulo]), [[modelo, titulo]])
    // Por todas na tela nao pode fazer o medidor reclamar delas.
    const clipes = s.map((x, i) => clipe(`s${i}`, x.modelo, x.at, x.dur))
    assert.equal(equilibrioDo(clipes, { duracao: 30, formato: 'short', comRosto: true }).avisos.length, 0)
    assert.ok(s.every((x) => x.at >= 0 && x.at + x.dur <= 30.001))
  }
})

ok('a area dos apps', () => {
  for (const app of ['tiktok', 'reels', 'shorts'] as const) {
    assert.notEqual(debaixoDe({ x: 0.1, y: 0.92, w: 0.5, h: 0.04 }, app), null, `${app}: a descricao cobre o rodape`)
    assert.equal(debaixoDe({ x: 0.1, y: 0.4, w: 0.6, h: 0.1 }, app), null, `${app}: o meio esta livre`)
    assert.ok(areaDe(app).base > 0)
  }
  assert.ok(faixasCobertas('todos').length > 0)
})

console.log('v-clean: tudo certo')
