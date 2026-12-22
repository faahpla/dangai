import { EFEITO_ATE_SEC, encaixarNoCorte, estaloDoTrecho, volumeQueNaoCobreAVoz } from '../../shared/encaixar-som'
import { cenasParaOlhar, cenasRepetidas, conferirQuadros, conferirSons, janelaVista, type QuadroVisto } from '../../shared/conferir'
import { barraPreta, focoNoPonto, planoDoTamanho, sujeitoDoClipe, tamanhoDaCabeca, type CabecaVista } from '../../shared/plano-da-cena'
import { silenciosDoSinal, temVozNoTrecho } from '../../shared/edicao-de-audio'
import { medirLoudness } from '../../shared/loudness'
import type { ImageAsset, Scene } from '../../shared/contract'

/**
 * O CONFERIR (2.30): close, barra preta, personagem cortado, cena repetida, som
 * alto e fora do corte; em quem o clipe se centra; e a respiracao que partia a
 * pausa em duas.
 */
let falhas = 0
const ok = (nome: string, certo: boolean, extra = ''): void => {
  if (!certo) falhas++
  console.log(`${certo ? 'ok  ' : 'ERRO'} ${nome}${extra ? ` (${extra})` : ''}`)
}
const perto = (a: number, b: number, e = 0.01): boolean => Math.abs(a - b) <= e

const VERTICAL = 9 / 16
const img = (p: Partial<ImageAsset> & { path: string }): ImageAsset =>
  ({ id: p.path, fileName: p.path, url: 'u', urlSource: 's', width: 1920, height: 1080, thumbnail: '', focusX: 0.5, focusY: 0.5, focusAuto: false, kind: 'video', section: null, durationSec: 5, ...p }) as ImageAsset
const cena = (p: Partial<Scene> & { imageIndex: number; start: number; end: number }): Scene =>
  ({ imageIndexB: null, effect: 'nenhum', intensity: 0.1, effectB: null, intensityB: null, curve: 'linear', curvePoints: null, camera: null, sourceStart: 0, sourceStartB: 0, rotation: 0, transitionIn: 'cut', ...p }) as unknown as Scene
const cab = (x: number, y: number, w: number, h: number, c = 0.9): CabecaVista => ({ x, y, w, h, c })
const visto = (p: Partial<QuadroVisto>): QuadroVisto => ({ cabecas: [], barra: { cima: 0, baixo: 0, esquerda: 0, direita: 0 }, aspecto: 16 / 9, ...p })

// ------------------------------------------------------------ o plano
ok('cabeca pequena e plano aberto', planoDoTamanho(tamanhoDaCabeca(cab(0.4, 0.3, 0.08, 0.2))) === 'aberto')
ok('cabeca quase da altura da tela e close', planoDoTamanho(tamanhoDaCabeca(cab(0.3, 0.1, 0.4, 0.85))) === 'close')
ok('olho em tela cheia (baixo e largo) tambem e close', planoDoTamanho(tamanhoDaCabeca(cab(0.1, 0.3, 0.8, 0.4))) === 'close')
ok('ninguem no quadro', planoDoTamanho(0) === 'vazio')
{
  const w = 160
  const h = 90
  const tela = (preta: (x: number, y: number) => boolean, v = 120): Uint8Array => Uint8Array.from({ length: w * h }, (_, i) => (preta(i % w, Math.floor(i / w)) ? 4 : v))
  ok('barra em cima e embaixo', perto(barraPreta(tela((_, y) => y < 10 || y >= 80), w, h), 20 / 90))
  ok('barra dos lados', perto(barraPreta(tela((x) => x < 20 || x >= 140), w, h), 40 / 160))
  ok('so o ceu preto em cima nao e barra', barraPreta(tela((_, y) => y < 30), w, h) === 0)
  ok('cena toda escura nao e barra', barraPreta(tela(() => false, 5), w, h) === 0)
}

// ------------------------------------------------------------ em quem centrar
{
  const a = [cab(0.1, 0.2, 0.15, 0.3), cab(0.7, 0.2, 0.2, 0.4)]
  const s = sujeitoDoClipe([a, a, a])!
  ok('sem ninguem citado, fica com o maior', perto(s.x, 0.8), s.x.toFixed(2))
  const citada = a.map((c, i) => ({ ...c, citado: i === 0 }))
  ok('quem a frase cita ganha do maior', perto(sujeitoDoClipe([citada, citada, citada])!.x, 0.175))
  const passa = sujeitoDoClipe([[cab(0.2, 0.3, 0.15, 0.3)], [cab(0.2, 0.3, 0.15, 0.3), cab(0.7, 0.3, 0.17, 0.34)], [cab(0.2, 0.3, 0.15, 0.3)]])!
  ok('quem so passa na frente nao manda', perto(passa.x, 0.275), passa.x.toFixed(2))
  ok('ninguem = null', sujeitoDoClipe([[], [], []]) === null)
  ok('o foco poe a cabeca no meio da janela', perto(focoNoPonto({ x: 0.5, y: 0.5 }, 16 / 9, VERTICAL).focusX, 0.5) && focoNoPonto({ x: 0.02, y: 0.5 }, 16 / 9, VERTICAL).focusX === 0)
}

