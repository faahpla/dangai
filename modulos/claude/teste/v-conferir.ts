/**
 * [claude] O conferir sem app (a parte que julga; as medidas chegam prontas):
 *
 * - cada regra dispara no caso dela e fica quieta no caso bom: repetido (o do gancho pode
 *   voltar uma vez; a continuacao de uma cena dividida nao conta), congela (as duas metades;
 *   erro so quando passa do fim), close sem grid, grid com a mesma pessoa, vizinhas, cena
 *   longa parada (camera livre nao conta), gancho, seta sem Ping, musica trocando, volume;
 * - medida que falta = a regra fica de fora (e o resumo diz), nada inventado;
 * - o fim do gancho: secao do recap > imagens "Gancho" > 1a frase > 5 s;
 * - a conta do vizinhas.py (dif e histograma).
 *
 * npx esbuild modulos/claude/teste/v-conferir.ts --bundle --platform=node --packages=external \
 *   --tsconfig=tsconfig.node.json --outfile=modulos/claude/teste/_v-conferir.cjs && node modulos/claude/teste/_v-conferir.cjs
 */
import { existsSync, readFileSync } from 'node:fs'
import { compararQuadros, conferirProjeto, fimDoGancho, type MedidasDaConferencia, type Problema } from '../shared/conferir'
import type { ArquivoDoProjeto } from '../shared/ferramentas'

let falhas = 0
function ok(cond: unknown, msg: string): void {
  if (cond) console.log('  ok', msg)
  else {
    falhas++
    console.log('  FALHOU', msg)
  }
}

const im = (n: string): Record<string, unknown> => ({ path: `C:/s/${n}.mp4`, rel: null, fileName: `${n}.mp4`, focusX: 0.5, focusY: 0.5, focusAuto: false })
const cena = (i: number, start: number, end: number, extra: Record<string, unknown> = {}): Record<string, unknown> => ({
  imageIndex: i,
  imageIndexB: null,
  start,
  end,
  effect: 'zoom-in',
  intensity: 0.1,
  sourceStart: 0,
  transitionIn: 'cut',
  ...extra,
})

/** Um projeto "bom": gancho de 4 cenas em 4 s, o resto sem nada errado. */
function bom(): ArquivoDoProjeto {
  return {
    images: ['g1', 'g2', 'g3', 'g4', 'a', 'b', 'c', 'd', 'e'].map(im),
    plan: {
      scenes: [
        cena(0, 0, 0.9),
        cena(1, 0.9, 1.9),
        cena(2, 1.9, 3),
        cena(3, 3, 4),
        cena(4, 4, 5.5, { camera: { from: { scale: 1, x: 20, y: 0 }, to: { scale: 1, x: -20, y: 0 }, source: true, keys: [] } }),
        cena(5, 5.5, 6.5),
        cena(6, 6.5, 7.5, { imageIndexB: 7, sourceStartB: 0.2 }),
        cena(8, 7.5, 9),
        // A cena do gancho volta UMA vez, de fecho: pode.
        cena(0, 9, 10, { sourceStart: 0.1 }),
      ],
    },
    trilhas: [
      { id: 'm1', path: 'C:/m/haruka.mp3', fileName: 'haruka.mp3', faixa: 0, at: 0, durationSec: 177, inicioSec: 9.9, usarSec: 52, gainDb: -20, modulos: { recap: { papel: 'musica' } } },
      { id: 'm2', path: 'C:/m/haruka.mp3', fileName: 'haruka.mp3', faixa: 0, at: 52, durationSec: 177, inicioSec: 61.9, usarSec: 20, gainDb: -18, modulos: { recap: { papel: 'musica' } } },
      { id: 'p1', path: 'C:/sfx/Ping sound effect.mp3', fileName: 'Ping sound effect.mp3', faixa: 1, at: 2.05, durationSec: 1.1, inicioSec: 0, usarSec: null, gainDb: -10 },
    ],
    sobreposicoes: [{ id: 's1', path: 'C:/sfx/seta-animada.webm', fileName: 'seta-animada.webm', at: 2, usarSec: 1, durationSec: 1 }],
    modulos: { recap: { secoes: [{ papel: 'gancho', inicio: 0, fim: 4 }] } },
  }
}

