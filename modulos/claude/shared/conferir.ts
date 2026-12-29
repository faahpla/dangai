import type { ArquivoDoProjeto } from './ferramentas'
import { duracaoDaTrilha } from './trilhas'

/**
 * [claude] O CHECKLIST DA SKILL dangai-edicao, com numero (28/11).
 *
 * No Black Clover S02E09 a v1 teve 42 de 57 cenas trocadas, e quase tudo era
 * regra ja escrita na skill: close sem grid, cena parada longa, congelamento,
 * musica trocando muito, SFX baixo, cenas pouco animadas. O MCP nao tinha como
 * checar sozinho. Aqui as regras viram conta sobre o projeto + o que o main
 * mediu (duracao dos clipes, movimento, rosto, quadros vizinhos, volume).
 *
 * Puro: as medidas chegam prontas. Medida que falta = a regra dela fica de fora
 * (e o resumo diz), nunca um problema inventado.
 */

export const LIMITES = {
  /** Congela: entrada + duracao > clipe - isto (Kikansha E20 item 10). */
  folgaDoFimSec: 0.1,
  /** Cena parada e longa = duas (Black Clover item 5): >= 1,4 s e movimento < 10. */
  longaSec: 1.4,
  movimentoMinimo: 10,
  /** No gancho, plano quase parado (o ranking: < 5 = quieto). */
  movimentoMinimoNoGancho: 5,
  /** Gancho: ~1 corte por segundo (Overgeared 0,54 = parado; Kikansha 1,5 = picotado; Black Clover final 1,43 com o "Mano"). */
  cortesPorSegundo: [0.75, 1.45] as [number, number],
  ganchoCenaMaxSec: 1.2,
  ganchoPrimeiraMaxSec: 1.0,
  /** Rosto na janela: altura em fracao do quadro (o 16:9 inteiro). >= close = grid; >= extremo = nunca. */
  rostoClose: 0.45,
  rostoExtremo: 0.75,
  /** Vizinhas parecidas (scripts/vizinhas.py). */
  vizinhaDif: 25,
  vizinhaHist: 0.25,
  /** Seta e Ping no mesmo instante (s). */
  setaPingSec: 0.15,
  /** Mais trocas de musica que isto = erro (Black Clover: uma faixa so ate a virada). */
  trocasDeMusica: 2,
  /**
   * Volume EFETIVO (LUFS do trecho + ganho) abaixo da voz do VIDEO (o render normaliza a
   * narracao em -14 LUFS). Calibrado no Black Clover E09: na final que o Levi deixou os SFX
   * ficaram 11-16,6 dB abaixo e a musica 11-12; na v1 os risers/impactos estavam 18,7-23,8
   * abaixo e ele subiu 5-8 dB ("SFX baixo demais", Kikansha item 12).
   */
  sfxAbaixoDaVoz: [9, 18] as [number, number],
  musicaAbaixoDaVoz: [9, 16] as [number, number],
}

export interface RostoMedido {
  /** Altura do maior rosto DENTRO da janela, em fracao da altura do quadro 16:9. */
  altura: number
}

export interface MedidasDaConferencia {
  /** Duracao de cada clipe (s), pelo caminho como esta no projeto. */
  duracaoDoClipe: Record<string, number>
  /** Movimento do TRECHO usado de cada cena (indice 0..), cima e baixo. */
  movimento?: Record<number, { cima: number | null; baixo?: number | null }>
  /** O maior rosto na janela de cada cena em tela cheia (null = nenhum achado). */
  rosto?: Record<number, RostoMedido | null>
  /** Personagens de cada clipe (da Biblioteca), pelo caminho normalizado (barra /, minusculo). */
  personagens?: Record<string, string[]>
  /** Ultimo quadro da cena k-1 contra o 1o da cena k: indice k. */
  vizinhas?: Record<number, { dif: number; hist: number }>
  /** LUFS: da voz e de cada trilha (pelo id), no trecho que toca, sem o ganho. */
  volume?: { voz: number | null; trilhas: Record<string, number | null> }
}

