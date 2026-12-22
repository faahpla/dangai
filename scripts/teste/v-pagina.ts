/**
 * (2.31) A pagina de explicacao: os paineis cobrem a tela, a conta fecha, e cada
 * item entra na hora em que e dito.
 * npx tsx --tsconfig tsconfig.node.json scripts/teste/v-pagina.ts
 */
import { acharItens, caixasDaPagina, contaDaFala, contaEm, escreverNumero, lerNumero, montarConta, numerosDaFala, paginaSchema, tempoDaPagina } from '../../shared/pagina'
import { emLetraAlta } from '../../shared/letras-do-cartaz'
import { sobreposicaoSchema } from '../../shared/contract'
import { novoMotion } from '../../shared/motion'

let falhas = 0
const confere = (ok: boolean, nome: string, extra: unknown = ''): void => {
  if (!ok) falhas++
  console.log(`${ok ? '  ok ' : 'FALHOU'} ${nome}${ok ? '' : ` ${JSON.stringify(extra)}`}`)
}
/** Cada palavra em 0,3 s, com 0,25 s de voz. */
const fala = (t: string, de = 0): { text: string; start: number; end: number }[] => t.split(' ').map((text, i) => ({ text, start: de + i * 0.3, end: de + i * 0.3 + 0.25 }))

// 1. Os paineis: dentro do quadro, sem se cruzar, e cobrindo a tela.
for (const [W, H] of [[1920, 1080], [1080, 1920]] as const) {
  let ruim: unknown = null
  for (const uso of ['poderes', 'ligacao'] as const)
    for (let n = 1; n <= (uso === 'poderes' ? 6 : 3); n++) {
      const d = caixasDaPagina(uso, n, W, H, 8)
      const todas = [d.principal, ...d.itens]
      if (d.itens.length !== n) ruim = [uso, n, 'faltou painel']
      for (const c of todas) if (c.x < -0.01 || c.y < -0.01 || c.x + c.w > W + 0.01 || c.y + c.h > H + 0.01 || c.w < 200 || c.h < 200) ruim = [uso, n, c]
      todas.forEach((a, i) => todas.slice(i + 1).forEach((b) => {
        if (a.x < b.x + b.w - 0.01 && b.x < a.x + a.w - 0.01 && a.y < b.y + b.h - 0.01 && b.y < a.y + a.h - 0.01) ruim = [uso, n, 'cruzam', a, b]
      }))
      const area = todas.reduce((s, c) => s + c.w * c.h, 0) / (W * H)
      if (uso === 'poderes' && area < 0.96) ruim = [uso, n, 'buraco', area]
      // A linha sai da borda dele e chega na borda da pessoa.
      if (uso === 'ligacao' && d.linhas.some((l) => (W > H ? l.y1 !== l.y2 || l.x2 <= l.x1 : l.x1 !== l.x2 || l.y2 >= l.y1))) ruim = [uso, n, 'linha']
    }
  confere(ruim === null, `paineis ${W}x${H}: dentro, sem cruzar, sem buraco`, ruim)
}

// 2. Ler numeros do jeito que ele escreve.
const le = (t: string): unknown => {
  const n = lerNumero(t)
  return n && [n.op, n.valor, n.antes, n.depois]
}
const casos: [string, unknown][] = [
  ['100 anos', [null, 100, '', ' anos']],
  ['-40 do contrato', ['-', 40, '', ' do contrato']],
  ['− 40', ['-', 40, '', '']],
  ['R$ 90.000', [null, 90000, 'R$ ', '']],
  ['¥90000', [null, 90000, '¥ ', '']],
  ['1.200,50', [null, 1200.5, '', '']],
  ['1.5', [null, 1.5, '', '']],
  ['x2', ['×', 2, '', '']],
  ['= 60 anos', ['=', 60, '', ' anos']],
  ['50%', [null, 50, '', '%']],
  ['sem numero', null],
]
const errados = casos.filter(([t, q]) => JSON.stringify(le(t)) !== JSON.stringify(q)).map(([t]) => [t, le(t)])
confere(errados.length === 0, 'le os numeros como ele escreve', errados)
confere(escreverNumero(90000, { casas: 0, milhar: true }) === '90.000' && escreverNumero(1998, { casas: 0, milhar: false }) === '1998' && escreverNumero(-2.5, { casas: 1, milhar: false }) === '-2,5', 'escreve com ponto e virgula')