function medidasBoas(p: ArquivoDoProjeto): MedidasDaConferencia {
  const duracaoDoClipe: Record<string, number> = {}
  for (const i of p.images) duracaoDoClipe[String(i['path'])] = 5
  const movimento: MedidasDaConferencia['movimento'] = {}
  p.plan.scenes.forEach((_, k) => (movimento[k] = { cima: 20, baixo: 20 }))
  return {
    duracaoDoClipe,
    movimento,
    rosto: { 4: { altura: 0.2 }, 5: null },
    personagens: { 'c:/s/c.mp4': ['Asta'], 'c:/s/d.mp4': ['Yuno'] },
    vizinhas: Object.fromEntries(p.plan.scenes.map((_, k) => [k, { dif: 60, hist: 0.8 }]).slice(1)),
    volume: { voz: -14, trilhas: { m1: -6, m2: -8, p1: -15 } },
  }
}

const tipos = (ps: Problema[]): string => ps.map((x) => `${x.tipo}${x.cena ? `@${x.cena}` : ''}`).join(' ')

console.log('projeto bom')
{
  const p = bom()
  const r = conferirProjeto(p, medidasBoas(p))
  ok(r.problemas.length === 0, `nenhum problema (veio: ${tipos(r.problemas)})`)
  ok(r.gancho.fim === 4 && r.gancho.cenas === 4 && r.gancho.cortesPorSegundo === 1 && r.ficaramDeFora.length === 0, 'gancho: 4 cenas em 4 s = 1/s, tudo medido')
}

