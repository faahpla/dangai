/**
 * (2.24) MOTION, CARTAO, DESTAQUES E ACABAMENTO: a conta de cada um (o mesmo
 * quadro da sempre o mesmo desenho, tudo assenta, nada passa do clipe), e o
 * arquivo -- projeto antigo abre igual, o novo volta inteiro e chega ao render.
 * `npx tsx --tsconfig tsconfig.node.json scripts/teste/v-motion.ts`.
 */
import {
  circuloAMao,
  corDeCima,
  corVivaDa,
  ESTILOS,
  estiloDe,
  linhasDeAcao,
  linhasSoltas,
  lugarLongeDoRosto,
  outroEstilo,
  temposDaFala,
} from '../../shared/estilo-do-motion.ts'
import {
  casasDoNumero,
  corpoQueCabe,
  desvioDoRastro,
  INFO_DO_MODELO,
  legendaNaTela,
  MODELOS_DE_MOTION,
  momentoDaPeca,
  falaDoMotion,
  motionDoClipeSchema,
  novoMotion,
  palavrasDoMotion,
  semDestaque,
} from '../../shared/motion.ts'
import { caixaNoQuadro, CARTAO_PADRAO, cartaoSchema, poseDoCartao } from '../../shared/cartao.ts'
import { acabamentoCom, acabamentoNeutro, acabamentoSchema, cameraNaMao, CLIMAS } from '../../shared/acabamento.ts'
import { efeitosAtivos, efeitosSchema, ehDestaque, novoEfeito, progressoDaLinha, progressoDoDestaque, TIPOS_DE_EFEITO } from '../../shared/efeitos.ts'
import { ajusteDeCorSchema, renderPropsSchema, sobreposicaoSchema } from '../../shared/contract.ts'
import { toRenderProps } from '../../shared/plan.ts'

let falhas = 0
const ok = (nome: string, c: boolean, d = ''): void => {
  console.log((c ? '  ok    ' : '  FALHA ') + nome + (d ? `  -- ${d}` : ''))
  if (!c) falhas++
}
const perto = (a: number, b: number, e = 1e-6): boolean => Math.abs(a - b) < e

// --- O tempo das pecas ------------------------------------------------------------
const normal = { ritmo: 1, sair: true }
const peca = { atraso: 0.1, dur: 0.7 }
ok('antes do atraso, nada entrou', momentoDaPeca(0.05, 3, peca, normal).entra === 0)
ok('assenta por inteiro', perto(momentoDaPeca(0.8, 3, peca, normal).entra, 1))
ok('no meio do clipe esta parada', momentoDaPeca(1.8, 3, peca, normal).sai === 0)
ok('no fim, saiu', perto(momentoDaPeca(3, 3, peca, normal).sai, 1))
ok('sem saida, fica ate o corte', momentoDaPeca(3, 3, peca, { ritmo: 1, sair: false }).sai === 0)
ok('ritmo 2x assenta na metade do tempo', perto(momentoDaPeca(0.4, 3, peca, { ritmo: 2, sair: true }).entra, 1))
for (const total of [0.5, 0.8, 1.2]) {
  // Clipe curto: a peca mais atrasada ainda chega ao lugar antes de comecar a sair.
  const tarde = { atraso: 0.9, dur: 0.8 }
  let cheia = false
  for (let t = 0; t <= total; t += 1 / 48) {
    const m = momentoDaPeca(t, total, tarde, normal)
    if (m.entra > 0.98 && m.sai < 0.02) cheia = true
  }
  ok(`clipe de ${total}s: a peca atrasada ainda assenta`, cheia)
}
ok('parado nao borra', desvioDoRastro(0) === 0 && desvioDoRastro(1) === 0)
ok('rapido borra, com teto', desvioDoRastro(100) > 10 && desvioDoRastro(1e6) === 90)

// --- O texto ------------------------------------------------------------------------
const p = palavrasDoMotion('O título do *vídeo novo*.\nFim')
ok('as linhas continuam', p.length === 2 && p[1]!.map((x) => x.texto).join() === 'Fim')
ok('o destaque marca as palavras dele', p[0]!.filter((x) => x.destaque).map((x) => x.texto).join(' ') === 'vídeo novo.')
ok('a pontuacao nao vira palavra', p[0]!.length === 5, p[0]!.map((x) => x.texto).join('|'))
ok('asterisco solto e so asterisco', palavrasDoMotion('5 * 3')[0]!.map((x) => x.texto).join(' ') === '5 * 3')
ok('maiusculas com acento', palavrasDoMotion('é *ação*', true)[0]!.map((x) => x.texto).join(' ') === 'É AÇÃO')
ok('o nome do clipe sai sem asterisco', semDestaque('O *segundo*\nato') === 'O segundo ato')
ok('palavra comprida encolhe para caber', corpoQueCabe(200, palavrasDoMotion('Inconstitucionalissimamente'), 900, false) * 27 * 0.62 <= 900.001)
ok('palavra curta fica no tamanho do modelo', corpoQueCabe(150, palavrasDoMotion('Asta'), 900, false) === 150)
const casas = casasDoNumero('1.200%')
ok('o numero separa algarismo de ponto', casas.length === 6 && casas.filter((c) => 'algarismo' in c).length === 4)
ok('as casas contam so os algarismos', casas.flatMap((c) => ('algarismo' in c ? [c.ordem] : [])).join() === '0,1,2,3')