// 3. A conta fecha, e nunca ha duas parcelas embaixo.
const c = montarConta([{ nome: '100 anos', em: 0.5 }, { nome: '-40 do contrato', em: 2 }, { nome: 'x2', em: 2.6 }, { nome: '-50%', em: 5 }, { nome: '= 10 anos', em: 7 }])!
confere(JSON.stringify(c.passos.map((p) => [p.sinal, p.legenda, p.para])) === JSON.stringify([['', '', 100], ['-40', 'do contrato', 60], ['×2', '', 120], ['-50%', '', 60], ['', '', 10]]), 'soma, tira, multiplica, porcento e resultado', c.passos)
const troca = montarConta([{ nome: '5 minutos', em: 0.5 }, { nome: 'x60', em: 2 }, { nome: '= 300 segundos', em: 5 }])!
confere(troca.passos.map((p) => p.depois.trim()).join() === 'minutos,segundos,segundos' && contaEm(troca, 1.5).no === 0 && contaEm(troca, 4).no === 1, 'o resultado troca a unidade, sem passar por "300 minutos"', troca.passos)
confere(c.passos.every((p) => p.depois.trim() === 'anos'), 'sem unidade nova, fica a do comeco')
confere(contaEm(c, 1).valor === 100 && contaEm(c, 1).parcela === null, 'antes da parcela, o numero de partida')
confere(contaEm(c, 2.1).parcela?.passo === 1 && contaEm(c, 2.1).valor === 100, 'a parcela aparece antes de contar')
confere(contaEm(c, 2.61).parcela?.passo === 2 && contaEm(c, 4.5).valor === 120 && contaEm(c, 9).valor === 10, 'parcela colada na outra nao se perde', [contaEm(c, 2.61), contaEm(c, 4.5)])
let pulo = 0
for (let q = 1; q < 240; q++) pulo = Math.max(pulo, Math.abs(contaEm(c, q / 24).valor - contaEm(c, (q - 1) / 24).valor))
confere(pulo < 40, 'o numero corre, nao pula', pulo)
confere(['=', '×', '÷', '¥', '−'].every((x) => emLetraAlta(x, 100).letras.length === 1), 'a letra tem os sinais da conta')

// 4. Os numeros na fala, em algarismo e por extenso.
const nums = numerosDaFala(fala('Ele tinha cem anos, perdeu quarenta e dois no contrato e ganhou 5 mil. Uma vez, cinco, dez e 50% de mana, ou cinco mil e duzentos, um dia vinte por cento.'))
confere(JSON.stringify(nums.map((n) => [n.valor, n.porcento])) === JSON.stringify([[100, false], [42, false], [5000, false], [5, false], [10, false], [50, true], [5200, false], [20, true]]), 'numeros da fala', nums.map((n) => [n.valor, n.porcento]))
const escrita = contaDaFala(fala('O Asta tem 100 anos de vida. O contrato tira 40 anos dele. Ele ganha mais 5, e ficam só 65.'), 0)
confere(JSON.stringify(escrita) === JSON.stringify(['100 anos', '-40', '+5', '= 65']), 'a conta sai escrita da fala', escrita)
confere(contaDaFala(fala('Ele tem 3 espadas e pronto.'), 0).length === 0, 'um numero so nao e conta')