export interface Problema {
  /** Numero da cena (1 = a primeira); ausente = do video inteiro. */
  cena?: number
  tipo:
    | 'repetido'
    | 'congela'
    | 'close-sem-grid'
    | 'grid-mesmo-personagem'
    | 'vizinhas-parecidas'
    | 'pouco-movimento'
    | 'gancho'
    | 'seta-sem-ping'
    | 'musica'
    | 'volume'
  /** erro = regra que o Levi ja cobrou; aviso = conferir com o olho. */
  nivel: 'erro' | 'aviso'
  msg: string
}

const r1 = (v: number): number => Math.round(v * 10) / 10
const r2 = (v: number): number => Math.round(v * 100) / 100
const nomeDo = (caminho: string): string => caminho.split(/[\\/]/).pop() ?? caminho
export const chaveDoCaminho = (c: string): string => c.replace(/\\/g, '/').toLowerCase()
const normal = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .trim()

const EH_SETA = /seta|arrow|flecha|pngtree/i
const EH_PING = /ping/i

/**
 * Onde o GANCHO acaba, do melhor dado ao pior: a secao "gancho" do Gerar recap
 * (`modulos.recap.secoes`), as imagens com sectionName "Gancho", a 1a frase do
 * roteiro (a 1a palavra com . ! ?), ou 5 s.
 */