const noAr = [{ from: 100, durationInFrames: 50, semLegenda: true }, { from: 300, durationInFrames: 50 }]
ok('a legenda sai com o motion e volta depois', legendaNaTela(120, noAr) === 0 && legendaNaTela(100, noAr) === 0 && legendaNaTela(149, noAr) === 0 && legendaNaTela(90, noAr) === 1 && legendaNaTela(160, noAr) === 1)
ok('clipe sem a marca nao mexe na legenda', legendaNaTela(320, noAr) === 1 && legendaNaTela(0, []) === 1)

for (const m of MODELOS_DE_MOTION) {
  const novo = novoMotion(m, { corDeDestaque: '#00ff00', fonte: 'pc:Poppins' })
  // O alerta de spoiler e a excecao: vermelho sempre, para o publico reconhecer.
  ok(`${m}: nasce valido, com a cor dele`, novo.modelo === m && novo.corDeDestaque === (m === 'spoiler' ? '#e8192c' : '#00ff00') && novo.fonte === 'pc:Poppins' && INFO_DO_MODELO[m].dur > 1)
}
ok('modelo de versao futura vira titulo, sem perder o texto', motionDoClipeSchema.parse({ modelo: 'holograma', titulo: 'X' }).titulo === 'X')

// --- O cartao -------------------------------------------------------------------------
for (const entrada of ['subir', 'girar', 'aproximar', 'nenhuma'] as const) {
  const c = cartaoSchema.parse({ entrada })
  const meio = poseDoCartao(c, 2, 5)
  const fim = poseDoCartao(c, 5, 5)
  ok(`cartao ${entrada}: parado no meio, fora no fim`, meio.o === 1 && Math.abs(meio.y) < 1 && Math.abs(meio.x) < 1 && fim.o < 0.01)
}
ok('entrada nenhuma ja aparece', poseDoCartao(cartaoSchema.parse({ entrada: 'nenhuma' }), 0, 3).o === 1)
const parado = cartaoSchema.parse({ flutuar: 0, entrada: 'nenhuma', sair: false })
ok('balanco zero nao mexe', JSON.stringify(poseDoCartao(parado, 1, 5)) === JSON.stringify(poseDoCartao(parado, 4, 5)))
const b = caixaNoQuadro(1200 / 760, 1080, 1920)
ok('a caixa do print fica no meio', perto(b.w, 1080) && perto(b.y * 2 + b.h, 1920))

// --- Os destaques ------------------------------------------------------------------------
ok('marca-texto nasce com area e cor', novoEfeito('marca-texto').area !== null && novoEfeito('marca-texto').cor === '#ffe14d')
ok('a censura continua na tela toda', novoEfeito('desfoque').area === null && !ehDestaque('mosaico'))
ok('entra na hora marcada', novoEfeito('circulo', 2.5).em === 2.5)
ok('o desenho comeca e termina na hora', progressoDoDestaque({ em: 1, dur: 0.5 }, 0.9) === 0 && progressoDoDestaque({ em: 1, dur: 0.5 }, 1.5) === 1)
ok('a segunda linha espera a primeira', progressoDaLinha(0.5, 0, 2) === 1 && progressoDaLinha(0.5, 1, 2) === 0 && progressoDaLinha(1, 1, 2) === 1)
const guardados = efeitosSchema.parse(TIPOS_DE_EFEITO.map((t) => novoEfeito(t)))
ok('todos os tipos voltam do arquivo', guardados.length === TIPOS_DE_EFEITO.length && efeitosAtivos(guardados).length === guardados.length)

