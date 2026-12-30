/** O ROSTO DELE NO VIDEO (shared/rosto.ts, shared/plan.ts): lugares, cortes, sincronia, legenda. */
import { novaEdicao, CADEIA_PADRAO, cortarEm, apagarTrechos, type EdicaoDeAudio, type VideoDaGravacao } from '@shared/edicao-de-audio'
import { VIDEO_FPS, type ImageAsset, type Scene } from '@shared/contract'
import { toRenderProps } from '@shared/plan'
import { juntarComOProximo, separarTrecho } from '@shared/juntar'
import {
  acharDeslocamento,
  caixaDoAnime,
  caixaDoRosto,
  cortesComZoom,
  ehCapaDoRosto,
  enquadrarNaCaixa,
  enquadrarSoEu,
  imagemNaCaixa,
  lugaresNoQuadro,
  lugarDoBloco,
  presencaDoRosto,
  receitaDoRosto,
  rostoDoProjetoSchema,
  trechosDoRosto,
  videoNaAgulha,
  videosDaEdicao,
  type LugarDoRosto,
  LUGARES_DO_ROSTO,
} from '@shared/rosto'

let falhas = 0
function confere(nome: string, ok: boolean, extra = ''): void {
  console.log(`${ok ? 'ok  ' : 'FALHOU'} ${nome}${ok ? '' : ` ${extra}`}`)
  if (!ok) falhas++
}
const perto = (a: number, b: number, e = 1e-6): boolean => Math.abs(a - b) <= e

const rosto = rostoDoProjetoSchema.parse({ caminho: 'C:/g/eu (rosto).mp4', capa: 'C:/g/eu (rosto).jpg', largura: 1920, altura: 1080, duracao: 20 })
const video: VideoDaGravacao = { caminho: 'C:/g/eu.mp4', desloc: 0.5, largura: 1920, altura: 1080, duracao: 60 }

// ------------------------------------------------- os dois quadros nunca abrem fresta
{
  for (const aspecto of [9 / 16, 16 / 9]) {
    for (const l of ['cima', 'baixo', 'esquerda', 'direita'] as LugarDoRosto[]) {
      const r = caixaDoRosto(l, l, rosto, aspecto)
      const a = caixaDoAnime(l, l, rosto)
      confere(`${l} (${aspecto.toFixed(2)}): as duas metades cobrem a tela`, perto(r.w * r.h + a.w * a.h, 1))
    }
    const j = caixaDoRosto('janela', 'janela', rosto, aspecto)
    confere(`janelinha dentro da tela (${aspecto.toFixed(2)})`, j.x >= 0 && j.y >= 0 && j.x + j.w <= 1 && j.y + j.h <= 1)
  }
  // Durante a troca do "so anime" para o dividido, anime + rosto continuam cobrindo tudo.
  const trechos = trechosDoRosto([
    { de: 0, ate: 48, lugar: 'nenhum' },
    { de: 48, ate: 96, lugar: 'baixo' },
    { de: 96, ate: 144, lugar: 'cheio' },
  ])
  let fresta = 0
  for (let q = 40; q < 144; q++) {
    const l = lugaresNoQuadro(q, trechos, rosto, 9 / 16)
    // Na vertical: do que for mais alto ate o pe, sem buraco entre o fim do anime e o comeco do rosto.
    if (l.rosto.opacidade > 0 && l.lugar !== 'nenhum') fresta = Math.max(fresta, l.rosto.y - (l.anime.y + l.anime.h))
  }
  confere('troca sem fresta entre o anime e o rosto', fresta < 1e-6, String(fresta))
  // Toda troca, de todo lugar para todo lugar: nenhum ponto da tela fica preto.
  const furos: string[] = []
  for (const a of LUGARES_DO_ROSTO)
    for (const b of LUGARES_DO_ROSTO)
      for (const asp of [9 / 16, 16 / 9])
        for (let q = 47; q < 62; q++) {
          const l = lugaresNoQuadro(q, trechosDoRosto([{ de: 0, ate: 48, lugar: a }, { de: 48, ate: 96, lugar: b }]), rosto, asp)
          const dentro = (c: typeof l.rosto, x: number, y: number): boolean =>
            x >= c.x - 1e-9 && x <= c.x + c.w + 1e-9 && y >= c.y - 1e-9 && y <= c.y + c.h + 1e-9
          for (let x = 0.05; x < 1; x += 0.15)
            for (let y = 0.05; y < 1; y += 0.15) if (!dentro(l.anime, x, y) && !(l.rosto.opacidade === 1 && dentro(l.rosto, x, y))) furos.push(`${a}>${b} q${q}`)
        }
  confere('nenhuma troca deixa faixa preta', furos.length === 0, [...new Set(furos)].slice(0, 6).join(' | '))
  confere('so anime -> so eu e corte seco', lugaresNoQuadro(48, trechosDoRosto([{ de: 0, ate: 48, lugar: 'nenhum' }, { de: 48, ate: 96, lugar: 'cheio' }]), rosto, 9 / 16).rosto.w === 1)
  const p = presencaDoRosto(trechosDoRosto([{ de: 0, ate: 48, lugar: 'cima' }, { de: 48, ate: 96, lugar: 'nenhum' }]), 'desliza')
  confere('o rosto existe ate acabar de sair', p.length === 1 && p[0]!.ate > 48 && p[0]!.ate < 70, JSON.stringify(p))
}

