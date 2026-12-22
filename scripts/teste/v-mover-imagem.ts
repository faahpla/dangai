/**
 * MEXER NO QUE JA TEM O FORMATO DO VIDEO (2.30): a imagem anda com a mao,
 * cresce so o necessario e nunca abre barra preta.
 *
 * `npx tsx --tsconfig tsconfig.node.json scripts/teste/v-mover-imagem.ts`
 */
import { ESCALA_MAX, moverAJanela, moverSemFolga, tamanhoDaInteira, type ZoomDoBloco } from '../../shared/mover-imagem'

let falhas = 0
const ok = (nome: string, certo: boolean, detalhe = ''): void => {
  if (!certo) falhas++
  console.log(`  ${certo ? 'ok   ' : 'FALHA'} ${nome}${certo ? '' : ` ${detalhe}`}`)
}
const PARADO: ZoomDoBloco = { escala: 1, origem: { x: 0.5, y: 0.5 } }
/** Onde ficam as duas bordas da imagem no quadro (0..1), por eixo. */
const bordas = (z: ZoomDoBloco, eixo: 'x' | 'y'): [number, number] => {
  const o = z.origem[eixo]
  return [o - o * z.escala, o + (1 - o) * z.escala]
}
const cobre = (z: ZoomDoBloco): boolean => (['x', 'y'] as const).every((e) => bordas(z, e)[0] <= 1e-6 && bordas(z, e)[1] >= 1 - 1e-6)
const centro = (z: ZoomDoBloco, e: 'x' | 'y'): number => (bordas(z, e)[0] + bordas(z, e)[1]) / 2 - 0.5
const perto = (a: number, b: number, t = 0.006): boolean => Math.abs(a - b) <= t

console.log('arrastar na previa')
const dez = moverSemFolga(PARADO, 0.1, 0)
ok('10% para o lado pede 120%', perto(dez.escala, 1.2, 0.011), JSON.stringify(dez))
ok('a imagem anda o que a mao andou', perto(centro(dez, 'x'), 0.1) && perto(centro(dez, 'y'), 0), JSON.stringify(dez))
ok('voltar a mao volta a 100% no meio', JSON.stringify(moverSemFolga(PARADO, 0, 0)) === JSON.stringify(PARADO))
const jaCom = moverSemFolga({ escala: 1.5, origem: { x: 0.5, y: 0.5 } }, 0.1, 0.05)
ok('com zoom que ja chega, so anda', jaCom.escala === 1.5 && perto(centro(jaCom, 'x'), 0.1) && perto(centro(jaCom, 'y'), 0.05), JSON.stringify(jaCom))
const segundo = moverSemFolga(dez, 0.1, 0)
ok('um segundo gesto soma ao primeiro', perto(centro(segundo, 'x'), 0.2), JSON.stringify(segundo))

let furou = ''
let lento = ''
for (let dx = -1.5; dx <= 1.5; dx += 0.037)
  for (let dy = -1.5; dy <= 1.5; dy += 0.041)
    for (const e of [1, 1.3, 2.4, 3]) {
      const z = moverSemFolga({ escala: e, origem: { x: 0.3, y: 0.8 } }, dx, dy)
      if (!cobre(z) || z.escala > ESCALA_MAX || z.escala < e) furou = JSON.stringify([dx, dy, e, z])
      const j = moverAJanela({ escala: e, origem: { x: 0.3, y: 0.8 } }, dx / 3, dy / 3)
      if (!cobre(j) || j.escala > ESCALA_MAX || j.escala < e) lento = JSON.stringify([dx, dy, e, j])
    }
ok('nenhum arraste abre barra preta nem passa de 300%', furou === '', furou)

console.log('arrastar a janela do painel')
ok('nenhum arraste da janela abre barra preta', lento === '', lento)
const janela = moverAJanela(PARADO, 0.1, 0)
const sobra = 1 - 1 / janela.escala
ok('a janela anda com a mao', perto((janela.origem.x - 0.5) * sobra, 0.1), JSON.stringify(janela))
ok('ela encolhe so o necessario (125%)', perto(janela.escala, 1.25, 0.011), JSON.stringify(janela))
ok('janela para a direita = imagem para a esquerda', centro(janela, 'x') < -0.05, JSON.stringify(janela))

console.log('a imagem inteira')
const deitada = tamanhoDaInteira(16 / 9, 9 / 16)
ok('quadrinho deitado: largura toda, sobra em cima e embaixo', deitada.w === 1 && perto(deitada.h, 0.316, 0.001))
const fina = tamanhoDaInteira(0.4, 9 / 16)
ok('pagina fina: altura toda, sobra dos lados', fina.h === 1 && perto(fina.w, 0.711, 0.001))

console.log(falhas ? `\n${falhas} FALHA(S)` : '\ntudo ok')
process.exit(falhas ? 1 : 0)
