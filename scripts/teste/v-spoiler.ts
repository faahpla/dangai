/**
 * (2.32) O alerta de spoiler: a tinta esconde a troca, a palavra nunca sai da
 * tela, o capitulo sai da fala, e o selo no canto nao conta como arte.
 * npx tsx --tsconfig tsconfig.node.json scripts/teste/v-spoiler.ts
 */
import assert from 'node:assert/strict'
import { ordemDaMescla, type PassoDaMescla } from '../../shared/mescla'
import { INFO_DO_MODELO, MODELOS_DE_MOTION, motionDoClipeSchema, novoMotion, temBotaoProprio } from '../../shared/motion'
import { sugestoesDoRoteiro } from '../../shared/onde-cabe'
import { ALERTA_SEC, ALTURA_DA_PALAVRA, alertaEmSegundos, alturaComRosto, BATE, BATE_SEC, capituloDaFala, emManga, escreverCapitulo, lugaresDoSpoiler, momentoDoSpoiler, quadrosDoAlerta, QUADROS_DO_ALERTA, SOBE_E_DESCE, temSelo, tintaDoSpoiler } from '../../shared/spoiler'

const ok = (nome: string, f: () => void): void => {
  f()
  console.log(`ok  ${nome}`)
}
const fala = (t: string, de = 0): { text: string; start: number; end: number }[] => t.split(' ').map((text, i) => ({ text, start: de + i * 0.3, end: de + i * 0.3 + 0.25 }))

ok('o video so vira manga, e so volta, com a tinta cobrindo a tela inteira', () => {
  for (const dura of [30, QUADROS_DO_ALERTA, 69, 70, 200, 1000]) {
    let antes = false
    let trocas = 0
    for (let q = 0; q < dura; q++) {
      const m = momentoDoSpoiler(q, dura)
      const agora = emManga(m)
      if (agora !== antes) {
        trocas++
        assert.ok(tintaDoSpoiler(m)?.cheia || tintaDoSpoiler(momentoDoSpoiler(q - 1, dura))?.cheia, `duracao ${dura}, quadro ${q}: trocou a vista`)
      }
      antes = agora
    }
    assert.equal(antes, false, `duracao ${dura}: acabou ainda em manga`)
    assert.equal(trocas, 2, `duracao ${dura}`)
  }
})

ok('a tela so fecha duas vezes: na entrada e na saida (nada de piscar)', () => {
  const cheias = Array.from({ length: 200 }, (_, q) => tintaDoSpoiler(momentoDoSpoiler(q, 200))?.cheia ?? false)
  assert.equal(cheias.filter((c, i) => c && !cheias[i - 1]).length, 2)
})

ok('o som bate no quadro em que a palavra bate', () => {
  const quadro = Math.round((BATE_SEC * 24000) / 1001)
  assert.equal(momentoDoSpoiler(quadro, 58).d, BATE)
  assert.equal(momentoDoSpoiler(quadro - 1, 58).d, BATE - 1)
})

ok('clipe comprido: o alerta dura o mesmo, e o resto e do selo', () => {
  assert.equal(quadrosDoAlerta(QUADROS_DO_ALERTA + 5), QUADROS_DO_ALERTA + 5) // sobra pouco: nao vale um selo
  assert.equal(quadrosDoAlerta(500), QUADROS_DO_ALERTA)
  assert.equal(temSelo(ALERTA_SEC), false)
  assert.equal(temSelo(10), true)
  assert.ok(Math.abs(alertaEmSegundos(10) - ALERTA_SEC) < 1e-9)
  assert.equal(momentoDoSpoiler(QUADROS_DO_ALERTA, 500).fase, 'selo')
})

ok('a palavra cabe na tela, em pe e deitada, em qualquer altura e com qualquer palavra', () => {
  for (const [W, H] of [[1080, 1920], [1920, 1080]] as const)
    for (const palavra of ['SPOILER', 'CUIDADO', 'SÓ NO MANGÁ', 'EI'])
      for (let y = SOBE_E_DESCE.min - 20; y <= SOBE_E_DESCE.max + 20; y += 2) {
        const l = lugaresDoSpoiler(palavra, W, H, y)
        const a = (Math.abs(l.gira) * Math.PI) / 180
        const meiaL = (l.largura * l.escala) / 2
        const meiaA = (l.h * l.escala) / 2
        const x = meiaL * Math.cos(a) + meiaA * Math.sin(a)
        const v = meiaL * Math.sin(a) + meiaA * Math.cos(a)
        assert.ok(l.x - x > 0 && l.x + x < W && l.y - v > 0 && l.y + v < H, `${palavra} ${W}x${H} y=${y}`)
      }
})

ok('com ele na tela dividida, a palavra mora na emenda', () => {
  for (const divisao of [0.4, 0.5, 0.6]) {
    assert.ok(Math.abs(ALTURA_DA_PALAVRA + alturaComRosto('baixo', divisao) / 100 - (1 - divisao)) <= 0.06)
    assert.ok(Math.abs(ALTURA_DA_PALAVRA + alturaComRosto('cima', divisao) / 100 - divisao) <= 0.06)
  }
  assert.equal(alturaComRosto(null, 0.5), 0)
})

ok('o capitulo sai da fala, e numero de outra coisa nao', () => {
  assert.equal(capituloDaFala(fala('isso acontece no capítulo 104 do mangá'), 0.5), 104)
  assert.equal(capituloDaFala(fala('são 104 demônios no mangá'), 0.5), null)
  assert.equal(capituloDaFala(fala('no capítulo 104', 100), 0), null) // longe demais
  assert.equal(escreverCapitulo(104), 'CAP. 104')
  assert.equal(escreverCapitulo(' volume 12 '), 'VOLUME 12')
  assert.equal(escreverCapitulo(''), '')
})

ok('as sugestoes da fala: um alerta so, no comeco da frase que fala do manga', () => {
  const f = fala('O Yami quase morreu ali. Só que no mangá ele volta mais forte. E o mangá explica tudo isso depois. Agora vamos ver quem ganha essa luta inteira de uma vez.')
  const s = sugestoesDoRoteiro(f, 12).filter((x) => x.modelo === 'spoiler')
  assert.equal(s.length, 1)
  assert.ok(Math.abs(s[0]!.at - f.find((w) => w.text === 'Só')!.start) < 0.06)
  assert.equal(sugestoesDoRoteiro(fala('O Yami quase morreu ali. Mas ele volta mais forte agora.'), 5).some((x) => x.modelo === 'spoiler'), false)
})

ok('e um motion que o projeto guarda, com botao proprio', () => {
  assert.ok(MODELOS_DE_MOTION.includes('spoiler'))
  assert.ok(temBotaoProprio('spoiler'))
  const m = novoMotion('spoiler')
  assert.deepEqual(motionDoClipeSchema.parse(JSON.parse(JSON.stringify(m))), m)
  assert.equal(m.titulo, 'SPOILER')
  assert.equal(novoMotion('spoiler', { corDeDestaque: '#00ff00', fonte: 'Inter' }).corDeDestaque, '#e8192c')
  assert.equal(INFO_DO_MODELO.spoiler.nome, 'Alerta de spoiler')
})

ok('a mescla aceita o passo', () => {
  const passos: { passo: PassoDaMescla; t: number }[] = [{ passo: { tipo: 'cena-fala', em: 2 }, t: 2 }, { passo: { tipo: 'spoiler', em: 4 }, t: 4 }]
  // A cena que fala empurra o video: o alerta tem de entrar antes dela.
  assert.deepEqual(ordemDaMescla(passos).map((x) => x.passo.tipo), ['spoiler', 'cena-fala'])
})
