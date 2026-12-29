/**
 * [claude] RESPOSTAS ENXUTAS (01/12): caminhos com uma pasta so e a volta do relativo,
 * o conferir agrupado sem perder mensagem, a faixa "A3", a fala de cada cena e a
 * grade da folha do ver_cenas no tamanho que o Claude ve.
 *
 * npx esbuild modulos/claude/teste/v-claude-enxuto.ts --bundle --platform=node --packages=external \
 *   --tsconfig=tsconfig.node.json --outfile=modulos/claude/teste/_v-claude-enxuto.cjs && node modulos/claude/teste/_v-claude-enxuto.cjs
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { comPasta, pastaComum, problemasEmTexto, relativo, semPadrao } from '../shared/compacto'
import { aplicarLote, resumoDasCenas, type ArquivoDoProjeto } from '../shared/ferramentas'
import { faixaDoPedido } from '../shared/trilhas'
import { carregarPastas, lembrarPasta, pastasDoProjeto, resolverArgumentos, resolverCaminho } from '../electron/caminhos'
import sharp from 'sharp'
import { folha, gradeDaFolha, gradeDaPrevia } from '../electron/imagens'

let falhas = 0
function ok(cond: unknown, msg: string): void {
  if (cond) console.log('  ok', msg)
  else {
    falhas++
    console.log('  FALHOU', msg)
  }
}

console.log('caminhos com uma pasta so')
{
  const a = 'G:\\App Corte Cenas\\Output\\Fool Night\\S01E05\\shots\\0058.mp4'
  const b = 'G:\\App Corte Cenas\\Output\\Fool Night\\S01E05\\shots\\0061.mp4'
  const c = 'G:\\App Corte Cenas\\Output\\Fool Night\\S01E04\\shots\\0012.mp4'
  ok(pastaComum([a, b]) === 'G:\\App Corte Cenas\\Output\\Fool Night', 'mesmo episodio: deixa S01E05/shots no relativo (o nome solto existe em todo episodio)')
  ok(pastaComum([a, c]) === 'G:\\App Corte Cenas\\Output\\Fool Night', 'dois episodios: a pasta do anime')
  ok(pastaComum([a, 'C:\\Users\\x\\sfx\\ping.mp3']) === null, 'discos diferentes: sem pasta')
  ok(pastaComum([a]) === null, 'um caminho so: nao vale a pena')
  ok(relativo(a, 'G:\\App Corte Cenas\\Output\\Fool Night') === 'S01E05/shots/0058.mp4', 'relativo com /')
  const { valor, pasta } = comPasta([{ cena: 1, clipe: a, grid: { clipe: c } }, { cena: 2, clipe: b, nome: 'G:\\nao e arquivo' }], 'cenas')
  const v = valor as { pasta: string; cenas: { clipe: string; grid?: { clipe: string }; nome?: string }[] }
  ok(pasta === v.pasta && v.cenas[0]!.clipe === 'S01E05/shots/0058.mp4' && v.cenas[0]!.grid!.clipe === 'S01E04/shots/0012.mp4', 'lista vira {pasta, cenas} com os relativos (grid tambem)')
  ok(v.cenas[1]!.nome === 'G:\\nao e arquivo', 'texto que nao e arquivo fica como veio')
  const antes = JSON.stringify([{ clipe: a }, { clipe: b }, { clipe: c }], null, 1).length
  const depois = JSON.stringify(comPasta([{ clipe: a }, { clipe: b }, { clipe: c }]).valor).length
  ok(depois < antes * 0.75, `menor: ${antes} -> ${depois} caracteres`)
  ok(JSON.stringify(semPadrao({ a: 0, b: false, c: [], d: null, e: 'zoom-in', f: 0.1 }, { e: 'zoom-in' })) === '{"a":0,"f":0.1}', 'semPadrao tira vazio, falso e o igual ao padrao (0 fica)')
}

console.log('a volta do relativo')
{
  const raiz = mkdtempSync(join(tmpdir(), 'dangai-enxuto-'))
  try {
    for (const ep of ['S01E04', 'S01E05']) {
      mkdirSync(join(raiz, 'Anime', ep, 'shots'), { recursive: true })
      writeFileSync(join(raiz, 'Anime', ep, 'shots', '0058.mp4'), '')
    }
    writeFileSync(join(raiz, 'Anime', 'S01E05', 'shots', '0061.mp4'), '')
    carregarPastas(raiz) // sem arquivo ainda: comeca vazio
    lembrarPasta(join(raiz, 'Anime'))
    ok(resolverCaminho('S01E05/shots/0058.mp4') === join(raiz, 'Anime', 'S01E05', 'shots', '0058.mp4'), 'relativo + pasta dita = o caminho inteiro')
    ok(resolverCaminho('C:\\x\\y.mp4') === 'C:\\x\\y.mp4', 'absoluto fica como veio')
    let erro = ''
    try {
      resolverCaminho('0058.mp4', pastasDoProjeto([join(raiz, 'Anime', 'S01E04', 'shots', '0058.mp4'), join(raiz, 'Anime', 'S01E05', 'shots', '0061.mp4')]))
    } catch (e) {
      erro = String(e)
    }
    ok(/existe em 2 pastas/.test(erro), 'nome solto em dois episodios do projeto: erro (nunca chuta)')
    erro = ''
    try {
      resolverCaminho('S09E09/shots/0001.mp4')
    } catch (e) {
      erro = String(e)
    }
    ok(/Nao achei/.test(erro), 'relativo que nao existe: erro pedindo o inteiro')
    carregarPastas(raiz) // relido do disco (sobrevive a reabrir o Dangai)
    ok(resolverCaminho('S01E05/shots/0061.mp4').endsWith('0061.mp4'), 'as pastas ditas ficam gravadas')
    const args = resolverArgumentos({ cenas: [{ cena: 1, clipe: 'S01E05/shots/0061.mp4', grid: { clipe: 'S01E04/shots/0058.mp4' }, efeito: 'zoom-in' }], legenda: { captionFont: 'Bangers' } }, [])
    ok(args.cenas[0]!.clipe.startsWith(raiz) && args.cenas[0]!.grid.clipe.startsWith(raiz) && args.cenas[0]!.efeito === 'zoom-in' && args.legenda.captionFont === 'Bangers', 'editar: clipe e grid.clipe resolvidos, o resto intacto')
  } finally {
    rmSync(raiz, { recursive: true, force: true })
  }
}

console.log('conferir agrupado')
{
  const linhas = problemasEmTexto([
    { cena: 9, tipo: 'pouco-movimento', nivel: 'aviso', msg: '1.51 s com movimento 0 (< 10): dividir numa palavra (dividir_cena) ou trocar por um plano animado.' },
    { cena: 7, tipo: 'pouco-movimento', nivel: 'aviso', msg: '1.53 s com movimento 0 (< 10): dividir numa palavra (dividir_cena) ou trocar por um plano animado.' },
    { cena: 1, tipo: 'pouco-movimento', nivel: 'aviso', msg: 'plano quase parado no gancho (movimento 1.1): o gancho pede acao (golpe, aura, salto).' },
    { tipo: 'musica', nivel: 'erro', msg: 'a musica troca 3 vezes (a.mp3 (0 s) -> b.mp3 (31.4 s)): uma no gancho, UMA depois.' },
    { cena: 4, tipo: 'volume', nivel: 'erro', msg: 'SFX x.mp3 em 1.88 s esta 22 dB abaixo da voz (some): ~13 dB abaixo = ganhoDb -7.5 (hoje -16.5).' },
  ])
  const t = linhas.join('\n')
  ok(linhas[0] === 'ERROS (2):' && t.indexOf('ERROS') < t.indexOf('avisos'), 'ERROS antes dos avisos')
  ok((t.match(/dividir numa palavra/g) ?? []).length === 1, 'o conselho comum aparece uma vez so')
  ok(/#7 1\.53 s com movimento 0 \(< 10\)\n {2}#9 1\.51 s/.test(t), 'cada cena fica com a medida, em ordem')
  ok(t.includes('#1 plano quase parado no gancho (movimento 1.1): o gancho pede acao (golpe, aura, salto).'), 'mensagem com outro conselho fica inteira')
  ok(t.includes('a musica troca 3 vezes (a.mp3 (0 s) -> b.mp3 (31.4 s)): uma no gancho') && t.includes('#4 SFX x.mp3'), 'erros unicos inteiros (o ":" dentro de parenteses nao corta)')
}

console.log('faixa "A3"')
{
  ok(faixaDoPedido('A3') === 2 && faixaDoPedido('a1') === 0 && faixaDoPedido(2) === 2 && faixaDoPedido('2') === 2, '"A3" = 2, numero = numero')
  let erro = ''
  try {
    faixaDoPedido('musica')
  } catch (e) {
    erro = String(e)
  }
  ok(/nao existe/.test(erro), 'nome que nao e faixa: erro (antes virava NaN e o projeto ficava invalido)')
  const p: ArquivoDoProjeto = {
    images: [{ path: 'C:/a/0001.mp4', fileName: '0001.mp4', focusX: 0.5 }],
    plan: { scenes: [{ imageIndex: 0, imageIndexB: null, start: 0, end: 2, effect: 'zoom-in', intensity: 0.1 }] },
    trilhas: [{ id: 's1', path: 'C:/p.mp3', fileName: 'p.mp3', faixa: 1, at: 0, durationSec: 1, inicioSec: 0, usarSec: null, gainDb: -10 }],
  }
  const { arquivo } = aplicarLote(p, { sons: { adicionar: [{ arquivo: 'C:/q.mp3', em: 0.5, faixa: 'A4' }], editar: [{ id: 's1', faixa: 'A3' }] } }, { duracao: { 'C:/q.mp3': 1 }, aspecto: {} })
  const ts = arquivo.trilhas as { id: string; faixa: number; fileName: string }[]
  ok(ts.find((x) => x.id === 's1')!.faixa === 2 && ts.find((x) => x.fileName === 'q.mp3')!.faixa === 3, 'editar com "A3"/"A4" grava 2/3')
}

console.log('a fala de cada cena')
{
  const p: ArquivoDoProjeto = {
    images: [{ path: 'C:/a/0001.mp4', fileName: '0001.mp4', focusX: 0.5 }],
    plan: {
      scenes: [
        { imageIndex: 0, imageIndexB: null, start: 0, end: 1, effect: 'zoom-in', intensity: 0.1 },
        { imageIndex: 0, imageIndexB: null, start: 1, end: 2.2, effect: 'zoom-out', intensity: 0.1, transitionIn: 'zoom-in' },
      ],
    },
    transcript: {
      words: [
        { text: 'Mano,', start: 0.1, end: 0.3 },
        { text: 'ele', start: 0.4, end: 0.9 },
        { text: 'APAGA', start: 0.95, end: 1.4 },
        { text: 'todo', start: 1.5, end: 1.8 },
      ],
    },
  }
  const r = resumoDasCenas(p)
  ok(r[0]!['fala'] === 'Mano, ele' && r[1]!['fala'] === 'APAGA todo', 'a palavra vai para a cena onde fica o MEIO dela')
  ok(r[1]!['transicao'] === 'zoom-in' && r[0]!['transicao'] === undefined, 'transicao so quando nao e corte seco')
}

console.log('a grade do ver_cenas')
{
  for (const [q, n] of [
    [2, 76],
    [3, 40],
    [2, 3],
    [1, 8],
  ] as const) {
    const g = gradeDaFolha(q, n)
    const lw = q * 123 - 3
    const W = g.colunas * (lw + 8) - 8
    const linhas = Math.ceil(Math.min(n, g.porFolha) / g.colunas)
    const H = linhas * 239 - 8
    const escala = Math.min(1, 1568 / W, Math.sqrt(1_150_000 / (W * H)))
    ok(W <= 1568 && escala >= 0.8, `${q} quadros x ${n} cenas: ${g.colunas} colunas, ${g.porFolha} por folha, ${W}x${H} px, o Claude ve a ${Math.round(escala * 100)}% (antes 62%)`)
  }
}

console.log('a folha do ver_previa cabe no que o Claude le sem encolher')
for (const deitado of [false, true])
  for (const t of ['folha', 'grande', 'inteiro'] as const) {
    const g = gradeDaPrevia(t, deitado)
    const W = g.porLinha * (g.largura + 6) - 6
    const H = Math.ceil(g.porFolha / g.porLinha) * (g.altura + 24)
    ok(W <= 1568 && H <= 1568 && Math.abs(g.largura / g.altura - (deitado ? 16 / 9 : 9 / 16)) < 0.01, `${deitado ? 'deitado' : 'em pe'} ${t}: ${g.porFolha} por folha, ${W}x${H}`)
  }

async function imagemParada(): Promise<void> {
  console.log('imagem parada como bloco nunca sai preta, em ponto nenhum da cena')
  const pasta = mkdtempSync(join(tmpdir(), 'claude-parada-'))
  const arq = join(pasta, 'arte.png')
  await sharp({ create: { width: 320, height: 180, channels: 3, background: '#ff8800' } }).png().toFile(arq)
  const f = Buffer.from(await folha([{ rotulo: '#1', quadros: [0, 1.4, 6].map((t) => ({ caminho: arq, t, cx: 0.5, zoom: 1 })) }], 1), 'base64')
  const { data, info } = await sharp(f).raw().toBuffer({ resolveWithObject: true })
  const cores = [60, 183, 306].map((x) => data[(100 * info.width + x) * info.channels]!)
  ok(cores.every((c) => c > 200), `comeco, meio e fim: ${cores.join(', ')}`)
  rmSync(pasta, { recursive: true, force: true })
}

void imagemParada().then(() => {
  console.log(falhas ? `\n${falhas} FALHARAM` : '\ntudo ok')
  process.exitCode = falhas ? 1 : 0
})