// --------------------------------------------------- os cortes do som sao os da imagem
{
  const pronta = (e: EdicaoDeAudio) => receitaDoRosto(e, videosDaEdicao(e), e.trechos.reduce((m, x) => Math.max(m, x.em + x.ate - x.de), 0) / (e.cadeia.velocidade / 100), VIDEO_FPS)
  const base = novaEdicao('C:/g/eu.mp4', 20, CADEIA_PADRAO, video)
  const inteira = pronta(base)
  confere('sem corte: um pedaco so', inteira.pedacos.length === 1 && perto(inteira.pedacos[0]!.inicio, 0.5), JSON.stringify(inteira.pedacos))
  confere('do tamanho da narracao', inteira.quadros === Math.ceil(20 * VIDEO_FPS))

  // Corta em 5 e 8 e apaga o meio, puxando o resto.
  const c1 = cortarEm(base.trechos, 5)
  const c2 = cortarEm(c1, 8)
  const meio = c2.find((x) => perto(x.de, 5, 0.01))!
  const semMeio = apagarTrechos(c2, new Set([meio.id]), true)
  const cortada = { ...base, trechos: semMeio }
  const r = pronta(cortada)
  confere('apagar o meio: dois pedacos', r.pedacos.length === 2, JSON.stringify(r.pedacos))
  confere('o segundo comeca nos 8 s da gravacao', perto(r.pedacos[1]!.inicio, 8.5, 0.03), String(r.pedacos[1]?.inicio))
  confere('a emenda fica em 5 s', r.cortes.length === 1 && perto(r.cortes[0]!, 5, 0.03))
  confere('a soma dos quadros e o video inteiro', r.pedacos.reduce((n, p) => n + p.quadros, 0) === r.quadros)

  const rapida = pronta({ ...cortada, cadeia: { ...CADEIA_PADRAO, velocidade: 115 } })
  confere('115%: a emenda anda junto', perto(rapida.cortes[0]!, 5 / 1.15, 0.03) && perto(rapida.fator, 1.15))
  confere('115%: a fonte continua no mesmo instante', perto(rapida.pedacos[1]!.inicio, 8.5, 0.05), String(rapida.pedacos[1]?.inicio))

  // Cortar sem apagar nao e emenda: a imagem continua.
  confere('corte sem apagar nada nao pula', pronta({ ...base, trechos: c2 }).pedacos.length === 1)

  // Uma correcao so de audio por cima, na faixa 2: ali nao ha boca para mostrar? A de baixo continua.
  const comVao = { ...base, trechos: apagarTrechos(c2, new Set([meio.id]), false) }
  const v = pronta(comVao)
  confere('um silencio no meio: a imagem continua sem pulo', v.pedacos.length === 1, JSON.stringify(v.pedacos))
  const correcao = { id: 'k1', caminho: 'C:/g/fix.mp3', nome: 'fix.mp3', duracao: 4 }
  const soSom: EdicaoDeAudio = {
    ...comVao,
    correcoes: [correcao],
    trechos: [...comVao.trechos, { de: 0, ate: 3, em: 5, faixa: 0, ganhoDb: 0, fonte: 'k1', id: 'x1' }],
  }
  const s = pronta(soSom)
  confere('correcao so de audio: o rosto para ali', s.parado.length === 1 && perto(s.parado[0]![0], 5, 0.05) && s.pedacos.some((p) => p.parado), JSON.stringify(s))
  const filmada = { ...soSom, correcoes: [{ ...correcao, video: { ...video, caminho: 'C:/g/fix.mp4', desloc: 0 } }] }
  const f = pronta(filmada)
  confere('correcao filmada: o rosto dela entra', f.parado.length === 0 && f.pedacos.some((p) => p.fonte === 'k1' && perto(p.inicio, 0, 0.05)), JSON.stringify(f.pedacos))
  const ag = videoNaAgulha(cortada, videosDaEdicao(cortada), 6)
  confere('na agulha em 6 s, o video mostra 9,5 s', ag !== null && perto(ag.t, 9.5, 0.02), JSON.stringify(ag))
}