// --- O acabamento -------------------------------------------------------------------------
ok('sem tremor, a camera nao mexe', JSON.stringify(cameraNaMao(3, 0)) === JSON.stringify({ x: 0, y: 0, giro: 0, escala: 1 }))
let borda = true
let maior = 0
for (let t = 0; t < 60; t += 1 / 24) {
  for (const q of [0.1, 0.5, 1]) {
    const c = cameraNaMao(t, q)
    maior = Math.max(maior, Math.abs(c.x))
    // A folga do zoom cobre o deslocamento e o giro, no em pe e no deitado: nunca aparece borda preta.
    const g = (Math.abs(c.giro) * Math.PI) / 180
    for (const [W, H] of [[1080, 1920], [1920, 1080]] as const) {
      const x = (Math.abs(c.x) / 100) * W
      const y = (Math.abs(c.y) / 100) * H
      const mw = ((W / 2 + x) * Math.cos(g) + (H / 2 + y) * Math.sin(g)) / c.escala
      const mh = ((H / 2 + y) * Math.cos(g) + (W / 2 + x) * Math.sin(g)) / c.escala
      if (mw > W / 2 + 0.01 || mh > H / 2 + 0.01) borda = false
    }
  }
}
ok('a camera na mao nunca mostra a borda', borda, `desvio ate ${maior.toFixed(2)}%`)
ok('e mexe de verdade', maior > 1)
ok('o fade leva o acabamento junto', perto(acabamentoCom(CLIMAS[0]!.acabamento, 0.5).vinheta, CLIMAS[0]!.acabamento.vinheta / 2) && acabamentoNeutro(acabamentoCom(CLIMAS[0]!.acabamento, 0)))
for (const c of CLIMAS) {
  ok(`clima ${c.nome}: valido`, acabamentoSchema.safeParse(c.acabamento).success && ajusteDeCorSchema.partial().safeParse(c.cor).success && !acabamentoNeutro(c.acabamento))
}

// --- O arquivo e o render --------------------------------------------------------------------
const antigo = sobreposicaoSchema.parse({ id: 'a', path: 'a.png', fileName: 'a.png', tipo: 'image', faixa: 0, at: 1, durationSec: 5 })
ok('clipe antigo abre sem nada novo', antigo.cartao === undefined && antigo.motion === undefined && antigo.acabamento === undefined && antigo.rastro === undefined)
const doMotion = sobreposicaoSchema.parse({ ...antigo, id: 'm', tipo: 'motion', path: '', motion: novoMotion('ficha'), usarSec: 2 })
const doPrint = sobreposicaoSchema.parse({ ...antigo, id: 'p', cartao: CARTAO_PADRAO, rastro: 0.5, efeitos: [novoEfeito('marca-texto')] })
const daCamada = sobreposicaoSchema.parse({ ...antigo, id: 'c', tipo: 'ajuste', path: '', acabamento: CLIMAS[1]!.acabamento })
ok('vai e volta do arquivo', JSON.stringify(sobreposicaoSchema.parse(JSON.parse(JSON.stringify(doMotion)))) === JSON.stringify(doMotion))
const props = toRenderProps(
  { scenes: [] } as never,
  [],
  [],
  { hook: '', hookSec: 0, end: '', endSec: 0 } as never,
  '#ffffff',
  0.5,
  10,
  {},
  'short',
  [doMotion, { ...doPrint, url: 'http://x/a.png' }, daCamada, antigo].map((o) => ({ url: '', ...o })) as never,
)
ok('imagem sem url fica de fora; motion e camada, nao', props.sobreposicoes.map((o) => o.id).join() === 'm,p,c')
const [m, pr, ca] = props.sobreposicoes
ok('o motion chega ao video', m!.motion?.modelo === 'ficha' && m!.durationInFrames === 48)
ok('o cartao, o rastro e o marca-texto chegam', pr!.cartao?.cantos === 28 && pr!.rastro === 0.5 && pr!.efeitos[0]?.tipo === 'marca-texto')
ok('o acabamento chega', ca!.acabamento?.luz === 0.4)
ok('as props passam no schema do render', renderPropsSchema.safeParse(props).success)