// ------------------------------------------------------------ os quadros
{
  const im = [img({ path: 'a.mp4' })]
  const s = [cena({ imageIndex: 0, start: 0, end: 2 })]
  const j = janelaVista(s[0]!, im[0]!, VERTICAL)
  ok('a janela 9:16 no meio do 16:9', perto(j.width, 0.316) && perto(j.left, 0.342) && j.top === 0)
  const tipos = (v: QuadroVisto, sc = s, i = im): string => conferirQuadros(sc, i, VERTICAL, [{ cena: 0, visto: v }]).map((a) => a.tipo).join()
  ok('personagem bem na tela: nada', tipos(visto({ cabecas: [cab(0.42, 0.2, 0.15, 0.35)] })) === '')
  ok('super close', tipos(visto({ cabecas: [cab(0.25, 0, 0.5, 1)] })) === 'super-close')
  ok('cabeca enorme na frente, quase fora da tela, nao e o close', tipos(visto({ cabecas: [cab(0, 0, 0.45, 0.95), cab(0.45, 0.3, 0.12, 0.25)] })) === '')
  ok('a nuca na frente com o personagem inteiro atras nao e close', tipos(visto({ cabecas: [cab(0, 0, 0.6, 0.95), cab(0.45, 0.3, 0.12, 0.25)] })) === '')
  ok('rosto cortado pela borda', tipos(visto({ cabecas: [cab(0.22, 0.2, 0.2, 0.4)] })) === 'personagem-cortado')
  ok('com outro inteiro na tela, nao avisa', tipos(visto({ cabecas: [cab(0.22, 0.2, 0.2, 0.4), cab(0.45, 0.2, 0.15, 0.3)] })) === '')
  ok('a tela mostra outra coisa de proposito', tipos(visto({ cabecas: [cab(0.05, 0.2, 0.2, 0.4)] })) === '')
  const barra = { cima: 0.12, baixo: 0.12, esquerda: 0, direita: 0 }
  ok('barra preta aparecendo', tipos(visto({ barra })) === 'barra-preta')
  ok('aproximado, a barra sai', tipos(visto({ barra }), [cena({ imageIndex: 0, start: 0, end: 2, escala: 1.35 })]) === '')
  ok('zoom aumenta a cabeca na tela', tipos(visto({ cabecas: [cab(0.38, 0.15, 0.24, 0.6)] }), [cena({ imageIndex: 0, start: 0, end: 2, escala: 1.8 })]) === 'super-close')
}
{
  const im = [img({ path: 'a.mp4' }), img({ path: 'b.mp4' }), img({ path: 'rosto.mp4' })]
  const cs = [
    cena({ imageIndex: 0, start: 0, end: 1, sourceStart: 0 }),
    cena({ imageIndex: 0, start: 1, end: 2, sourceStart: 1 }),
    cena({ imageIndex: 1, start: 2, end: 3 }),
    cena({ imageIndex: 0, start: 3, end: 4, sourceStart: 0.1 }),
    cena({ imageIndex: 2, start: 4, end: 5 }),
    cena({ imageIndex: 2, start: 5, end: 6 }),
  ]
  const r = cenasRepetidas(cs, im, 'rosto.mp4')
  ok('repetida: so a que volta depois, e nao a continuacao nem o rosto', r.length === 1 && r[0]!.scene === 3, r.map((a) => a.scene).join())
  ok('outro pedaco do mesmo clipe nao e repeticao', cenasRepetidas([cs[0]!, cs[2]!, cena({ imageIndex: 0, start: 3, end: 4, sourceStart: 3 })], im, null).length === 0)
  ok('o rosto dele e a tela dividida nao sao olhados', cenasParaOlhar([cs[4]!, cena({ imageIndex: 0, start: 0, end: 1, rosto: 'cima' }), cs[2]!], im, 'rosto.mp4').map((c) => c.cena).join() === '2')
}