// ----------------------------------------------------------- casar microfone e celular
{
  // Uma "voz": silabas em tempos sorteados (semente fixa).
  let x = 7
  const sorte = (): number => (x = (x * 16807) % 2147483647) / 2147483647
  const voz = new Float32Array(6000)
  for (let t = 40; t < 5900; ) {
    const dura = 8 + Math.floor(sorte() * 22)
    const alto = 0.2 + sorte() * 0.8
    for (let i = 0; i < dura && t + i < voz.length; i++) voz[t + i] = alto * Math.sin((Math.PI * i) / dura)
    t += dura + 3 + Math.floor(sorte() * (sorte() > 0.8 ? 70 : 14))
  }
  // O celular comecou 3,21 s antes, com a sala fazendo barulho.
  const celular = new Float32Array(7000)
  for (let i = 0; i < celular.length; i++) celular[i] = (voz[i - 321] ?? 0) * 0.4 + 0.02 + sorte() * 0.02
  const a = acharDeslocamento(voz, celular, 0.01, 60)
  confere('acha os 3,21 s de diferenca', perto(a.desloc, 3.21, 0.011), JSON.stringify(a))
  confere('com confianca', a.confianca > 0.5, String(a.confianca))
  const outra = new Float32Array(7000)
  for (let t = 0; t < 6900; ) {
    const dura = 8 + Math.floor(sorte() * 22)
    for (let i = 0; i < dura; i++) outra[t + i] = sorte()
    t += dura + 5 + Math.floor(sorte() * 40)
  }
  const n = acharDeslocamento(voz, outra, 0.01, 60)
  confere('outra fala: diz que nao bate', n.confianca < 0.4, String(n.confianca))
}