export function fimDoGancho(p: ArquivoDoProjeto): { fim: number; fonte: string } {
  const recap = (p['modulos'] as { recap?: { secoes?: { papel: string; fim: number }[] } } | undefined)?.recap
  const sec = recap?.secoes?.find((s) => s.papel === 'gancho')
  if (sec && sec.fim > 0) return { fim: sec.fim, fonte: 'secao gancho do Gerar recap' }
  const cenas = p.plan.scenes
  let fim = 0
  for (const s of cenas) {
    const img = p.images[s['imageIndex'] as number]
    if (img && /gancho|hook/i.test(String(img['sectionName'] ?? ''))) fim = s['end'] as number
    else break
  }
  if (fim > 0) return { fim, fonte: 'imagens da parte "Gancho"' }
  const palavras = (p['transcript'] as { words?: { text: string; end: number }[] } | null | undefined)?.words ?? []
  const ponto = palavras.find((w) => /[.!?]["')\]]*$/.test(w.text.trim()))
  if (ponto) return { fim: ponto.end, fonte: '1a frase do roteiro' }
  return { fim: 5, fonte: 'sem roteiro: os 5 primeiros segundos' }
}

interface Uso {
  cena: number
  metade: 'cima' | 'baixo'
  entrada: number
  dur: number
  start: number
}

/** O que e musica (o resto e SFX): o papel do recap, ou arquivo longo tocando um trecho de verdade, ou com ducking. */
export function ehMusica(t: Record<string, unknown>): boolean {
  const papel = (t['modulos'] as { recap?: { papel?: string } } | undefined)?.recap?.papel
  if (papel) return papel === 'musica'
  if (t['ducking']) return true
  return (t['durationSec'] as number) >= 30 && duracaoDaTrilha(t) >= 3
}

export function conferirProjeto(
  p: ArquivoDoProjeto,
  m: MedidasDaConferencia,
): { problemas: Problema[]; gancho: { fim: number; fonte: string; cenas: number; cortesPorSegundo: number }; ficaramDeFora: string[] } {
  const L = LIMITES
  const problemas: Problema[] = []
  const deFora: string[] = []
  const cenas = p.plan.scenes
  const gancho = fimDoGancho(p)
  const noGancho = (s: Record<string, unknown>): boolean => (s['start'] as number) < gancho.fim - 0.05
  const img = (i: unknown): Record<string, unknown> | undefined => (typeof i === 'number' ? p.images[i] : undefined)
  const caminhoDe = (i: unknown): string => String(img(i)?.['path'] ?? '')

  // ------------------------------------------------ usos de cada clipe
  const usos = new Map<string, Uso[]>()
  cenas.forEach((s, k) => {
    const d = (s['end'] as number) - (s['start'] as number)
    const metades: ['cima' | 'baixo', unknown, unknown][] = [['cima', s['imageIndex'], s['sourceStart']]]
    if (typeof s['imageIndexB'] === 'number') metades.push(['baixo', s['imageIndexB'], s['sourceStartB']])
    for (const [metade, i, e] of metades) {
      const c = caminhoDe(i)
      if (!c) continue
      const lista = usos.get(chaveDoCaminho(c)) ?? []
      lista.push({ cena: k + 1, metade, entrada: typeof e === 'number' ? e : 0, dur: d, start: s['start'] as number })
      usos.set(chaveDoCaminho(c), lista)
    }
  })

  // 1. Clipe repetido fora do gancho (so o do gancho pode voltar, uma vez, de fecho).
  for (const [chave, lista] of usos) {
    if (lista.length < 2) continue
    // A continuacao (a mesma cena dividida, o clipe seguindo de onde parou) nao e repeticao.
    const reais = lista.filter((u, i) => {
      const a = lista[i - 1]
      return !(a && a.metade === u.metade && a.cena === u.cena - 1 && Math.abs(a.entrada + a.dur - u.entrada) < 0.15)
    })
    if (reais.length < 2) continue
    const dentro = reais.filter((u) => noGancho(cenas[u.cena - 1]!))
    const fora = reais.filter((u) => !noGancho(cenas[u.cena - 1]!))
    if (fora.length >= 2 || dentro.length >= 2) {
      const onde = reais.map((u) => `${u.cena}${u.metade === 'baixo' ? ' (baixo)' : ''}`).join(', ')
      problemas.push({
        cena: (fora[1] ?? dentro[1] ?? reais[1]!).cena,
        tipo: 'repetido',
        nivel: 'erro',
        msg: `${nomeDo(chave)} aparece nas cenas ${onde}${dentro.length >= 2 ? ' (duas vezes no gancho)' : ''}: so a cena do gancho pode voltar, e uma vez.`,
      })
    }
  }

  // 2. Congelamento (as duas metades).
  cenas.forEach((s, k) => {
    const d = (s['end'] as number) - (s['start'] as number)
    const metades: ['cima' | 'baixo', unknown, unknown][] = [['cima', s['imageIndex'], s['sourceStart']]]
    if (typeof s['imageIndexB'] === 'number') metades.push(['baixo', s['imageIndexB'], s['sourceStartB']])
    for (const [metade, i, e] of metades) {
      // Em parallax o clipe e um quadro congelado de proposito.
      if (s[metade === 'cima' ? 'parallax' : 'parallaxB']) continue
      const c = caminhoDe(i)
      const dc = m.duracaoDoClipe[c]
      if (!(dc && dc > 0)) continue
      const entrada = typeof e === 'number' ? e : 0
      if (entrada + d > dc - L.folgaDoFimSec + 1e-6) {
        const max = dc - L.folgaDoFimSec - d
        const parado = entrada + d - dc
        problemas.push({
          cena: k + 1,
          tipo: 'congela',
          // Passou do fim do arquivo: o ultimo quadro fica parado na tela. So no ultimo 0,1 s: o
          // quadro pode ser o da cena seguinte (o corte do AnCut), conferir com o olho.
          nivel: parado >= 0.1 ? 'erro' : 'aviso',
          msg:
            `${metade === 'baixo' ? 'metade de baixo: ' : ''}${nomeDo(c)} tem ${r2(dc)} s; entrada ${r2(entrada)} + ${r2(d)} s ` +
            (parado >= 0.1
              ? `CONGELA ${r2(parado)} s no ultimo quadro `
              : parado > 0.005
                ? `passa ${r2(parado)} s do fim (congela pouco, e o ultimo quadro pode ser a cena seguinte) `
                : 'entra no ultimo 0,1 s (pode mostrar a cena seguinte) ') +
            (max >= 0 ? `(entrada no maximo ${r2(max)})` : '(o clipe e curto demais para a cena: troque ou divida)'),
        })
      }
    }
  })

  // 3. Rosto grande em tela cheia sem grid.
  if (m.rosto) {
    cenas.forEach((s, k) => {
      if (typeof s['imageIndexB'] === 'number') return
      const r = m.rosto![k]
      if (!r) return
      if (r.altura >= L.rostoExtremo) {
        problemas.push({ cena: k + 1, tipo: 'close-sem-grid', nivel: 'erro', msg: `close EXTREMO em tela cheia (rosto ${Math.round(r.altura * 100)}% da altura): trocar ou grid com outra pessoa.` })
      } else if (r.altura >= L.rostoClose) {
        // Aviso: o detector mede o MAIOR rosto e o Levi deixou closes de ~47% na final do Black Clover.
        problemas.push({ cena: k + 1, tipo: 'close-sem-grid', nivel: 'aviso', msg: `close em tela cheia (rosto ${Math.round(r.altura * 100)}% da altura): close so em grid (cima e baixo com pessoas diferentes).` })
      }
    })
  } else deFora.push('rosto grande (sem o detector)')

  // 4. Grid com o mesmo personagem em cima e embaixo.
  if (m.personagens) {
    let semNome = 0
    cenas.forEach((s, k) => {
      if (typeof s['imageIndexB'] !== 'number') return
      const a = m.personagens![chaveDoCaminho(caminhoDe(s['imageIndex']))] ?? []
      const b = m.personagens![chaveDoCaminho(caminhoDe(s['imageIndexB']))] ?? []
      if (!a.length || !b.length) {
        semNome++
        return
      }
      const comuns = a.filter((x) => b.some((y) => normal(y) === normal(x)))
      if (comuns.length) {
        // As mesmas pessoas nas duas metades = erro. Com gente a mais numa metade (a etiqueta
        // lista todo mundo do plano: um grupo pequeno no fundo), pode ser outra pessoa em foco.
        const iguais = new Set(a.map(normal)).size === new Set(b.map(normal)).size && comuns.length === new Set(a.map(normal)).size
        problemas.push({
          cena: k + 1,
          tipo: 'grid-mesmo-personagem',
          nivel: iguais ? 'erro' : 'aviso',
          msg: iguais
            ? `grid com ${comuns.join(', ')} em cima E embaixo: pessoas diferentes em cada metade.`
            : `${comuns.join(', ')} nas duas metades do grid (cima: ${a.join(', ')}; baixo: ${b.join(', ')}): confira no ver_cenas se nao e a mesma pessoa em foco.`,
        })
      }
    })
    if (semNome) deFora.push(`personagem no grid: ${semNome} grid(s) com metade sem nome na Biblioteca`)
  } else deFora.push('personagem no grid (Biblioteca sem nomes)')

  // 5. Vizinhas parecidas (o fim de uma com o comeco da outra).
  if (m.vizinhas) {
    for (const [k, v] of Object.entries(m.vizinhas)) {
      const i = Number(k)
      if (v.dif < L.vizinhaDif || v.hist < L.vizinhaHist) {
        problemas.push({
          cena: i + 1,
          tipo: 'vizinhas-parecidas',
          nivel: 'aviso',
          msg: `parecida com a cena ${i} (dif ${r1(v.dif)}, hist ${r2(v.hist)}): mesmo enquadramento seguido? troque o angulo/assunto de uma.`,
        })
      }
    }
  } else deFora.push('vizinhas parecidas')

  // 6. Cena longa com pouco movimento (camera livre ja se mexe).
  if (m.movimento) {
    cenas.forEach((s, k) => {
      const v = m.movimento![k]
      if (!v) return
      const mov = Math.max(v.cima ?? -1, v.baixo ?? -1)
      if (mov < 0) return
      const d = (s['end'] as number) - (s['start'] as number)
      const livre = Boolean(s['camera']) || Boolean(s['cameraB']) || Boolean(s['parallax']) || Boolean(s['parallaxB'])
      if (d >= L.longaSec - 1e-6 && mov < L.movimentoMinimo && !livre) {
        problemas.push({ cena: k + 1, tipo: 'pouco-movimento', nivel: 'aviso', msg: `${r2(d)} s com movimento ${r1(mov)} (< ${L.movimentoMinimo}): dividir numa palavra (dividir_cena) ou trocar por um plano animado.` })
      } else if (noGancho(s) && mov < L.movimentoMinimoNoGancho && !livre) {
        problemas.push({ cena: k + 1, tipo: 'pouco-movimento', nivel: 'aviso', msg: `plano quase parado no gancho (movimento ${r1(mov)}): o gancho pede acao (golpe, aura, salto).` })
      }
    })
  } else deFora.push('movimento das cenas')

  // 7. Gancho: ~1 corte por segundo, cena <= 1,2 s, a 1a <= 1 s, nenhum clipe em duas seguidas.
  const doGancho = cenas.map((s, k) => ({ s, k })).filter(({ s }) => noGancho(s))
  const cps = gancho.fim > 0 ? doGancho.length / gancho.fim : 0
  if (doGancho.length) {
    if (cps < L.cortesPorSegundo[0]) {
      problemas.push({ tipo: 'gancho', nivel: 'erro', msg: `gancho parado: ${doGancho.length} cenas em ${r2(gancho.fim)} s (${r2(cps)}/s; ~1 por segundo).` })
    } else if (cps > L.cortesPorSegundo[1]) {
      problemas.push({ tipo: 'gancho', nivel: 'aviso', msg: `gancho picotado: ${doGancho.length} cenas em ${r2(gancho.fim)} s (${r2(cps)}/s; ~1 por segundo, so os melhores).` })
    }
    doGancho.forEach(({ s, k }, j) => {
      const d = (s['end'] as number) - (s['start'] as number)
      const teto = j === 0 ? L.ganchoPrimeiraMaxSec : L.ganchoCenaMaxSec
      if (d > teto + 1e-6) problemas.push({ cena: k + 1, tipo: 'gancho', nivel: 'erro', msg: `cena do gancho com ${r2(d)} s (${j === 0 ? 'a 1a' : 'cada uma'} no maximo ${teto} s).` })
      const ant = doGancho[j - 1]
      if (ant && caminhoDe(ant.s['imageIndex']) && chaveDoCaminho(caminhoDe(ant.s['imageIndex'])) === chaveDoCaminho(caminhoDe(s['imageIndex']))) {
        problemas.push({ cena: k + 1, tipo: 'gancho', nivel: 'erro', msg: `o mesmo clipe da cena ${k} (${nomeDo(caminhoDe(s['imageIndex']))}) em duas cenas seguidas do gancho.` })
      }
    })
  }

  // 8. Seta sem Ping no mesmo instante.
  const trilhas = (p.trilhas ?? []) as Record<string, unknown>[]
  const pings = trilhas.filter((t) => EH_PING.test(String(t['fileName'] ?? t['path'] ?? '')))
  const cenaEm = (t: number): number | undefined => {
    const k = cenas.findIndex((s) => t >= (s['start'] as number) - 1e-6 && t < (s['end'] as number))
    return k >= 0 ? k + 1 : undefined
  }
  for (const o of (p.sobreposicoes ?? []) as Record<string, unknown>[]) {
    if (!EH_SETA.test(String(o['fileName'] ?? o['path'] ?? ''))) continue
    const at = o['at'] as number
    const perto = pings.find((t) => Math.abs((t['at'] as number) - at) <= L.setaPingSec + 1e-6)
    if (!perto) {
      const mais = pings.map((t) => (t['at'] as number) - at).sort((a, b) => Math.abs(a) - Math.abs(b))[0]
      problemas.push({
        cena: cenaEm(at),
        tipo: 'seta-sem-ping',
        nivel: 'erro',
        msg: `seta ${String(o['fileName'])} em ${r2(at)} s sem Ping junto${mais !== undefined ? ` (o Ping mais perto esta a ${r2(mais)} s)` : ''}: seta = Ping, sempre, no mesmo instante.`,
      })
    }
  }

  // 9. Musica trocando mais de 2 vezes (dividir a MESMA faixa nao e troca).
  const musicas = trilhas.filter(ehMusica).sort((a, b) => (a['at'] as number) - (b['at'] as number))
  let trocas = 0
  const ordem: string[] = []
  musicas.forEach((t, i) => {
    const ant = musicas[i - 1]
    if (!ant || chaveDoCaminho(String(ant['path'])) !== chaveDoCaminho(String(t['path']))) {
      if (ant) trocas++
      ordem.push(`${nomeDo(String(t['path']))} (${r1(t['at'] as number)} s)`)
    }
  })
  if (trocas > L.trocasDeMusica) {
    problemas.push({ tipo: 'musica', nivel: 'erro', msg: `a musica troca ${trocas} vezes (${ordem.join(' -> ')}): uma no gancho, UMA depois (e a da virada, se tiver).` })
  }

  // 10. Volume de SFX e musica em relacao a voz (LUFS do trecho + ganho).
  if (m.volume && m.volume.voz !== null) {
    const voz = m.volume.voz
    for (const t of trilhas) {
      const lufs = m.volume.trilhas[String(t['id'])]
      if (lufs === null || lufs === undefined) continue
      const efetivo = lufs + ((t['gainDb'] as number) ?? 0)
      const abaixo = voz - efetivo
      const musica = ehMusica(t)
      const [min, max] = musica ? L.musicaAbaixoDaVoz : L.sfxAbaixoDaVoz
      const at = t['at'] as number
      const sugestao = (alvo: number): number => r1(voz - alvo - lufs)
      if (abaixo > max) {
        problemas.push({
          cena: cenaEm(at),
          tipo: 'volume',
          nivel: 'erro',
          msg: `${musica ? 'musica' : 'SFX'} ${nomeDo(String(t['path']))} em ${r2(at)} s esta ${r1(abaixo)} dB abaixo da voz (some): ~${musica ? 12 : 13} dB abaixo = ganhoDb ${sugestao(musica ? 12 : 13)} (hoje ${t['gainDb']}).`,
        })
      } else if (abaixo < min) {
        problemas.push({
          cena: cenaEm(at),
          tipo: 'volume',
          nivel: 'erro',
          msg: `${musica ? 'musica' : 'SFX'} ${nomeDo(String(t['path']))} em ${r2(at)} s esta so ${r1(abaixo)} dB abaixo da voz (briga com ela): ~${musica ? 12 : 13} dB abaixo = ganhoDb ${sugestao(musica ? 12 : 13)} (hoje ${t['gainDb']}).`,
        })
      }
    }
  } else deFora.push('volume (sem medir a voz)')

  problemas.sort((a, b) => (a.cena ?? 0) - (b.cena ?? 0))
  return { problemas, gancho: { ...gancho, cenas: doGancho.length, cortesPorSegundo: r2(cps) }, ficaramDeFora: deFora }
}

/** Ultimo quadro x primeiro quadro (64x36 RGB), a conta do scripts/vizinhas.py. */
export function compararQuadros(a: Uint8Array, b: Uint8Array): { dif: number; hist: number } {
  const n = Math.min(a.length, b.length)
  let soma = 0
  for (let i = 0; i < n; i++) soma += Math.abs(a[i]! - b[i]!)
  const hist = (q: Uint8Array, canal: number): number[] => {
    const h = new Array(16).fill(0) as number[]
    for (let i = canal; i < q.length; i += 3) h[Math.min(15, Math.floor((q[i]! * 16) / 255))]!++ // os bins do np.histogram(16, (0, 255))
    return h
  }
  let dh = 0
  for (let c = 0; c < 3; c++) {
    const ha = hist(a, c)
    const hb = hist(b, c)
    for (let j = 0; j < 16; j++) dh += Math.abs(ha[j]! - hb[j]!)
  }
  return { dif: soma / n, hist: dh / n }
}