// 5. A hora de cada item.
const p = fala('O Asta nasceu sem magia. Por isso ele usa antimagia, uma espada matadora de demônios e as asas pretas. Depois disso ele nunca mais perdeu.', 10)
const nomes = ['As asas', 'Antimagia', 'Espada matadora de demônios', 'Voar']
const achados = acharItens('poderes', nomes, p, 10)
const dito = (w: string): number => p.find((x) => x.text.startsWith(w))!.start
confere(achados[0] === dito('asas') && achados[1] === dito('antimagia') && achados[2] === dito('espada') && achados[3] === null, 'acha fora de ordem, e diz o que nao ouviu', achados)
const cortes = [10, 11.6, 17.2, 19]
const t = tempoDaPagina({ uso: 'poderes', achados, agulha: 11.7, palavras: p, cortes, fimDoVideo: 60 })
confere(t.at === 11.6, 'entra no corte perto da agulha', t)
confere(Math.abs(t.at + t.ems[1]! - dito('antimagia')) < 1e-6 && Math.abs(t.at + t.ems[0]! - dito('asas')) < 1e-6, 'cada um acende na palavra', t)
confere(t.ems[3]! > t.ems[2]! && t.at + t.dur > t.at + Math.max(...t.ems) + 1.2 - 1e-6, 'o nao dito entra depois, e da tempo de ler o ultimo', t)
const longe = tempoDaPagina({ uso: 'poderes', achados: [40, 41], agulha: 2, palavras: [...fala('Uma frase qualquer aqui.', 2), ...fala('E agora ele usa antimagia.', 38.8)], cortes: [], fimDoVideo: 60 })
confere(longe.at > 36 && longe.at < 39.6, 'falou so la na frente: a pagina entra na frase', longe)
const fim = tempoDaPagina({ uso: 'conta', achados: [58.5, 59.3], agulha: 58, palavras: [], cortes: [], fimDoVideo: 60 })
confere(fim.at + fim.dur <= 60 + 1e-6 && fim.dur >= 0.8, 'no fim do video nao passa do fim', fim)
const cedo = tempoDaPagina({ uso: 'poderes', achados: [0.1], agulha: 0, palavras: [], cortes: [0], fimDoVideo: 60 })
confere(cedo.at === 0 && cedo.ems[0]! >= 0.1, 'comeco do video', cedo)

const dupla = fala('Ele fica mais rápido e mais forte agora.')
confere(JSON.stringify(acharItens('poderes', ['Mais rápido', 'Mais forte'], dupla, 0)) === JSON.stringify([dupla[2]!.start, dupla[5]!.start]), '"mais forte" e o segundo "mais"', acharItens('poderes', ['Mais rápido', 'Mais forte'], dupla, 0))
const colada = tempoDaPagina({ uso: 'poderes', achados: [21.9, 24], agulha: 21.85, palavras: [], cortes: [21.3], fimDoVideo: 60, cheias: [{ de: 19.4, ate: 21.82 }, { de: 25.5, ate: 27 }] })
const justa = tempoDaPagina({ uso: 'conta', achados: [null, null, null], agulha: 43.6, palavras: [], cortes: [], fimDoVideo: 60, cheias: [{ de: 46.29, ate: 48.8 }] })
confere(justa.at + justa.dur <= 46.29 + 1e-6 && justa.ems[2]! < justa.dur - 0.8, 'item que ele nao diz se aperta para a pagina acabar antes da proxima arte', justa)
confere(Math.abs(colada.at - 21.82) < 1e-6 && colada.at + colada.dur <= 25.5 + 1e-6, 'nao entra por cima do quadro de antes nem do de depois', colada)

// 6. No arquivo: vai e volta igual, e projeto sem pagina nao ganha nada.
const pagina = paginaSchema.parse({ uso: 'ligacao', nome: 'Asta', itens: [{ id: 'a', nome: 'Yuno', elo: 'irmãos', em: 1 }] })
const base = { id: 'x', path: '', fileName: 'p', tipo: 'motion', faixa: 0, at: 1, durationSec: 3600, inicioSec: 0, motion: novoMotion('pagina') }
const salvo = sobreposicaoSchema.parse({ ...base, pagina })
confere(JSON.stringify(sobreposicaoSchema.parse(JSON.parse(JSON.stringify(salvo))).pagina) === JSON.stringify(pagina) && !('pagina' in sobreposicaoSchema.parse(base)), 'salva e reabre igual')

console.log(falhas === 0 ? '\nTudo certo.' : `\n${falhas} falha(s).`)
process.exit(falhas === 0 ? 0 : 1)
