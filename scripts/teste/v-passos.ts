/**
 * (2.33) Os passos da edicao pedidos de fora (a ferramenta `passos` do MCP), com o
 * STORE DE VERDADE do editor e uma ponte de mentira: tudo num Ctrl+Z, nada muda se
 * um passo falha, e as contas (clipe sem sobra, som que bate, palavra corrigida).
 */
import assert from 'node:assert/strict'

// ---------------------------------------------------- a janela de mentira
const guardado = new Map<string, string>()
const CLIPE = { largura: 1920, altura: 1080 }
const SONS: Record<string, { durationSec: number; ataqueSec: number; inicioSomSec: number; lufsMomentaneoMax: number }> = {
  'C:/sfx/estalo.wav': { durationSec: 2, ataqueSec: 0.5, inicioSomSec: 0.4, lufsMomentaneoMax: -20 },
  'C:/sfx/berro.wav': { durationSec: 1, ataqueSec: 0.02, inicioSomSec: 0, lufsMomentaneoMax: -4 },
}
let importacoes = 0
const ponte: Record<string, unknown> = {
  importImages: async (paths: string[], focos?: { focusX: number; focusY: number; focusAuto?: boolean }[]) => {
    importacoes++
    if (paths.some((p) => p.includes('nao-existe'))) return { ok: false, error: 'O arquivo não existe.' }
    return { ok: true, value: paths.map((path, i) => imagem(path, { ...(focos?.[i] ?? {}) })) }
  },
  analyzeAudio: async (path: string) => ({ ok: true, value: { path, fileName: path.split('/').pop(), durationSec: SONS[path]?.durationSec ?? 1, peaks: [0.5], rms: [0.2], url: `x:${path}` } }),
  medirSom: async (path: string) => ({ ok: true, value: { path, picoSec: 0, fimSomSec: 1, lufsIntegrado: -20, ...SONS[path] } }),
  prepararSobreposicao: async (path: string) => ({ ok: true, value: { path, tipo: path.endsWith('.mp4') ? 'video' : 'image', durationSec: path.endsWith('.mp4') ? 4 : 5, aspecto: 1, url: `x:${path}` } }),
}
const nada = new Proxy(function () {}, { get: (_t, k) => (k === 'then' ? undefined : nada), apply: () => Promise.resolve({ ok: false, error: 'sem ponte' }) }) as never
Object.assign(globalThis, {
  window: { dangai: new Proxy(ponte, { get: (t, k: string) => t[k] ?? nada }), addEventListener: () => {}, removeEventListener: () => {}, setTimeout, clearTimeout, matchMedia: () => ({ matches: false, addEventListener: () => {} }) },
  localStorage: { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => void guardado.set(k, v), removeItem: (k: string) => void guardado.delete(k) },
})

let n = 0
function imagem(path: string, mais: Record<string, unknown> = {}): never {
  return {
    id: `img${++n}`,
    path,
    fileName: path.split('/').pop(),
    url: `x:${path}`,
    kind: 'video',
    width: CLIPE.largura,
    height: CLIPE.altura,
    durationSec: 6,
    focusX: 0.5,
    focusY: 0.5,
    focusAuto: true,
    section: null,
    invertido: false,
    ...mais,
  } as never
}