console.log('cada regra')
{
  const p = bom()
  const s = p.plan.scenes
  const m = medidasBoas(p)
  // repetido fora do gancho: o clipe "a" na 5 e na 8.
  s[7]!['imageIndex'] = 4
  // congela: metade de baixo da 7 (d) com entrada 4,5 + 1 s num clipe de 5 s; a de cima da 6 so no ultimo 0,1 s.
  s[6]!['sourceStartB'] = 4.5
  s[5]!['sourceStart'] = 3.95
  // close em tela cheia na 6, extremo na 5 (rosto 80%).
  m.rosto = { 5: { altura: 0.5 }, 4: { altura: 0.8 } }
  // grid da 7 com o Asta nas duas metades.
  m.personagens = { 'c:/s/c.mp4': ['Asta', 'Noelle'], 'c:/s/d.mp4': ['asta'] }
  // a 6 parecida com a 5.
  m.vizinhas![5] = { dif: 12, hist: 0.6 }
  // a 8 (1,5 s) parada; a 5 tambem parada mas tem camera livre.
  m.movimento![7] = { cima: 4 }
  m.movimento![4] = { cima: 2 }
  // gancho: a 1a com 1,2 s (o teto dela e 1 s).
  s[0]!['end'] = 1.2
  s[1]!['start'] = 1.2
  // seta sem Ping: o Ping a 0,5 s dela.
  ;(p.trilhas![2] as Record<string, unknown>)['at'] = 2.5
  // musica: 4 trocas (haruka -> batidao -> haruka -> kaikai -> my hero).
  p.trilhas!.push(
    { id: 'm3', path: 'C:/m/batidao.mp3', fileName: 'batidao.mp3', faixa: 0, at: 26, durationSec: 120, inicioSec: 0, usarSec: 10, gainDb: -21, modulos: { recap: { papel: 'musica' } } },
    { id: 'm4', path: 'C:/m/kaikai.mp3', fileName: 'kaikai.mp3', faixa: 0, at: 60, durationSec: 120, inicioSec: 0, usarSec: 10, gainDb: -21 },
    { id: 'm5', path: 'C:/m/myhero.mp3', fileName: 'myhero.mp3', faixa: 0, at: 70, durationSec: 120, inicioSec: 0, usarSec: 10, gainDb: -21 },
    { id: 'r1', path: 'C:/sfx/riser.mp3', fileName: 'riser.mp3', faixa: 2, at: 3.5, durationSec: 1.7, inicioSec: 0, usarSec: null, gainDb: -17 },
  )
  m.volume!.trilhas['r1'] = -19.5 // efetivo -36,5 = 22,5 abaixo da voz (o da v1)
  m.volume!.trilhas['m3'] = -5.2
  m.volume!.trilhas['m4'] = 10 // efetivo -11 = musica ACIMA da voz
  const r = conferirProjeto(p, m)
  const t = (tipo: Problema['tipo'], cena?: number): Problema | undefined => r.problemas.find((x) => x.tipo === tipo && (cena === undefined || x.cena === cena))
  ok(t('repetido', 8)?.nivel === 'erro' && /cenas 5, 8/.test(t('repetido', 8)!.msg), 'repetido: o clipe da 5 na 8')
  ok(!r.problemas.some((x) => x.tipo === 'repetido' && /g1/.test(x.msg)), 'a cena do gancho voltando uma vez nao conta')
  ok(t('congela', 7)?.nivel === 'erro' && /metade de baixo/.test(t('congela', 7)!.msg) && /CONGELA 0.5 s/.test(t('congela', 7)!.msg), 'congela: metade de baixo, 0,5 s parado')
  ok(t('congela', 6)?.nivel === 'aviso' && /ultimo 0,1 s/.test(t('congela', 6)!.msg), 'so no ultimo 0,1 s = aviso')
  ok(t('close-sem-grid', 5)?.nivel === 'erro' && /EXTREMO/.test(t('close-sem-grid', 5)!.msg) && t('close-sem-grid', 6)?.nivel === 'aviso', 'close extremo = erro; close = aviso')
  ok(t('grid-mesmo-personagem', 7)?.nivel === 'aviso' && /Asta/.test(t('grid-mesmo-personagem', 7)!.msg), 'Asta nas duas metades, com a Noelle a mais em cima = aviso (sem acento/maiuscula)')
  m.personagens = { 'c:/s/c.mp4': ['Asta'], 'c:/s/d.mp4': ['ASTA'] }
  ok(conferirProjeto(p, m).problemas.find((x) => x.tipo === 'grid-mesmo-personagem')?.nivel === 'erro', 'so o Asta nas duas = erro')
  ok(t('vizinhas-parecidas', 6), 'vizinhas parecidas')
  ok(t('pouco-movimento', 8) && !t('pouco-movimento', 5), 'cena longa parada; a de camera livre nao conta')
  ok(t('gancho', 1) && /1.2 s/.test(t('gancho', 1)!.msg), 'gancho: a 1a cena com 1,2 s')
  ok(t('seta-sem-ping', 3) && /0.5 s/.test(t('seta-sem-ping', 3)!.msg), 'seta sem Ping (o Ping a 0,5 s)')
  ok(t('musica') && /4 vezes/.test(t('musica')!.msg), `musica trocando 4 vezes (dividir a mesma faixa nao conta): ${t('musica')?.msg}`)
  const riser = r.problemas.find((x) => x.tipo === 'volume' && /riser/.test(x.msg))
  ok(riser && /22.5 dB abaixo/.test(riser.msg) && /ganhoDb -7.5/.test(riser.msg), `SFX baixo com o ganho sugerido: ${riser?.msg}`)
  ok(r.problemas.some((x) => x.tipo === 'volume' && /kaikai/.test(x.msg) && /briga/.test(x.msg)), 'musica alta demais')
  ok(!r.problemas.some((x) => x.tipo === 'volume' && /batidao|haruka|Ping/.test(x.msg)), 'os volumes bons ficam quietos')
  ok(r.problemas.every((x, i, a) => i === 0 || (a[i - 1]!.cena ?? 0) <= (x.cena ?? 0)), 'em ordem de cena')
}

