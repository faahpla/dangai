/**
 * (2.31) As funcoes da mescla do Long Form: o texto na palavra, o som preso
 * nele, a musica que para e volta. Sem app aberto: so as contas.
 */
import assert from 'node:assert/strict'
import { duracaoDoTrecho, textoDoClipeSchema, trechoDeAudioSchema, type TrechoDeAudioSalvo } from '../../shared/contract'
import { trechoSugerido } from '../../shared/cena-fala'
import { montarGigante } from '../../shared/letra-gigante'
import { ondeDiz, ordemDaMescla, type PassoDaMescla } from '../../shared/mescla'
import { musicasEm, pararMusica, silencioDaFala, vaosEm, voltarMusica } from '../../shared/parar-musica'
import { novaDistancia, seguirTextos } from '../../shared/som-preso'
import { falaDoTexto, fraseNaAgulha, horaDasPalavras, JEITOS_DO_TEXTO, letrasVisiveis, palavraAcesa, palavraNaAgulha, partesDoTexto } from '../../shared/texto'

const ok = (nome: string, f: () => void): void => {
  f()
  console.log(`ok  ${nome}`)
}
const perto = (a: number, b: number, e = 1e-6): boolean => Math.abs(a - b) <= e

/** Uma fala de mentira: cada palavra dura 0,3 s, e o ponto deixa 0,5 s de respiro. */
function falar(texto: string, comeca = 0): { text: string; start: number; end: number }[] {
  let t = comeca
  return texto.split(' ').map((text) => {
    const w = { text, start: t, end: t + 0.3 }
    t += /[.!?]$/.test(text) ? 0.8 : 0.32
    return w
  })
}
const FALA = falar('Asta nasceu sem magia. Mas o demônio dentro dele mudou tudo, e ninguém percebeu. Essa é a primeira forma.')

// ------------------------------------------------------------ o texto

ok('texto de projeto antigo le igual, e o asterisco dele continua sendo asterisco', () => {
  const t = textoDoClipeSchema.parse({ conteudo: 'nota *5*', animacao: 'digitar' })
  assert.equal(t.letra, 'fonte')
  assert.equal(t.tela, 0)
  assert.equal(t.brilho, 0)
  const { limpo, palavras } = partesDoTexto(t)
  assert.equal(limpo, 'nota *5*')
  assert.ok(palavras.every((p) => !p.destaque))
  assert.equal(letrasVisiveis(t, 0), 1)
})

ok('com cor de destaque, o asterisco some e a palavra acende', () => {
  const { limpo, palavras } = partesDoTexto({ conteudo: 'o *poder do* demônio', corDoDestaque: '#ffd400' })
  assert.equal(limpo, 'o poder do demônio')
  assert.deepEqual(palavras.map((p) => p.destaque), [false, true, true, false])
  assert.ok(palavras.every((p) => limpo.slice(p.inicio, p.fim) === p.texto))
})

ok('os jeitos prontos passam no contrato', () => {
  for (const j of JEITOS_DO_TEXTO) assert.deepEqual(textoDoClipeSchema.parse({ ...j.patch, conteudo: 'x' }).letra, j.patch.letra)
})

ok('a palavra da agulha: pula as miudas, sem pontuacao, e nao passa da frase', () => {
  const p = palavraNaAgulha(FALA, FALA[5]!.start + 0.05)!
  assert.equal(p.texto, 'demônio')
  assert.ok(perto(p.at, FALA[6]!.start))
  assert.ok(p.ate - p.at >= 0.799 && p.ate - p.at <= 1.201)
  assert.equal(palavraNaAgulha(FALA, FALA[3]!.start)!.texto, 'magia')
  assert.equal(palavraNaAgulha([], 1), null)
  const conta = 'Tem um limite: cinco minutos. Eram 5, talvez. A quarta é dele'.split(' ').map((text, k) => ({ text, start: k * 0.4, end: k * 0.4 + 0.35 }))
  assert.equal(palavraNaAgulha(conta, 1.25)!.texto, 'cinco minutos')
  assert.equal(palavraNaAgulha(conta, 2.45)!.texto, '5')
  assert.equal(palavraNaAgulha(conta, 3.65)!.texto, 'quarta')
})

ok('a frase da agulha: de ponto a ponto; comprida demais, entre as virgulas', () => {
  assert.equal(fraseNaAgulha(FALA, 0.4)!.texto, 'Asta nasceu sem magia')
  const pedaco = fraseNaAgulha(FALA, FALA[6]!.start, 8)!
  assert.equal(pedaco.texto, 'Mas o demônio dentro dele mudou tudo')
  assert.ok(perto(pedaco.at, FALA[4]!.start))
  const semVirgula = fraseNaAgulha(falar('a b c d e f g h i j k l m n o p'), 0.7, 5)!
  assert.equal(semVirgula.texto.split(' ').length, 5)
})