// ------------------------------------------------------------ os sons
{
  const som = { at: 4.9, durationSec: 0.6, inicioSec: 0, usarSec: null }
  ok('o estalo cai no corte', perto(encaixarNoCorte(som, 0.17, [2, 5, 8])!.at, 4.83))
  ok('longe de todo corte, fica onde ele soltou', encaixarNoCorte({ ...som, at: 6.4 }, 0.17, [2, 5, 8]) === null)
  ok('riser termina no corte, e nao comeca nele', encaixarNoCorte({ at: 5, durationSec: 1.9, inicioSec: 0, usarSec: null }, 1.76, [5]) === null && perto(encaixarNoCorte({ at: 3.4, durationSec: 1.9, inicioSec: 0, usarSec: null }, 1.76, [5])!.at, 3.24))
  ok('musica nao encaixa', encaixarNoCorte({ at: 4.9, durationSec: EFEITO_ATE_SEC + 60, inicioSec: 0, usarSec: null }, 0.1, [5]) === null)
  ok('som aparado conta o estalo do pedaco', perto(estaloDoTrecho({ durationSec: 3, inicioSec: 0.5, usarSec: 1 }, 0.8)!, 0.3) && estaloDoTrecho({ durationSec: 3, inicioSec: 1, usarSec: 1 }, 0.5) === undefined)
  ok('som mais alto que a voz desce para 4 dB abaixo dela', volumeQueNaoCobreAVoz(-9, 0) === -9)
  ok('som no volume dele fica como veio', volumeQueNaoCobreAVoz(-20, 0) === null && volumeQueNaoCobreAVoz(null, 0) === null)
  const cs = [cena({ imageIndex: 0, start: 0, end: 5 }), cena({ imageIndex: 0, start: 5, end: 9 })]
  const conf = (at: number, lufs: number): string => conferirSons([{ id: 'x', fileName: 'Soco.mp3', at, durationSec: 0.6, inicioSec: 0, usarSec: null, gainDb: 0, medida: { ataqueSec: 0.1, lufsMomentaneoMax: lufs } }], cs).map((a) => a.tipo).join()
  ok('som no corte e baixo: nada', conf(4.9, -24) === '')
  ok('som que bate depois do corte', conf(5.15, -24) === 'som-fora-do-corte')
  ok('som alto', conf(4.9, -8) === 'som-alto')
}

// ------------------------------------------------------------ o estalo e a respiracao
{
  const taxa = 48000
  const x = new Float32Array(taxa)
  // Um sopro que cresce por 0,3 s e bate em 0,5.
  for (let i = 0; i < taxa; i++) x[i] = Math.sin(i * 0.3) * (i < 0.5 * taxa ? 0.02 : 0.5 * Math.exp(-(i - 0.5 * taxa) / 4000))
  ok('o ataque e onde o som bate', perto(medirLoudness([x], taxa).ataqueSec, 0.5, 0.015))
}
{
  const taxa = 48000
  const x = new Float32Array(taxa * 4)
  let acaso = 7
  const ruido = (): number => ((acaso = (acaso * 16807) % 2147483647) / 2147483647) * 2 - 1
  const voz = (de: number, ate: number, v: number): void => {
    for (let i = Math.round(de * taxa); i < ate * taxa; i++) for (let k = 1; k < 8; k++) x[i] = x[i]! + (v / k) * Math.sin((2 * Math.PI * 130 * k * i) / taxa)
  }
  const sopro = (de: number, ate: number, v: number): void => {
    for (let i = Math.round(de * taxa); i < ate * taxa; i++) x[i] = x[i]! + v * ruido()
  }
  voz(0, 1.4, 0.3)
  sopro(1.7, 2, 0.02) // a respiracao no meio da pausa
  sopro(2.2, 2.22, 0.02) // um estalinho
  voz(2.4, 4, 0.3)
  const db: number[] = []
  for (let k = 0; k + 480 <= x.length; k += 480) {
    let s = 0
    for (let q = k; q < k + 480; q++) s += x[q]! * x[q]!
    db.push(10 * Math.log10(s / 480 + 1e-12))
  }
  const temVoz = (a: number, b: number): boolean => temVozNoTrecho(x, taxa, a * 0.01, b * 0.01)
  ok('sem olhar a voz, a respiracao partia a pausa', silenciosDoSinal(db, 0.01).length === 0)
  const s = silenciosDoSinal(db, 0.01, undefined, temVoz)
  ok('com respiracao no meio, a pausa e uma so', s.length === 1 && perto(s[0]!.de, 1.4, 0.03) && perto(s[0]!.ate, 2.4, 0.03), JSON.stringify(s))
  // Uma palavra dita baixinho no mesmo lugar NAO pode sumir.
  voz(1.7, 2, 0.025)
  const db2 = db.map((_, k) => {
    let q = 0
    for (let i = k * 480; i < (k + 1) * 480; i++) q += x[i]! * x[i]!
    return 10 * Math.log10(q / 480 + 1e-12)
  })
  ok('palavra dita baixinho fica', silenciosDoSinal(db2, 0.01, undefined, temVoz).every((p) => p.ate <= 1.72 || p.de >= 1.98))
}

console.log(falhas === 0 ? '\nTudo certo.' : `\n${falhas} falha(s).`)
process.exit(falhas === 0 ? 0 : 1)
