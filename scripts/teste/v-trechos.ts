/**
 * TRECHOS DO RENDER (04/12).
 * `npx tsx --tsconfig tsconfig.node.json scripts/teste/v-trechos.ts`.
 *
 * - os trechos cobrem o video inteiro, em ordem, sem buraco nem quadro repetido;
 * - nenhum passa do teto de quadros, e o de clipes so passa para respeitar o minimo;
 * - video curto vira um trecho para cada Chrome;
 * - a conta de inicio das cenas e a do Video.tsx (a transicao sobrepoe);
 * - a metade de baixo e o video da sobreposicao contam como clipe; foto nao.
 */
import { quantosChromes, trechosDoRender, usosDeClipe, type UsoDeClipe } from '../../shared/trechos.ts'

let falhas = 0
const ok = (nome: string, c: boolean, d = ''): void => {
  console.log((c ? '  ok    ' : '  FALHA ') + nome + (d ? `  -- ${d}` : ''))
  if (!c) falhas++
}

const cobre = (trechos: [number, number][], inicio: number, fim: number): boolean =>
  trechos[0]![0] === inicio &&
  trechos[trechos.length - 1]![1] === fim &&
  trechos.every(([de, ate], i) => de <= ate && (i === 0 || de === trechos[i - 1]![1] + 1))

const clipesEm = (usos: readonly UsoDeClipe[], [de, ate]: [number, number]): number =>
  new Set(usos.filter((u) => u.de <= ate && u.ate >= de).map((u) => u.url)).size

// Long Form: 600 cenas de 24 quadros, cada uma um clipe diferente.
const longo = usosDeClipe({
  scenes: Array.from({ length: 600 }, (_, i) => ({
    url: `c${i}`,
    kind: 'video' as const,
    durationInFrames: 24,
    transitionInFrames: 0,
  })),
})
const tetos = { quadros: 480, minimo: 120, clipes: 12, aoMesmoTempo: 6 }
const tl = trechosDoRender(longo, [0, 14399], tetos)
ok('Long Form: cobre tudo, em ordem, sem buraco', cobre(tl, 0, 14399))
ok('Long Form: no maximo 12 clipes por trecho', tl.every((t) => clipesEm(longo, t) <= 12), String(Math.max(...tl.map((t) => clipesEm(longo, t)))))
ok('Long Form: nenhum acima de 480 quadros', tl.every(([de, ate]) => ate - de + 1 <= 480))
ok('Long Form: nenhum abaixo do minimo', tl.every(([de, ate]) => ate - de + 1 >= 120), tl.map(([a, b]) => b - a + 1).join(','))

// Cenas longas com poucos clipes: o teto de quadros manda.
const calmo = usosDeClipe({
  scenes: Array.from({ length: 10 }, (_, i) => ({ url: `c${i}`, kind: 'video' as const, durationInFrames: 1440, transitionInFrames: 0 })),
})
const tc = trechosDoRender(calmo, [0, 14399], tetos)
ok('cenas longas: trechos de 480', tc.length === 30 && cobre(tc, 0, 14399), String(tc.length))

// Short de 60 s: um trecho para cada um dos 6 Chromes.
const curto = usosDeClipe({
  scenes: Array.from({ length: 40 }, (_, i) => ({ url: `c${i % 30}`, kind: 'video' as const, durationInFrames: 36, transitionInFrames: 0 })),
})
const ts = trechosDoRender(curto, [0, 1439], tetos)
ok('short de 60 s: cobre tudo', cobre(ts, 0, 1439))
ok('short de 60 s: pelo menos 6 trechos', ts.length >= 6, String(ts.length))

// Video de 3 s: um trecho so.
ok('video de 3 s: um trecho', trechosDoRender(curto, [0, 71], tetos).length === 1)

// So um pedaco (o frameRange de teste).
const tp = trechosDoRender(longo, [3000, 3479], tetos)
ok('pedaco do meio: cobre so ele', cobre(tp, 3000, 3479))

// Transicao: a cena seguinte comeca antes do fim da anterior.
const comTransicao = usosDeClipe({
  scenes: [
    { url: 'a', kind: 'video', durationInFrames: 30, transitionInFrames: 0 },
    { url: 'b', kind: 'video', durationInFrames: 30, transitionInFrames: 10 },
  ],
})
ok('transicao sobrepoe: b comeca no 20', comTransicao[1]!.de === 20 && comTransicao[1]!.ate === 49)

// Metade de baixo e sobreposicao de video contam; foto e camada de ajuste nao.
const misto = usosDeClipe({
  scenes: [
    { url: 'foto', kind: 'image', durationInFrames: 30, transitionInFrames: 0, abaixo: { url: 'baixo', kind: 'video' } },
  ],
  sobreposicoes: [
    { url: 'meme', tipo: 'video', from: 5, durationInFrames: 10 },
    { url: 'png', tipo: 'image', from: 0, durationInFrames: 30 },
    { url: '', tipo: 'ajuste', from: 0, durationInFrames: 30 },
  ],
})
ok('conta a metade de baixo e o meme; nao a foto nem o ajuste', misto.map((u) => u.url).sort().join() === 'baixo,meme')

// Quantos Chromes ao mesmo tempo: processador, memoria e placa, o que apertar primeiro.
const maquina = { processadores: 16, memoriaLivreGB: 18, placaLivreGB: 10 }
ok('maquina do Faah: seis Chromes', quantosChromes(maquina) === 6)
ok('sem saber da placa, ela nao limita', quantosChromes({ ...maquina, placaLivreGB: null }) === 6)
ok('placa de 4 GB: menos Chromes', quantosChromes({ ...maquina, placaLivreGB: 3 }) === 2)
ok('pouca memoria: menos Chromes', quantosChromes({ ...maquina, memoriaLivreGB: 7 }) === 2)
ok('nunca menos de um', quantosChromes({ processadores: 2, memoriaLivreGB: 0.5, placaLivreGB: 0.2 }) === 1)

if (falhas > 0) {
  console.log(`\n${falhas} falha(s)`)
  process.exit(1)
}
console.log('\ntudo certo')