ok('cada palavra acende na hora da voz, e fora da fala o passo e certo', () => {
  const t = textoDoClipeSchema.parse({ conteudo: 'nasceu sem *magia*', animacao: 'fala', corDoDestaque: '#ffd400' })
  const at = FALA[1]!.start
  const horas = horaDasPalavras('fala', 3, falaDoTexto(t, at, 1.5, FALA), 1.5)
  horas.forEach((h, i) => assert.ok(Math.abs(at + h - FALA[1 + i]!.start) <= 0.08, `palavra ${i}`))
  assert.equal(falaDoTexto({ ...t, conteudo: 'nada a ver aqui' }, at, 1.5, FALA), null)
  assert.equal(falaDoTexto({ ...t, animacao: 'nenhuma' }, at, 1.5, FALA), null)
  assert.deepEqual(horaDasPalavras('uma', 4, null, 2), [0, 0.5, 1, 1.5])
  assert.equal(horaDasPalavras('uma', 2, [0.4, 0.9], 2)[0], 0, 'a primeira nunca deixa a tela vazia')
  const h = horaDasPalavras('fala', 3, [0.5, 0.2, 0.8], 2)
  assert.ok(h.every((v, i) => i === 0 || v >= h[i - 1]!))
  assert.equal(palavraAcesa(h, 0.1), -1)
  assert.equal(palavraAcesa(h, 5), 2)
})

ok('o gigante cabe no espaco, em pe e deitado, com qualquer palavra', () => {
  for (const [W, H] of [[1920, 1080], [1080, 1920]] as const)
    for (const texto of ['Não', 'DEMÔNIO', 'Modo Demônio', 'a', 'Anti-magia', 'A forma que ninguém esperava ver', 'Ação é tudo'])
      for (const altura of [0.15, 0.62, 1]) {
        const g = montarGigante([texto.split(' ')], W * 0.86, H * altura)
        assert.ok(g.largura * g.escala <= W * 0.86 + 0.5, `${texto} passa do lado`)
        assert.ok(g.altura * g.escala <= H * altura + 0.5, `${texto} passa da altura`)
        assert.ok(g.h >= 73.9 && g.h <= 270.1, `${texto}: letra de ${g.h}`)
        assert.equal(g.palavras.length, texto.split(' ').length)
      }
  const duas = montarGigante([['Modo'], ['Demônio']], 1600, 700)
  assert.ok(duas.palavras[1]!.y > duas.palavras[0]!.y, 'o Enter dele quebra a linha')
})

// ------------------------------------------------------------- os sons

const som = (p: Partial<TrechoDeAudioSalvo> & { id: string }): TrechoDeAudioSalvo =>
  trechoDeAudioSchema.parse({ path: `${p.id}.mp3`, fileName: p.id, faixa: 0, at: 0, durationSec: 120, gainDb: 0, fadeInSec: 0, fadeOutSec: 0, ...p })

ok('o som preso anda com o texto, sai com ele, e procura faixa livre', () => {
  const lista = [som({ id: 'musica' }), som({ id: 'golpe', faixa: 1, at: 4.9, durationSec: 1, presoA: { id: 't1', depois: -0.1 } }), som({ id: 'outro', faixa: 1, at: 9, durationSec: 1 })]
  assert.equal(seguirTextos(lista, [{ id: 't1', at: 5 }]), lista, 'nada mudou: a mesma lista')
  const andou = seguirTextos(lista, [{ id: 't1', at: 9.3 }])
  const g = andou.find((t) => t.id === 'golpe')!
  assert.ok(perto(g.at, 9.2))
  assert.equal(g.faixa, 2, 'nao passa por cima do som que ja estava ali')
  assert.deepEqual(seguirTextos(lista, []).map((t) => t.id), ['musica', 'outro'])
  const mexido = novaDistancia(lista.map((t) => (t.id === 'golpe' ? { ...t, at: 5.4 } : t)), [{ id: 't1', at: 5 }])
  assert.ok(perto(mexido.find((t) => t.id === 'golpe')!.presoA!.depois, 0.4))
})