console.log('medida que falta')
{
  const p = bom()
  const r = conferirProjeto(p, { duracaoDoClipe: {} })
  ok(r.problemas.length === 0, `sem medida, sem problema inventado (${tipos(r.problemas)})`)
  ok(r.ficaramDeFora.length === 5, `5 regras de fora, ditas no resumo: ${r.ficaramDeFora.join(' | ')}`)
}

console.log('continuacao de cena dividida e gancho')
{
  const p = bom()
  const s = p.plan.scenes
  // A 6 dividida: a 6b continua o mesmo clipe de onde a 6 parou.
  s.splice(6, 0, cena(5, 6.5, 7, { sourceStart: 1 }))
  s[5]!['end'] = 6.5
  const m = medidasBoas(p)
  m.movimento![9] = { cima: 20 }
  const r = conferirProjeto(p, m)
  ok(!r.problemas.some((x) => x.tipo === 'repetido'), 'a continuacao nao e repeticao')
  // Gancho parado: 2 cenas em 4 s; e o mesmo clipe nas duas.
  const q = bom()
  q.plan.scenes.splice(0, 4, cena(0, 0, 2), cena(0, 2, 4, { sourceStart: 3 }))
  const r2 = conferirProjeto(q, medidasBoas(q))
  ok(r2.problemas.some((x) => x.tipo === 'gancho' && /parado/.test(x.msg) && x.nivel === 'erro'), 'gancho parado = erro')
  ok(r2.problemas.some((x) => x.tipo === 'gancho' && /mesmo clipe/.test(x.msg)), 'o mesmo clipe em duas cenas seguidas do gancho')
}

console.log('fim do gancho')
{
  const p = bom()
  ok(fimDoGancho(p).fim === 4, 'secao gancho do recap')
  delete p['modulos']
  p.images[0]!['sectionName'] = 'Gancho'
  p.images[1]!['sectionName'] = 'Gancho'
  ok(fimDoGancho(p).fim === 1.9, 'imagens da parte Gancho')
  delete p.images[0]!['sectionName']
  p['transcript'] = { words: [{ text: 'Mano,', start: 0, end: 0.3 }, { text: 'apostou.', start: 0.4, end: 2.6 }, { text: 'Fim.', start: 3, end: 3.2 }] }
  ok(fimDoGancho(p).fim === 2.6, '1a frase do roteiro')
  delete p['transcript']
  ok(fimDoGancho(p).fim === 5, 'sem nada: 5 s')
}

console.log('vizinhas.py')
{
  const a = new Uint8Array(64 * 36 * 3).fill(100)
  const b = new Uint8Array(64 * 36 * 3).fill(100)
  ok(compararQuadros(a, b).dif === 0 && compararQuadros(a, b).hist === 0, 'quadros iguais: 0 e 0')
  const c = new Uint8Array(64 * 36 * 3).fill(200)
  const d = compararQuadros(a, c)
  ok(d.dif === 100 && Math.abs(d.hist - 2) < 1e-9, `100 de diferenca, histograma inteiro trocado (${d.dif}, ${d.hist})`)
}

// O Black Clover real (so leitura): o gancho e o da secao do recap.
const REAL = 'G:/tmp-medida/bc09/antes-som.dangai'
if (existsSync(REAL)) {
  console.log('projeto real')
  const p = JSON.parse(readFileSync(REAL, 'utf8')) as ArquivoDoProjeto
  const g = fimDoGancho(p)
  ok(Math.abs(g.fim - 3.505) < 1e-6, `gancho do Black Clover v1 ate ${g.fim} s (${g.fonte})`)
  const r = conferirProjeto(p, { duracaoDoClipe: {} })
  ok(r.problemas.some((x) => x.tipo === 'gancho' && x.cena === 2), 'v1: a cena 2 do gancho com 1,45 s (o Levi mandou dividir)')
}

console.log(falhas ? `\n${falhas} FALHARAM` : '\ntudo ok')
process.exitCode = falhas ? 1 : 0