/** O editor le o `window` ao nascer: a ponte vem antes dele. */
async function tudo(): Promise<void> {
  const { useProject } = await import('../../src/store/project')
  const { startUndo, desfazer, refazer } = await import('../../src/store/undo')
  const { fazerPassos, falaDoProjeto } = await import('../../src/store/passos')
  const { verOVideo } = await import('../../src/store/previa-do-video')
  const { FLASH_DA_ABERTURA, corrigirPalavra, faltasDeClipe, lugarDoSom, marcacaoDoTrecho } = await import('../../shared/passos')
  const { instanteDe, ondesEmSegundos } = await import('../../shared/onde')
  const { VIDEO_FPS } = await import('../../shared/contract')
  const { cenasNoQuadro } = await import('../../shared/ataque-da-fala')
  startUndo()

  const FALA = 'A espada dele quebrou. O motivo era outro. Ninguem viu a espada antes. E voce sabia disso'
  const palavras = FALA.split(' ').map((text, i) => ({ text, start: 0.1 + i * 0.6, end: 0.1 + i * 0.6 + 0.45 }))
  const FIM = 10.4
  const espera = (ms = 450): Promise<void> => new Promise((r) => setTimeout(r, ms))
  const st = useProject.getState
  const cena = (i: number, start: number, end: number, mais = {}): never =>
    ({ imageIndex: i, imageIndexB: null, start, end, effect: 'zoom-in', intensity: 0.08, effectB: null, intensityB: null, curve: 'linear', sourceStart: 0, sourceStartB: 0, curvePoints: null, camera: null, rotation: 0, transitionIn: 'cut', ...mais }) as never

  async function abrir(mais: Record<string, unknown> = {}): Promise<void> {
    const cortes = [0, palavras[4]!.start, palavras[8]!.start, palavras[13]!.start, FIM]
    useProject.setState({
      audio: { path: 'C:/v/voz.wav', fileName: 'voz.wav', durationSec: FIM, peaks: [], rms: [], url: 'x' } as never,
      transcript: { source: 'whisper', language: 'pt', text: FALA, words: palavras, segments: [], cutCandidates: [], noSom: true } as never,
      script: FALA,
      images: [0, 1, 2, 3].map((i) => imagem(`C:/clipes/${i}.mp4`)),
      plan: { scenes: cenasNoQuadro([0, 1, 2, 3].map((i) => cena(i, cortes[i]!, cortes[i + 1]!))), motivo: '' } as never,
      scriptBlocks: [
        { sentence: 0, text: 'A espada dele quebrou.', start: 0.1, end: palavras[4]!.start },
        { sentence: 1, text: 'O motivo era outro.', start: palavras[4]!.start, end: palavras[8]!.start },
        { sentence: 2, text: 'Ninguem viu a espada antes.', start: palavras[8]!.start, end: palavras[13]!.start },
        { sentence: 3, text: 'E voce sabia disso', start: palavras[13]!.start, end: FIM },
      ] as never,
      blockClips: {}, blockWeights: {}, blockSplits: {}, blockCuts: {},
      trilhas: [], sobreposicoes: [], captionsEdited: false, playhead: 3.3, selectedScene: 1, formato: 'short', rosto: null,
      cenasTrancadas: false, faixasTrancadas: { video: [], audio: [] }, faixasMudas: { video: [], audio: [] } as never, busy: null, error: null,
      ...mais,
    })
    await espera()
  }
  /** O documento, sem o que muda de nome a cada vez. */
  const foto = (): string => JSON.stringify([st().plan, st().images.map((i) => [i.path, i.focusX, i.focusY]), st().trilhas, st().sobreposicoes, st().transcript, st().captions, st().blockClips])
  const falha = async (passos: never[], re: RegExp): Promise<void> => {
    const antes = foto()
    await assert.rejects(() => fazerPassos(passos), (e: Error) => { assert.match(e.message, re); assert.match(e.message, /Nada foi mudado/i); return true })
    await espera()
    assert.equal(foto(), antes, 'um passo que falha deixou o projeto mexido')
  }

  // ---------------------------------------------------- 1. o ponto do video
  {
    const r = { palavras, cenas: [{ start: 0, end: 2.5 }, { start: 2.5, end: 5 }], duracao: FIM }
    assert.equal(instanteDe('espada', r), palavras[1]!.start)
    assert.equal(instanteDe('espada#2', r), palavras[11]!.start)
    assert.equal(instanteDe('espada@3', r), palavras[11]!.start)
    assert.ok(Math.abs(instanteDe('fim:quebrou', r) - palavras[3]!.end) < 1e-9)
    assert.ok(Math.abs(instanteDe('motivo era-0.2', r) - (palavras[5]!.start - 0.2)) < 1e-9)
    assert.equal(instanteDe('cena:2', r), 2.5)
    assert.equal(instanteDe('video:fim', r), FIM)
    assert.throws(() => instanteDe('dragao', r), /dragao/)
    // O "editar" de sempre, com a fala no lugar dos segundos.
    const lote = ondesEmSegundos({ sons: { adicionar: [{ arquivo: 'a', em: 'espada' }] }, cenas: [{ cena: 1 }] }, new Set(['em']), r)
    assert.equal(lote.sons.adicionar[0]!.em as unknown as number, palavras[1]!.start)
  }

  // ---------------------------------------------------- 2. tudo num Ctrl+Z, sem mexer na tela dele
  {
    await abrir()
    const antes = foto()
    const r = await fazerPassos([
      { tipo: 'cena', cena: 2, velocidade: 0.5, focoY: 0.2, efeito: 'pan-left', intensidade: 0.05, curva: 'chega-rapido' },
      { tipo: 'transicao', cena: 3, transicao: 'zoom-in', quadros: 8, intensidade: 0.4 },
      { tipo: 'cena', cena: 4, clipe: 'C:/clipes/novo.mp4', entrada: 1.5, focoX: 0.3 },
      { tipo: 'som', arquivo: 'C:/sfx/estalo.wav', bate: 'motivo' },
      { tipo: 'imagem', arquivo: 'C:/i/cartao.png', em: 'ninguem', duracao: 1.2, opacidade: 0.8, fadeEntrada: 0.1, cartao: { entrada: 'girar' }, faixa: 'V2' },
      { tipo: 'ajuste', flash: true },
    ] as never)
    assert.equal(r.feitos.length, 6)
    const s = st()
    assert.equal(s.plan!.scenes[1]!.velocidade, 0.5)
    assert.equal(s.images[1]!.focusY, 0.2)
    assert.deepEqual(s.plan!.scenes[1]!.curvePoints, [0, 0, 0.052, 0.964])
    assert.equal(s.plan!.scenes[2]!.transitionIn, 'zoom-in')
    assert.equal(s.plan!.scenes[2]!.transicao?.frames, 8)
    assert.equal(s.images[3]!.path, 'C:/clipes/novo.mp4')
    assert.equal(s.images[3]!.focusX, 0.3)
    assert.equal(s.plan!.scenes[3]!.sourceStart, 1.5)
    // A pancada (0,5 s do arquivo) cai na palavra, e o silencio do comeco ficou de fora.
    const t = s.trilhas[0]!
    assert.ok(Math.abs(t.at + (0.5 - t.inicioSec) - palavras[5]!.start) < 0.002, 'a pancada saiu do lugar')
    assert.ok(t.inicioSec > 0.35 && t.inicioSec <= 0.4)
    const [cartao, flash] = [s.sobreposicoes.find((o) => o.tipo === 'image')!, s.sobreposicoes.find((o) => o.tipo === 'ajuste')!]
    assert.equal(cartao.faixa, 1)
    assert.equal(cartao.opacidade, 0.8)
    assert.equal(cartao.cartao?.entrada, 'girar')
    assert.equal(flash.at, 0)
    assert.equal(flash.cor?.exposicao, FLASH_DA_ABERTURA.cor.exposicao)
    assert.equal(flash.cor?.curvas.mestre.length, 4)
    // A tela dele ficou onde estava.
    assert.equal(s.playhead, 3.3)
    assert.equal(s.selectedScene, 1)
    assert.equal(s.error, null)
    assert.ok(!Object.getOwnPropertySymbols(s.plan!.scenes[0]!).length, 'o numero da cena ficou colado nela')
    const depois = foto()
    await espera()
    desfazer()
    assert.equal(foto(), antes, 'um Ctrl+Z tinha de desfazer o pedido inteiro')
    refazer()
    assert.equal(foto(), depois, 'e o Ctrl+Y, refazer')
  }

  // ---------------------------------------------------- 3. um passo que falha nao deixa nada
  {
    await abrir()
    await falha([{ tipo: 'som', arquivo: 'C:/sfx/estalo.wav', em: 1 }, { tipo: 'cena', cena: 9, velocidade: 2 }] as never, /Passo 2 \(cena\).*cena 9/)
    await falha([{ tipo: 'cena', cena: 1, velocidad: 2 }] as never, /velocidad/)
    await falha([{ tipo: 'dividir', em: 3 }, { tipo: 'cena', cena: 1, clipe: 'C:/nao-existe.mp4' }] as never, /não existe/)
    await falha([{ tipo: 'cena', cena: 1, velocidade: 9 }] as never, /0\.25 a 4/)
    await falha([{ tipo: 'cena', cena: 1, efeitoB: 'zoom-in' }] as never, /dividida/)
    await falha([{ tipo: 'transicao', cena: 2, transicao: 'estrela' }] as never, /estrela/)
  }

  // ---------------------------------------------------- 4. juntar, mover o corte e dividir: "cena 4" continua sendo a 4
  {
    await abrir()
    const [a, b, c, d] = st().plan!.scenes
    await fazerPassos([
      { tipo: 'juntar', cena: 2 },
      { tipo: 'mover-corte', cena: 4, para: 'voce' },
      { tipo: 'cena', cena: 4, zoom: 1.3, zoomEm: { x: 0.4, y: 0.6 } },
      { tipo: 'dividir', em: 'motivo' },
    ] as never)
    const s = st().plan!.scenes
    assert.equal(s.length, 4)
    assert.equal(s[0]!.start, a!.start)
    assert.ok(Math.abs(s[1]!.start - palavras[5]!.start) < 0.03)
    assert.equal(s[1]!.end, b!.end)
    assert.equal(s[2]!.start, c!.start)
    assert.ok(Math.abs(s[3]!.start - palavras[14]!.start) < 0.03)
    assert.equal(s[3]!.end, d!.end)
    assert.equal(s[3]!.escala, 1.3)
    assert.equal(st().images.length, 4)
    await abrir()
    await fazerPassos([{ tipo: 'juntar', cena: 2, com: 'proxima' }] as never)
    assert.equal(st().plan!.scenes.length, 3)
    assert.equal(st().plan!.scenes[1]!.start, b!.start)
    assert.equal(st().images[st().plan!.scenes[1]!.imageIndex]!.path, 'C:/clipes/2.mp4')
  }

  // ---------------------------------------------------- 5. a sobra do clipe e a do render
  {
    await abrir()
    // 2,4 s de cena num clipe de 6 s que entra em 3,5: chega ao fim da cena, e nao ao da transicao.
    const r = await fazerPassos([
      { tipo: 'cena', cena: 2, entrada: 3.5 },
      { tipo: 'transicao', cena: 3, transicao: 'zoom-in', quadros: 16 },
    ] as never)
    const s = st()
    const [f] = faltasDeClipe(s.plan!, s.images, null, FIM)
    assert.ok(f && f.cena === 1 && f.naTransicao, 'nao viu o clipe sem sobra')
    assert.ok(r.avisos.some((a) => /Cena 2: sem sobra para a transição/.test(a)), r.avisos.join('|'))
    const r2 = await fazerPassos([{ tipo: 'cena', cena: 1, espelhar: true }] as never, { encaixar: true })
    assert.equal(faltasDeClipe(st().plan!, st().images, null, FIM).length, 0, 'encaixar nao resolveu')
    assert.ok(r2.avisos.some((a) => /entrada de 3\.50/.test(a)))
    // Um triz mais tarde ja faltaria.
    const plan = st().plan!
    const apertado = { ...plan, scenes: plan.scenes.map((c, i) => (i === 1 ? { ...c, sourceStart: c.sourceStart! + 0.05 } : c)) }
    assert.equal(faltasDeClipe(apertado, st().images, null, FIM).length, 1)
  }

  // ---------------------------------------------------- 6. dois clipes do mesmo desenho emendam
  {
    await abrir()
    await fazerPassos([{ tipo: 'cena', cena: 3, comecouEm: 'cena:2' }] as never)
    const s = st().plan!.scenes
    assert.ok(Math.abs(s[2]!.sourceStart! - (s[2]!.start - s[1]!.start)) < 0.002)
  }

  // ---------------------------------------------------- 7. o som
  {
    const m = { durationSec: 2, ataqueSec: 0.5, inicioSomSec: 0.4 }
    const l = lugarDoSom({ bate: 5 }, m)
    assert.ok(Math.abs(l.at + 0.5 - l.inicioSec - 5) < 0.002 && l.pulou > 0.35)
    // Perto do comeco do video entra ja andado, e a pancada continua no ponto.
    const cedo = lugarDoSom({ bate: 0.05 }, m)
    assert.equal(cedo.at, 0)
    assert.ok(Math.abs(cedo.bateEm! - 0.05) < 0.002)
    // Um riser termina onde se pede.
    const riser = lugarDoSom({ ate: 8 }, { durationSec: 3 })
    assert.equal(riser.at, 5)
    await abrir()
    const r = await fazerPassos([{ tipo: 'som', arquivo: 'C:/sfx/berro.wav', em: 1, volume: 0 }] as never)
    assert.ok(r.avisos.some((a) => /cobre a voz/.test(a)))
    // Sem volume, ele desce sozinho ate nao cobrir.
    const r2 = await fazerPassos([{ tipo: 'som', arquivo: 'C:/sfx/berro.wav', em: 4 }] as never)
    assert.ok(!r2.avisos.some((a) => /cobre a voz/.test(a)))
    const [um, dois] = st().trilhas
    assert.equal(um!.gainDb, 0)
    assert.ok(dois!.gainDb < -5)
    // Mover um que ja esta: continua o mesmo, no volume dele. Faixa ocupada recusa e diz quem.
    await fazerPassos([{ tipo: 'som', id: dois!.id, bate: 'espada#2' }] as never)
    const t = st().trilhas.find((x) => x.id === dois!.id)!
    assert.equal(t.gainDb, dois!.gainDb)
    assert.ok(Math.abs(t.at + 0.02 - palavras[11]!.start) < 0.01)
    await falha([{ tipo: 'som', arquivo: 'C:/sfx/estalo.wav', em: 1, faixa: 'A1' }] as never, /A1 já tem "berro\.wav"/)
    await fazerPassos([{ tipo: 'tirar', ids: [um!.id] }] as never)
    assert.equal(st().trilhas.length, 1)
  }

  // ---------------------------------------------------- 8. a palavra que saiu atrasada
  {
    await abrir()
    const antes = st().plan!.scenes[2]!.start
    await fazerPassos([{ tipo: 'palavra', palavra: 'Ninguem', comeca: palavras[8]!.start - 0.3 }] as never)
    const s = st()
    const w = s.transcript!.words
    assert.ok(Math.abs(w[8]!.start - (palavras[8]!.start - 0.3)) < 0.002)
    assert.ok(w[7]!.end <= w[8]!.start + 1e-6, 'a vizinha passou por cima')
    assert.ok(s.plan!.scenes[2]!.start < antes - 0.25, 'o corte ficou para tras')
    assert.equal(s.plan!.scenes[1]!.end, s.plan!.scenes[2]!.start)
    assert.ok(s.captions.some((c) => c.from === Math.round(s.plan!.scenes[2]!.start * VIDEO_FPS)), 'a legenda nao foi junto')
    assert.throws(() => corrigirPalavra(palavras, 8, 8, { comeca: 1 }), /passaria por cima/)
  }

  // ---------------------------------------------------- 9. marcar e montar
  {
    const t = { start: palavras[0]!.start, end: palavras[4]!.start, text: 'A espada dele quebrou.' }
    const m = marcacaoDoTrecho(t, palavras, [{ arquivo: 'a' }, { arquivo: 'b', junto: true }, { arquivo: 'c', palavra: 'quebrou' }], FIM)
    assert.deepEqual([m.unioes, m.cortes, m.blocos], [[0], [3], [[0, 1], [2]]])
    assert.throws(() => marcacaoDoTrecho(t, palavras, [{ arquivo: 'a' }, { arquivo: 'b', palavra: 'motivo' }], FIM), /não diz "motivo"/)
    await abrir()
    const r = await fazerPassos([
      { tipo: 'marcar', trecho: 1, cenas: [{ arquivo: 'C:/clipes/a.mp4', focoX: 0.2 }, { arquivo: 'C:/clipes/b.mp4', palavra: 'quebrou', entrada: 2, efeito: 'zoom-out' }] },
      { tipo: 'marcar', trecho: 2, cenas: [{ arquivo: 'C:/clipes/c.mp4' }, { arquivo: 'C:/clipes/d.mp4', junto: true, entrada: 1, focoY: 0.3 }] },
      { tipo: 'marcar', trecho: 3, cenas: [{ arquivo: 'C:/clipes/e.mp4' }] },
      { tipo: 'marcar', trecho: 4, cenas: [{ arquivo: 'C:/clipes/e.mp4' }] },
      { tipo: 'montar' },
      { tipo: 'cena', cena: 4, velocidade: 0.8 },
    ] as never)
    const s = st()
    const c = s.plan!.scenes
    assert.equal(c.length, 5)
    const nome = (i: number | null): string => (i === null ? '-' : s.images[i]!.path.slice(-5, -4))
    assert.deepEqual(c.map((x) => nome(x.imageIndex) + nome(x.imageIndexB)), ['a-', 'b-', 'cd', 'e-', 'e-'])
    assert.ok(Math.abs(c[1]!.start - palavras[3]!.start) < 0.03)
    assert.equal(c[1]!.sourceStart, 2)
    assert.equal(c[1]!.effect, 'zoom-out')
    assert.equal(c[2]!.sourceStartB, 1)
    assert.equal(s.images[c[0]!.imageIndex]!.focusX, 0.2)
    assert.equal(s.images[c[2]!.imageIndexB!]!.focusY, 0.3)
    assert.equal(c[3]!.velocidade, 0.8)
    assert.ok(r.avisos.some((a) => /duas cenas seguidas: 5/.test(a)), r.avisos.join('|'))
    // As metades trocam com tudo o que e delas.
    await fazerPassos([{ tipo: 'cena', cena: 3, trocarMetades: true, efeitoB: 'zoom-out' }] as never)
    const z = st().plan!.scenes[2]!
    assert.deepEqual([nome(z.imageIndex), nome(z.imageIndexB), z.sourceStart, z.sourceStartB, z.effectB], ['d', 'c', 1, 0, 'zoom-out'])
  // A palavra que abre a cena aponta para ela, e nao para a anterior.
  await fazerPassos([{ tipo: 'cena', em: 'quebrou', giro: 90 }, { tipo: 'transicao', cenas: [2, 4], transicao: 'light' }] as never)
  assert.deepEqual(st().plan!.scenes.map((x) => x.transitionIn), ['cut', 'light', 'cut', 'light', 'cut'])
  assert.deepEqual(st().plan!.scenes.map((x) => x.rotation ?? 0), [0, 90, 0, 0, 0])
  }

  // ---------------------------------------------------- 10. ler a fala
  {
    await abrir()
    const texto = await falaDoProjeto({ de: 'motivo', ate: 'ninguem' })
    assert.match(texto, /trecho 2 \(.*cena 2\): motivo@3\.10/)
    assert.ok(!texto.includes('espada@'))
    const tudo = await falaDoProjeto()
    assert.equal(tudo.split('\n').length, 4)
    assert.equal([...tudo.matchAll(/@/g)].length, palavras.length)
  }

  // ---------------------------------------------------- 11. ver o video sem mexer nele
  {
    await abrir()
    const pedidos: { quadros: number[]; durationInFrames: number; props: { scenes: unknown[] } }[] = []
    ponte['verPrevia'] = async (p: (typeof pedidos)[number]) => {
      pedidos.push(p)
      return { ok: true, value: p.quadros.map((quadro) => ({ quadro, jpeg: new Uint8Array() })) }
    }
    const antes = foto()
    // Um corte e o PRIMEIRO quadro da cena nova; os seguidos ficam em volta dele.
    const corte = Math.round(st().plan!.scenes[1]!.start * VIDEO_FPS)
    const r = await verOVideo({ em: ['cena:2'], seguidos: 4, escala: 0.25 })
    assert.deepEqual(r.map((q) => q.quadro), [corte - 2, corte - 1, corte, corte + 1])
    assert.deepEqual(r.map((q) => q.cena), [1, 1, 2, 2])
    const m = await verOVideo({ cenas: 'todas', em: ['voce'], escala: 0.25 })
    assert.equal(m.length, 5)
    assert.ok(m.some((q) => q.fala === 'voce' && q.cena === 4))
    assert.equal(pedidos[1]!.props.scenes.length, 4)
    await assert.rejects(() => verOVideo({ em: [1, 3, 5, 7], seguidos: 40, escala: 1 }), /peça até 60/)
    await assert.rejects(() => verOVideo({ escala: 1 }), /Diga o que ver/)
    assert.equal(foto(), antes)
    assert.equal(st().playhead, 3.3)
  }

  assert.ok(importacoes > 0)
}

tudo().then(
  () => {
    console.log('v-passos: tudo certo')
    process.exit(0)
  },
  (e) => {
    console.error(e)
    process.exit(1)
  },
)