ok('a musica para e volta no ponto em que estaria', () => {
  const m = som({ id: 'm', at: 2, inicioSec: 10, durationSec: 100, fadeInSec: 1, fadeOutSec: 2 })
  const golpe = som({ id: 'golpe', faixa: 1, at: 19, durationSec: 2 })
  const r = pararMusica([m, golpe], 20, 23)
  assert.equal(r.length, 3)
  const [a, b] = r as TrechoDeAudioSalvo[]
  assert.ok(perto(a!.at + duracaoDoTrecho(a!), 20))
  assert.equal(b!.at, 23)
  assert.ok(perto(b!.inicioSec - 10, 23 - 2), 'continua como se nunca tivesse parado')
  assert.ok(perto(b!.at + duracaoDoTrecho(b!), 92), 'termina onde terminava')
  assert.equal(a!.fadeInSec, 1)
  assert.equal(b!.fadeOutSec, 2)
  assert.equal(r[2], golpe, 'o efeito continua')
  assert.equal(vaosEm(r, 21).length, 1)
  assert.equal(vaosEm(r, 30).length, 0)
  const [junta] = voltarMusica(r, 21)
  assert.deepEqual({ ...junta, usarSec: duracaoDoTrecho(junta!) }, { ...m, usarSec: duracaoDoTrecho(m) })
})

ok('nas pontas nao sobra migalha, e som curto nao e musica', () => {
  const m = som({ id: 'm', at: 5, durationSec: 30 })
  assert.equal(pararMusica([m], 5.05, 8).length, 1)
  assert.equal(pararMusica([m], 30, 34.95).length, 1)
  // O silencio acaba um instante antes da troca de musica: ela nao volta so para sumir.
  assert.equal(pararMusica([m], 30, 34.2).length, 1)
  assert.equal(pararMusica([m], 30, 33).length, 2)
  const lista = [som({ id: 'curto', at: 0, durationSec: 6 })]
  assert.equal(musicasEm(lista, 1).length, 0)
  assert.equal(pararMusica(lista, 1, 3), lista)
  assert.equal(pararMusica([m], 10, 10.1).length, 1, 'silencio curto demais nao abre')
  // Dois pedacos cortados com o C, sem buraco: nao e silencio.
  assert.equal(vaosEm([som({ id: 'a', durationSec: 30, usarSec: 10 }), som({ id: 'b', path: 'a.mp3', durationSec: 30, at: 10, inicioSec: 10 })], 10).length, 0)
})

ok('o silencio vai da palavra da agulha ate a frase seguinte', () => {
  const s = silencioDaFala(FALA, FALA[2]!.start + 0.1, 60)
  assert.ok(perto(s.de, FALA[2]!.start - 0.03))
  assert.ok(perto(s.ate, FALA[4]!.start))
  assert.deepEqual(silencioDaFala([], 3, 60), { de: 3, ate: 4.5 })
  assert.ok(silencioDaFala(FALA, FALA.at(-1)!.start, 60).ate >= FALA.at(-1)!.end)
})

ok('a mescla em lista acha a palavra, com acento, ponto e a vez certa', () => {
  const fala = [{ text: 'A', start: 0 }, { text: 'União', start: 1 }, { text: 'Demoníaca,', start: 2 }, { text: 'o', start: 3 }, { text: 'guarda-chuva.', start: 4 }, { text: 'União', start: 5 }, { text: 'completa!', start: 6 }]
  assert.equal(ondeDiz('uniao', fala), 1)
  assert.equal(ondeDiz('União', fala, 2), 5)
  assert.equal(ondeDiz('união completa', fala), 5)
  assert.equal(ondeDiz('guarda chuva', fala), 4)
  assert.equal(ondeDiz('chuva', fala), 4)
  assert.equal(ondeDiz('forma negra', fala), null)
  assert.equal(ondeDiz('...', fala), null)
})

ok('quem empurra o video vai por ultimo, do fim para o comeco', () => {
  const p = (tipo: 'cena-fala' | 'texto', t: number, ver = false): { passo: PassoDaMescla; t: number } => ({ passo: (tipo === 'texto' ? { tipo, em: t, jeito: 'gigante' } : { tipo, em: t, ver }) as PassoDaMescla, t })
  const o = ordemDaMescla([p('cena-fala', 5), p('texto', 40), p('cena-fala', 30), p('cena-fala', 2, true), p('texto', 1)])
  assert.deepEqual(o.map((x) => x.t), [40, 2, 1, 30, 5])
})

ok('a cena que fala comeca de onde o clipe parou', () => {
  const cenas = [{ durationSec: 4 }, { durationSec: 3 }]
  assert.deepEqual(trechoSugerido({ cenas, falas: [] }, 1.5), { de: 1.5, ate: 4 })
  assert.equal(trechoSugerido({ cenas, falas: [] }, 3.9).de, 4, 'quase no fim: comeca na cena seguinte')
  assert.deepEqual(trechoSugerido({ cenas: [{ durationSec: 4 }], falas: [] }, 3.9), { de: 0, ate: 4 })
})