// -------------------------------------------------------------------- enquadrar
{
  const face = { x: 0.7, y: 0.35, alto: 0.2 }
  const fonte = { largura: 1920, altura: 1080 }
  const e = enquadrarNaCaixa(face, fonte, 9 / 16, { alto: 0.2, y: 0.38 })
  const i = imagemNaCaixa(1080, 1920, 1920, 1080, e)
  const cx = (i.left + face.x * i.width) / 1080
  confere('o rosto fora do centro vai para o meio da tela vertical', perto(cx, 0.5, 0.02), String(cx))
  confere('a imagem cobre a tela', i.left <= 0 && i.top <= 0 && i.left + i.width >= 1080 - 1e-6 && i.top + i.height >= 1920 - 1e-6)
  // (2.33) O "so eu" ja aproximado: as sete gravacoes dele, com o zoom que ele aprovou onde ha um.
  const gravacoes = [
    { n: 'asta', f: { x: 0.4948, y: 0.473, alto: 0.3048 }, w: 1440, h: 2560, aprovado: 1.15, cabelo: 0.235, queixo: 0.64 },
    { n: 'gohan', f: { x: 0.5109, y: 0.476, alto: 0.3218 }, w: 1440, h: 2560, aprovado: 1.15, cabelo: 0.2, queixo: 0.646 },
    { n: 'julius', f: { x: 0.5125, y: 0.512, alto: 0.2855 }, w: 1440, h: 2560, aprovado: 1.25, cabelo: 0.278, queixo: 0.663 },
    { n: 'yuno', f: { x: 0.5073, y: 0.4915, alto: 0.2849 }, w: 1440, h: 2560, cabelo: 0.28, queixo: 0.65 },
    { n: 'chifre', f: { x: 0.4948, y: 0.3646, alto: 0.279 }, w: 1080, h: 1920, cabelo: 0.155, queixo: 0.525 },
    { n: 'escala', f: { x: 0.5177, y: 0.478, alto: 0.3535 }, w: 1080, h: 1920, cabelo: 0.245, queixo: 0.67 },
    { n: 'ia', f: { x: 0.4865, y: 0.4446, alto: 0.33 }, w: 1080, h: 1920, cabelo: 0.22, queixo: 0.64 },
  ]
  for (const g of gravacoes) {
    const eu = enquadrarSoEu(g.f, { largura: g.w, altura: g.h }, 9 / 16, 0.05)
    if (g.aprovado) confere(`${g.n}: o zoom que ele aprovou`, perto(eu.zoom, g.aprovado, 0.03), String(eu.zoom))
    // Plano aberto e plano aproximado dos cortes, com os 2% da camera.
    for (const extra of [1, 1.07]) {
      const t = imagemNaCaixa(1080, 1920, g.w, g.h, eu, extra)
      const onde = (y: number): number => (t.top + y * t.height) / 1920
      confere(`${g.n} x${extra}: o cabelo perto do topo, sem encostar`, onde(g.cabelo) > 0.04 && onde(g.cabelo) < 0.17, onde(g.cabelo).toFixed(3))
      confere(`${g.n} x${extra}: o queixo acima da legenda`, onde(g.queixo) < 0.69, onde(g.queixo).toFixed(3))
      confere(`${g.n} x${extra}: sem amolecer`, t.width / g.w <= 1.201, (t.width / g.w).toFixed(3))
      // As maos e o microfone moram no pe da gravacao: no plano aberto ele fica inteiro.
      if (extra === 1) confere(`${g.n}: o pe da gravacao continua na tela`, t.top + t.height <= 1920 * 1.03, String((t.top + t.height) / 1920))
      confere(`${g.n} x${extra}: ele no meio`, perto((t.left + g.f.x * t.width) / 1080, 0.5, 0.03))
    }
  }
  const colado = enquadrarSoEu({ x: 0.5, y: 0.5, alto: 0.5 }, { largura: 1080, altura: 1920 }, 9 / 16, 0.05)
  const c = imagemNaCaixa(1080, 1920, 1080, 1920, colado)
  confere('colado na camera: nao aproxima mais', colado.zoom <= 1.05 && c.top <= 0, JSON.stringify(colado))
  const longe = enquadrarSoEu({ x: 0.5, y: 0.4, alto: 0.08 }, { largura: 1440, altura: 2560 }, 9 / 16, 0.05)
  confere('gravado de longe: aproxima ate onde continua nitido', longe.zoom > 1.4 && longe.zoom * 0.75 * 1.07 <= 1.2, JSON.stringify(longe))
  confere('emendas coladas nao piscam zoom', cortesComZoom([2, 2.3, 5]).length === 2)
}