// --- (15/12) Sem cara de template: estilos, na fala, longe do rosto, cor da cena ---------
{
  const velho = motionDoClipeSchema.parse({ modelo: 'titulo', titulo: 'X' })
  ok('motion de antes abre igual: centro, entrada do modelo, liso', velho.composicao === 'centro' && velho.entrada === 'modelo' && velho.passos === 1 && velho.semente === 0 && !velho.naFala && velho.largura === 1)
  ok('estilo de versao futura nao derruba o projeto', motionDoClipeSchema.parse({ entrada: 'holograma', acabamento: 'neon' }).entrada === 'modelo')
  for (const e of ESTILOS) ok(`estilo ${e.id}: valido, e reconhecido de volta`, estiloDe(motionDoClipeSchema.parse({ ...novoMotion('titulo'), ...e.estilo })) === e.id)
  const usados: string[] = []
  for (let i = 0; i < 40; i++) usados.push(outroEstilo(usados, ((i * 7919) % 100) / 100).id)
  ok('variar: nunca repete um dos tres ultimos', usados.every((x, i) => !usados.slice(Math.max(0, i - 3), i).includes(x)))
  ok('a mesma semente da o mesmo desenho', circuloAMao(12) === circuloAMao(12) && circuloAMao(12) !== circuloAMao(13) && linhasDeAcao(5, 1080, 1920, 540, 960) === linhasDeAcao(5, 1080, 1920, 540, 960))

  const fala = 'O maior poder do Asta em Black Clover talvez nem seja a Anti-Magia.'.split(' ').map((text, i) => ({ text, start: 10 + i * 0.3 }))
  const todas = temposDaFala(['Maior', 'poder', 'do', 'ASTA'], fala, 10, 3)
  ok('na fala: cada palavra na hora dela, um tico antes', todas !== null && todas.every((x, i) => Math.abs(x - ((i + 1) * 0.3 - 0.07)) < 1e-6), JSON.stringify(todas))
  const resumida = temposDaFala(['poder', 'incrível', 'do', 'Asta'], fala, 10, 3)
  ok('a palavra que ele nao diz entra entre as vizinhas', resumida !== null && resumida[1]! > resumida[0]! && resumida[1]! < resumida[2]!, JSON.stringify(resumida))
  ok('texto que ele nao diz ali: volta a entrada de sempre', temposDaFala(['outra', 'coisa', 'qualquer'], fala, 10, 3) === null && temposDaFala(['Asta'], fala, 50, 3) === null)
  const lista = falaDoMotion(novoMotion('lista', {}), 10, 3, fala)
  ok('sem "na fala" ligado, nada muda', lista === null)
  const naHora = momentoDaPeca(1.2, 4, { atraso: 1.2, dur: 0.3, naHora: true }, { ritmo: 2, sair: true })
  ok('o ritmo nao tira a palavra da hora da voz', naHora.entra === 0 && momentoDaPeca(1.45, 4, { atraso: 1.2, dur: 0.3, naHora: true }, { ritmo: 2, sair: true }).entra === 1)

  const soltas = linhasSoltas(palavrasDoMotion('O maior poder do *Asta* em Black Clover').flat(), 9)
  ok('solta: todas as palavras, na ordem', soltas.flatMap((l) => l.palavras).join() === '0,1,2,3,4,5,6,7')
  ok('solta: a de destaque e a maior', Math.max(...soltas.map((l) => l.tamanho)) === soltas.find((l) => l.palavras.includes(4))!.tamanho)

  const rosto = { divisao: 0.5, janela: { canto: 'baixo-direita' as const, tamanho: 0.36, redonda: false } }
  const em = (l: Parameters<typeof lugarLongeDoRosto>[1], modelo = 'titulo', deitado = false) => lugarLongeDoRosto(modelo, l, rosto, deitado, { x: 0, y: 0 })
  ok('so anime: o lugar de sempre', JSON.stringify(em('nenhum')) === JSON.stringify({ x: 0, y: 0, largura: 1 }))
  ok('so ele: abaixo do queixo, sem linhas por cima', em('cheio').y > 15 && em('cheio').rostoLimpo === true)
  ok('dividida: o texto curto mora na emenda', em('cima').y === 0 && em('baixo').y === 0)
  ok('dividida: o texto grande vai para o lado do anime', em('cima', 'lista').y === 25 && em('baixo', 'lista').y === -25)
  ok('lado a lado: no meio do anime, e mais estreito', em('esquerda', 'titulo', true).x === 25 && em('esquerda', 'titulo', true).largura === 0.5)
  ok('janelinha embaixo: o texto sobe', em('janela').y < -10)

  const tinta = (r: number, g: number, b: number, n: number): number[] => Array.from({ length: n }, () => [r, g, b, 255]).flat()
  ok('cor da cena: acha o verde no meio do cinza', /^#[0-9a-f]{6}$/.test(corVivaDa([...tinta(90, 90, 95, 900), ...tinta(20, 200, 90, 100)]) ?? '') && parseInt(corVivaDa([...tinta(90, 90, 95, 900), ...tinta(20, 200, 90, 100)])!.slice(3, 5), 16) > 150)
  ok('cena sem cor: nao inventa', corVivaDa(tinta(120, 120, 122, 1000)) === null)
  ok('letra legivel em cima do papel', corDeCima('#ffc400') === '#111114' && corDeCima('#0c0c0e') === '#ffffff')
}

if (falhas > 0) {
  console.error(`\n${falhas} falha(s)`)
  process.exit(1)
}
console.log('\ntudo certo')