// ------------------------------------------------------------------ o plano do video
{
  const img = (path: string, kind: 'image' | 'video'): ImageAsset =>
    ({ id: path, path, fileName: path, kind, url: `u:${path}`, urlSource: `s:${path}`, thumbnail: '', width: 1920, height: 1080, focusX: 0.5, focusY: 0.5, durationSec: kind === 'video' ? 10 : null, section: null, sectionName: null }) as unknown as ImageAsset
  const cena = (i: number, a: number, b: number, extra: Partial<Scene> = {}): Scene =>
    ({ imageIndex: i, imageIndexB: null, start: a, end: b, effect: 'zoom-in', intensity: 0.1, effectB: null, intensityB: null, curve: 'linear', sourceStart: 0, sourceStartB: 0, curvePoints: null, camera: null, rotation: 0, transitionIn: 'cut', ...extra }) as Scene
  const imagens = [img('a.mp4', 'video'), img('C:/g/eu (rosto).jpg', 'image'), img('b.mp4', 'video')]
  const plano = { scenes: [cena(0, 0, 2), cena(1, 2, 4), cena(2, 4, 6, { rosto: 'baixo' }), cena(1, 6, 8)] }
  const legenda = [{ text: 'OI', from: 50, durationInFrames: 20, words: [{ text: 'OI', from: 50, durationInFrames: 20 }] }]
  const sem = toRenderProps(plano, imagens, legenda as never, null as never, undefined, undefined, 8)
  confere('projeto sem rosto: nada muda', sem.rosto == null && sem.captions[0]!.y === undefined)
  const com = toRenderProps(plano, imagens, legenda as never, null as never, undefined, undefined, 8, undefined, undefined, undefined, undefined, { ...rosto, url: 'r.mp4' })
  confere('os lugares por bloco', com.scenes.map((c) => c.lugar).join() === 'nenhum,cheio,baixo,cheio', com.scenes.map((c) => c.lugar).join())
  confere('o rosto entra no video', com.rosto?.url === 'r.mp4' && com.rosto.presenca.length === 1)
  confere('a legenda desce quando so ele aparece', (com.captions[0]!.y ?? 1) < 0.3, String(com.captions[0]!.y))
  // bloco que nasce 1 quadro antes do corte (2 s = quadro 48) e vive depois dele: vai para a tela de depois
  const adiantada = [{ text: 'JA', from: 47, durationInFrames: 12, words: [{ text: 'JA', from: 47, durationInFrames: 12 }] }]
  const ad = toRenderProps(plano, imagens, adiantada as never, null as never, undefined, undefined, 8, undefined, undefined, undefined, undefined, { ...rosto, url: 'r.mp4' })
  confere('a legenda que adianta 1 quadro vai para o lugar da tela nova', (ad.captions[0]!.y ?? 1) < 0.3, String(ad.captions[0]!.y))
  const naVelha = [{ text: 'FIM', from: 40, durationInFrames: 10, words: [{ text: 'FIM', from: 40, durationInFrames: 10 }] }]
  const nv = toRenderProps(plano, imagens, naVelha as never, null as never, undefined, undefined, 8, undefined, undefined, undefined, undefined, { ...rosto, url: 'r.mp4' })
  confere('a que mora quase toda na tela velha fica nela', nv.captions[0]!.y === undefined, String(nv.captions[0]!.y))
  confere('a duracao do video nao muda', com.rosto?.total === sem.scenes.reduce((n, c) => n + c.durationInFrames, 0))
  confere('a capa vale mesmo em outra pasta', ehCapaDoRosto('D:\\outra\\eu (rosto).jpg', rosto))
  confere('anime com "so eu" volta atras sem perder a cena', lugarDoBloco({ rosto: 'cheio' }, 'a.mp4', rosto) === 'cheio' && lugarDoBloco({}, 'a.mp4', rosto) === 'nenhum')
}

// ------------------------------------------------ a escolha da frase anda com a frase
{
  const b = (t: string, i: number, r?: LugarDoRosto) => ({ text: t, start: i, end: i + 1, sentence: i, ...(r ? { rosto: r } : {}) })
  const m = { blocos: [b('a', 0), b('b', 1, 'cima'), b('c', 2, 'janela')], porBloco: {}, pesos: {}, unioes: {}, cortes: {}, ativo: null }
  const j = juntarComOProximo(m, 0)!
  confere('juntar guarda o jeito', j.blocos[0]!.rosto === 'cima' && j.blocos[1]!.rosto === 'janela')
  confere('separar guarda o jeito', separarTrecho(j, 0)!.blocos.map((x) => x.rosto).join() === 'cima,cima,janela')
}

console.log(falhas === 0 ? '\nTudo certo.' : `\n${falhas} falha(s).`)
process.exit(falhas === 0 ? 0 : 1)
