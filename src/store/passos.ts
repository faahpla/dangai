import type { Acabamento } from '@shared/acabamento'
import { cenasNoQuadro, noQuadro } from '@shared/ataque-da-fala'
import { cartaoSchema } from '@shared/cartao'
import {
  AJUSTE_DE_COR_PADRAO,
  ajusteDeCorSchema,
  duracaoDoTrecho,
  SFX_MINIMO_SEC,
  tocaDaSobreposicao,
  tocaMaximaDaSobreposicao,
  type ImageAsset,
  type Scene,
} from '@shared/contract'
import { cortarBlocoEm } from '@shared/cortar-bloco'
import { acimaDaVoz, volumeQueNaoCobreAVoz } from '@shared/encaixar-som'
import { removerCena } from '@shared/indices'
import { instanteDe, palavrasDe, type Onde } from '@shared/onde'
import {
  ajustePedido,
  avisosDaMontagem,
  cartaoPedido,
  conferirPassos,
  corrigirPalavra,
  curvaPedida,
  efeitoPedido,
  faixaLivre,
  faixaPedida,
  faltaEmTexto,
  faltasDeClipe,
  FLASH_DA_ABERTURA,
  lugarDoSom,
  marcacaoDoTrecho,
  metadesTrocadas,
  mudancaDaCena,
  passosAbertos,
  falaComTempos,
  transicaoPedida,
  type CenaMarcada,
  type EmendaDoClipe,
  type FeitoDoPasso,
  type MudancaDaCena,
  type PassoDaEdicao,
  type QualCena,
  type ResultadoDosPassos,
} from '@shared/passos'
import { cutCandidatesFrom, imagemDaMetade } from '@shared/plan'
import { projectFileSchema } from '@shared/project-file'
import { retemporizar } from '@shared/legendas'
import { equilibrioDoVideo } from './medidor'
import { medir } from './medida-do-som'
import { parallaxPronto, situacaoDoParallax } from './parallax'
import { useProject, type ProjectState } from './project'
import { legendasDoPlano, palavrasDasLegendas } from './projeto/apoio'
import { quemAFraseCita, trechoNoInstante } from './projeto/citados'
import { escolhasComATroca } from './projeto/escolha-de-cenas'
import { porNaEmenda, TRANSITION_LABEL } from './transicoes'
import { emUmPassoSo } from './undo'

/**
 * (2.33) OS PASSOS DA EDICAO pedidos numa lista (contrato em shared/passos.ts),
 * pelas acoes do proprio editor: nada reabre, a agulha e a escolha dele ficam onde
 * estavam, tudo cabe num Ctrl+Z, e um passo que falha desfaz o pedido inteiro.
 */

const agora = useProject.getState
const s2 = (v: number): string => `${v.toFixed(2)} s`
const nomeDo = (p: string): string => p.split(/[\\/]/).pop() ?? p
const novoId = (tipo: string): string => `${tipo}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

/**
 * O numero que a cena tinha ANTES do pedido, colado nela: juntar e dividir mudam
 * a conta no meio da lista, e "cena 12" continua sendo a mesma. E um simbolo: as
 * copias do editor (`{ ...cena }`) o levam junto, e o arquivo nao o ve.
 */
const NUMERO = Symbol('numero da cena no pedido')
type ComNumero = Scene & { [NUMERO]?: number }

function numerar(): void {
  const { plan } = agora()
  if (plan) useProject.setState({ plan: { ...plan, scenes: plan.scenes.map((c, i): ComNumero => ({ ...c, [NUMERO]: i + 1 })) } })
}
function semNumeros(): void {
  const { plan } = agora()
  if (!plan) return
  useProject.setState({
    plan: {
      ...plan,
      scenes: plan.scenes.map((c: ComNumero) => {
        const { [NUMERO]: _n, ...resto } = c
        return resto as Scene
      }),
    },
  })
}

const cenas = (): readonly ComNumero[] => agora().plan?.scenes ?? []

function instante(onde: Onde, vez = 1): number {
  const s = agora()
  // "cena:5" segue a mesma numeracao dos passos.
  const porNumero: { start: number; end: number }[] = []
  for (const c of cenas()) if (c[NUMERO] !== undefined && !porNumero[c[NUMERO] - 1]) porNumero[c[NUMERO] - 1] = c
  return instanteDe(onde, { palavras: s.transcript?.words ?? [], cenas: porNumero, duracao: s.audio?.durationSec ?? 0 }, vez)
}

function indiceDa(q: QualCena): number {
  if (q.cena !== undefined) {
    const i = cenas().findIndex((c) => c[NUMERO] === q.cena)
    if (i < 0) throw new Error(`Não existe a cena ${q.cena}${cenas().some((c) => (c[NUMERO] ?? 0) > q.cena!) ? ' (ela já saiu neste pedido)' : ` (o vídeo tem ${cenas().length})`}.`)
    return i
  }
  if (q.em === undefined) throw new Error('Diga a cena pelo número ("cena") ou por um ponto dentro dela ("em").')
  // No quadro, como os cortes: a palavra que ABRE a cena e dela, e nao da anterior.
  const t = noQuadro(instante(q.em, q.vez))
  const i = cenas().findIndex((c, k) => t >= c.start - 1e-3 && (t < c.end - 1e-3 || k === cenas().length - 1))
  if (i < 0) throw new Error(`Não há cena em ${s2(t)}.`)
  return i
}

function podeMexerNasCenas(): void {
  if (agora().cenasTrancadas) throw new Error('A faixa de cenas está trancada (o cadeado da faixa Cenas).')
}

const mudarCena = (i: number, muda: (c: Scene) => Scene): void =>
  useProject.setState((s) => (s.plan ? { plan: { ...s.plan, scenes: s.plan.scenes.map((c, k) => (k === i ? muda(c) : c)) }, planEdited: true } : {}))

/** O clipe trazido, ja no enquadramento pedido (ou no do rosto, se ninguem pediu). */
async function trazer(path: string, foco: { focoX?: number; focoY?: number }, em: number): Promise<ImageAsset> {
  const s = agora()
  const pedido = foco.focoX === undefined && foco.focoY === undefined ? undefined : [{ focusX: foco.focoX ?? 0.5, focusY: foco.focoY ?? 0.5, focusAuto: false }]
  const trecho = trechoNoInstante(s.scriptBlocks, em)
  const r = await window.dangai.importImages([path], pedido, undefined, [trecho < 0 ? [] : quemAFraseCita(s)(trecho)])
  if (!r.ok) throw new Error(r.error)
  if (!r.value[0]) throw new Error(`Não deu para abrir "${nomeDo(path)}".`)
  return r.value[0]
}

async function trocarClipe(i: number, metade: 'cima' | 'baixo', path: string, foco: { focoX?: number; focoY?: number }): Promise<void> {
  const cena = cenas()[i]!
  if (metade === 'baixo' && cena.imageIndexB === null) throw new Error('A tela não está dividida nesta cena: "clipeB" não vale.')
  const nova = await trazer(path, foco, (cena.start + cena.end) / 2)
  useProject.setState((s) => {
    const alvo = imagemDaMetade(s.plan, i, metade)
    if (alvo === null) return {}
    return {
      images: s.images.map((img, k) => (k === alvo ? nova : img)),
      blockClips: escolhasComATroca(s, cena.start, s.images[alvo]!.path, path),
      projectDirty: true,
    }
  })
}

async function enquadrar(i: number, metade: 'cima' | 'baixo', foco: { x: number; y: number }): Promise<void> {
  const alvo = imagemDaMetade(agora().plan, i, metade)
  const img = alvo === null ? undefined : agora().images[alvo]
  if (!img || (img.focusX === foco.x && img.focusY === foco.y)) return
  agora().setImageFocus(img.id, foco.x, foco.y)
  await agora().commitImageFocus(img.id)
}

/** As mudancas de uma cena (o passo `cena`, e o que veio junto no `marcar`). */
async function mexerNaCena(i: number, m: MudancaDaCena): Promise<string[]> {
  const s = agora()
  const cena = cenas()[i]!
  const r = mudancaDaCena(m, cena, s.images[cena.imageIndex], cena.imageIndexB === null ? undefined : s.images[cena.imageIndexB], s.formato, instante)
  if (Object.keys(r.cena).length > 0) mudarCena(i, (c) => ({ ...c, ...r.cena }))
  if (r.foco) await enquadrar(i, 'cima', r.foco)
  if (r.focoB) await enquadrar(i, 'baixo', r.focoB)
  return r.dito
}

// ------------------------------------------------------------- as faixas

const daTrilha = (t: ProjectState['trilhas'][number]): { faixa: number; at: number; fim: number } => ({ faixa: t.faixa, at: t.at, fim: t.at + duracaoDoTrecho(t) })
const doClipe = (o: ProjectState['sobreposicoes'][number]): { faixa: number; at: number; fim: number } => ({ faixa: o.faixa, at: o.at, fim: o.at + tocaDaSobreposicao(o) })

function escolherFaixa(tipo: 'video' | 'audio', pedida: number | string | undefined, de: number, ate: number, menos: string | undefined, atual?: number): number {
  const s = agora()
  const todos = tipo === 'audio' ? s.trilhas.filter((t) => t.id !== menos).map(daTrilha) : s.sobreposicoes.filter((o) => o.id !== menos).map(doClipe)
  const letra = tipo === 'audio' ? 'A' : 'V'
  const trancadas = s.faixasTrancadas[tipo]
  const quer = pedida === undefined ? atual : faixaPedida(pedida)
  const livre = (f: number): boolean => faixaLivre(todos, de, ate, f, trancadas) === f
  if (quer !== undefined) {
    if (livre(quer)) return quer
    if (trancadas.includes(quer)) throw new Error(`A faixa ${letra}${quer + 1} está trancada.`)
    const quem = tipo === 'audio' ? s.trilhas.find((t) => t.id !== menos && t.faixa === quer && de < daTrilha(t).fim && ate > t.at) : s.sobreposicoes.find((o) => o.id !== menos && o.faixa === quer && de < doClipe(o).fim && ate > o.at)
    throw new Error(`A faixa ${letra}${quer + 1} já tem "${quem?.fileName ?? 'um clipe'}" ali (de ${s2(quem?.at ?? de)}). Diga outra faixa, ou nenhuma: eu acho uma livre.`)
  }
  // Imagem nova entra por cima do que ja cruza ali; som, na primeira faixa livre que toca.
  const cruzam = tipo === 'video' ? todos.filter((o) => de < o.fim - 1e-3 && ate > o.at + 1e-3).map((o) => o.faixa + 1) : []
  return faixaLivre(todos, de, ate, Math.max(0, ...cruzam), [...trancadas, ...s.faixasMudas[tipo]])
}

/** De quando a quando: "em" com "ate" ou "duracao"; so "ate" com "duracao" conta para tras. */
function noTempo(p: { em?: Onde; vez?: number; ate?: Onde; duracao?: number }, antes: { at: number; toca: number } | null, padrao: number): { at: number; toca: number } {
  const fimDoVideo = agora().audio?.durationSec ?? 0
  const ate = p.ate === undefined ? undefined : instante(p.ate)
  if (p.duracao !== undefined && !(p.duracao > 0)) throw new Error('"duracao" tem de ser maior que zero.')
  let at = p.em !== undefined ? instante(p.em, p.vez) : ate !== undefined && p.duracao !== undefined ? Math.max(0, ate - p.duracao) : antes?.at
  if (at === undefined) throw new Error('Diga onde entra: "em".')
  at = noQuadro(at)
  const toca = ate !== undefined ? ate - at : (p.duracao ?? antes?.toca ?? padrao)
  if (toca < 1 / 24) throw new Error('O fim vem antes do começo.')
  return { at, toca: Math.min(toca, Math.max(fimDoVideo - at, 1 / 24)) }
}

const pontaDoClipe = (e: EmendaDoClipe): { tipo: ReturnType<typeof transicaoPedida>; ajuste?: NonNullable<ReturnType<typeof ajustePedido>> } | undefined => {
  const p = typeof e === 'string' ? { transicao: e } : e
  const tipo = transicaoPedida(p.transicao)
  if (tipo === 'cut') return undefined
  const ajuste = ajustePedido(p)
  return { tipo, ...(ajuste ? { ajuste } : {}) }
}

const porId = (id: string): ProjectState['sobreposicoes'][number] => {
  const o = agora().sobreposicoes.find((x) => x.id === id)
  if (!o) throw new Error(`Não achei o clipe "${id}" (veja o listar_faixas).`)
  return o
}

async function imagem(p: Extract<PassoDaEdicao, { tipo: 'imagem' }>): Promise<string> {
  let base = p.id === undefined ? null : porId(p.id)
  if (base && base.tipo !== 'image' && base.tipo !== 'video') throw new Error(`"${base.fileName}" não é imagem nem vídeo${base.tipo === 'ajuste' ? ' (use o passo "ajuste")' : ''}.`)
  let recado = ''
  let doArquivo: { path: string; fileName: string; tipo: 'image' | 'video'; durationSec: number; aspecto: number; url: string } | null = null
  if (p.arquivo !== undefined) {
    const r = await window.dangai.prepararSobreposicao(p.arquivo)
    if (!r.ok) throw new Error(r.error)
    if (r.value.tipo === 'som') throw new Error(`"${nomeDo(p.arquivo)}" só tem som: use o passo "som".`)
    doArquivo = { path: p.arquivo, fileName: nomeDo(p.arquivo), tipo: r.value.tipo, durationSec: r.value.durationSec, aspecto: r.value.aspecto, url: r.value.url }
  } else if (!base) throw new Error('Diga o "arquivo" (imagem nova) ou o "id" (uma que já está no vídeo).')
  const video = (doArquivo ?? base)!.tipo === 'video'
  if (!video && (p.inicio !== undefined || p.velocidade !== undefined)) throw new Error('"inicio" e "velocidade" são só de vídeo.')
  const cheio = doArquivo?.durationSec ?? base!.durationSec
  const velocidade = p.velocidade ?? base?.velocidade ?? 1
  const inicioSec = p.inicio ?? (doArquivo ? 0 : base!.inicioSec)
  const t = noTempo(p, base ? { at: base.at, toca: tocaDaSobreposicao(base) } : null, video ? Math.max((cheio - inicioSec) / velocidade, 0.05) : 3)
  if (video) {
    const cabe = tocaMaximaDaSobreposicao({ durationSec: cheio, inicioSec, velocidade })
    if (cabe <= 0.03) throw new Error(`"${(doArquivo ?? base)!.fileName}" tem ${s2(cheio)}: não sobra vídeo a partir de ${s2(inicioSec)}.`)
    if (t.toca > cabe + 1 / 24) recado = `, só ${s2(cabe)} de vídeo (pediu ${s2(t.toca)})`
    t.toca = Math.min(t.toca, cabe)
  }
  const faixa = escolherFaixa('video', p.faixa, t.at, t.at + t.toca, base?.id, base?.faixa)
  const curva = p.curva === undefined ? null : curvaPedida(p.curva)
  const cartao = p.cartao === undefined ? undefined : p.cartao === false ? null : cartaoSchema.parse({ ...(base?.cartao ?? {}), ...cartaoPedido(p.cartao) })
  const muda = {
    ...(doArquivo ?? {}),
    faixa,
    at: t.at,
    usarSec: t.toca,
    ...(video ? { inicioSec, velocidade: velocidade === 1 ? undefined : velocidade } : { inicioSec: 0 }),
    ...(p.x !== undefined ? { x: p.x } : {}),
    ...(p.y !== undefined ? { y: p.y } : {}),
    ...(p.escala !== undefined ? { escala: p.escala } : {}),
    ...(p.rotacao !== undefined ? { rotacao: p.rotacao } : {}),
    ...(p.opacidade !== undefined ? { opacidade: p.opacidade } : {}),
    ...(p.fadeEntrada !== undefined ? { fadeInSec: p.fadeEntrada } : {}),
    ...(p.fadeSaida !== undefined ? { fadeOutSec: p.fadeSaida } : {}),
    ...(p.efeito !== undefined ? { efeito: efeitoPedido(p.efeito) } : {}),
    ...(p.intensidade !== undefined ? { intensidade: p.intensidade } : {}),
    ...(curva ? { curva: curva.curve, pontosDaCurva: curva.pontos } : {}),
    ...(p.preencher !== undefined ? { preencher: p.preencher } : {}),
    ...(p.espelhar !== undefined ? { espelhar: p.espelhar } : {}),
    ...(p.semLegenda !== undefined ? { semLegenda: p.semLegenda } : {}),
    ...(cartao === undefined ? {} : { cartao: cartao ?? undefined }),
    ...(p.entra !== undefined ? { transicaoEntrada: pontaDoClipe(p.entra) } : {}),
    ...(p.sai !== undefined ? { transicaoSaida: pontaDoClipe(p.sai) } : {}),
  }
  if (!base) {
    // Nasce pela acao do editor (com tudo o que ela preenche) e leva o pedido por cima.
    const antes = new Set(agora().sobreposicoes.map((o) => o.id))
    await agora().addSobreposicoesAt([p.arquivo!], t.at, faixa)
    base = agora().sobreposicoes.find((o) => !antes.has(o.id)) ?? null
    if (!base) throw new Error(agora().error ?? `Não deu para pôr "${nomeDo(p.arquivo!)}".`)
  }
  agora().ajustarSobreposicao(base.id, muda)
  return `"${(doArquivo ?? base).fileName}" de ${s2(t.at)} a ${s2(t.at + t.toca)} na V${faixa + 1}${recado} (id ${base.id})`
}

function ajuste(p: Extract<PassoDaEdicao, { tipo: 'ajuste' }>): string {
  let base = p.id === undefined ? null : porId(p.id)
  if (base && base.tipo !== 'ajuste') throw new Error(`"${base.fileName}" não é uma camada de ajuste.`)
  const flash = p.flash === true ? FLASH_DA_ABERTURA : null
  const t = noTempo({ ...p, ...(p.em === undefined && !base && flash ? { em: 0 } : {}) }, base ? { at: base.at, toca: tocaDaSobreposicao(base) } : null, flash?.duracao ?? 1)
  const faixa = escolherFaixa('video', p.faixa, t.at, t.at + t.toca, base?.id, base?.faixa)
  const corAntes = base?.cor ?? AJUSTE_DE_COR_PADRAO
  const cor = ajusteDeCorSchema.safeParse({
    ...corAntes,
    ...(flash ? { exposicao: flash.cor.exposicao, intensidade: flash.forca, curvas: { ...corAntes.curvas, mestre: flash.cor.mestre.map((q) => ({ ...q })) } } : {}),
    ...(p.cor ?? {}),
    ...(p.forca !== undefined ? { intensidade: p.forca } : {}),
  })
  if (!cor.success) throw new Error(`Cor inválida: ${cor.error.issues.map((i) => `${i.path.join('.')} ${i.message}`).join('; ')}`)
  if (!base) {
    const antes = new Set(agora().sobreposicoes.map((o) => o.id))
    agora().addCamadaDeAjuste(faixa)
    base = agora().sobreposicoes.find((o) => !antes.has(o.id))!
  }
  agora().ajustarSobreposicao(base.id, {
    faixa,
    at: t.at,
    usarSec: t.toca,
    cor: cor.data,
    ...(p.acabamento ? { acabamento: { vinheta: 0, brilho: 0, aberracao: 0, tremor: 0, luz: 0, barras: 0, ...(base.acabamento ?? {}), ...p.acabamento } as Acabamento } : {}),
    ...(p.fadeEntrada !== undefined ? { fadeInSec: p.fadeEntrada } : {}),
    ...(p.fadeSaida !== undefined || flash ? { fadeOutSec: p.fadeSaida ?? t.toca } : {}),
  })
  return `camada de ajuste de ${s2(t.at)} a ${s2(t.at + t.toca)} na V${faixa + 1} (id ${base.id})`
}

async function som(p: Extract<PassoDaEdicao, { tipo: 'som' }>, avisos: string[]): Promise<string> {
  const base = p.id === undefined ? null : agora().trilhas.find((t) => t.id === p.id)
  if (p.id !== undefined && !base) throw new Error(`Não achei o som "${p.id}" (veja o listar_faixas).`)
  const path = p.arquivo ?? base?.path
  if (path === undefined) throw new Error('Diga o "arquivo" (som novo) ou o "id" (um que já está no vídeo).')
  const m = await medir(path)
  const dura = p.arquivo === undefined && base ? base.durationSec : m?.durationSec
  if (dura === undefined || !m) throw new Error(`Não deu para abrir o som "${nomeDo(path)}".`)
  const muda = p.em !== undefined || p.bate !== undefined || p.ate !== undefined || p.duracao !== undefined || p.inicio !== undefined
  const de = (o: Onde | undefined, vez?: number): number | undefined => (o === undefined ? undefined : instante(o, vez))
  const bate = de(p.bate, p.vez)
  const em = de(p.em, p.vez) ?? (bate === undefined && base ? base.at : undefined)
  const ate = de(p.ate)
  const inicio = p.inicio ?? (base && p.arquivo === undefined && bate === undefined ? base.inicioSec : undefined)
  const duracao = p.duracao ?? (ate === undefined && base && base.usarSec !== null && p.arquivo === undefined ? base.usarSec : undefined)
  const l =
    base && !muda && p.arquivo === undefined
      ? { at: base.at, inicioSec: base.inicioSec, usarSec: base.usarSec, pulou: 0, bateEm: null }
      : lugarDoSom(
          { ...(em !== undefined ? { em } : {}), ...(bate !== undefined ? { bate } : {}), ...(ate !== undefined ? { ate } : {}), ...(duracao !== undefined ? { duracao } : {}), ...(inicio !== undefined ? { inicio } : {}) },
          { durationSec: dura, ...(m.ataqueSec !== undefined ? { ataqueSec: m.ataqueSec } : {}), inicioSomSec: m.inicioSomSec },
        )
  // Som que passa do fim do video: acaba com ele.
  const fimDoVideo = agora().audio?.durationSec ?? Infinity
  let toca = l.usarSec ?? dura - l.inicioSec
  if (l.at + toca > fimDoVideo) toca = l.usarSec = Math.max(fimDoVideo - l.at, SFX_MINIMO_SEC)
  const faixa = escolherFaixa('audio', p.faixa, l.at, l.at + toca, base?.id, base?.faixa)
  const pedido = p.volume ?? base?.gainDb
  const gainDb = pedido ?? volumeQueNaoCobreAVoz(m.lufsMomentaneoMax, 0) ?? 0
  const patch = {
    gainDb,
    ...(p.fadeEntrada !== undefined ? { fadeInSec: p.fadeEntrada } : {}),
    ...(p.fadeSaida !== undefined ? { fadeOutSec: p.fadeSaida } : {}),
  }
  let id = base?.id
  if (!base || p.arquivo !== undefined) {
    const antes = new Set(agora().trilhas.map((t) => t.id))
    await agora().levarSomParaAudio(path, l.at, { inicioSec: l.inicioSec, usarSec: l.usarSec })
    const nova = agora().trilhas.find((t) => !antes.has(t.id))
    if (!nova) throw new Error(agora().error ?? `Não deu para pôr "${nomeDo(path)}".`)
    if (base) {
      // O arquivo troca, e o som continua sendo o mesmo: id, fades e o que mais ele tinha.
      const { path: arq, fileName, durationSec, peaks, rms, url } = nova
      useProject.setState((s) => ({ trilhas: s.trilhas.filter((t) => t.id !== nova.id).map((t) => (t.id === base.id ? { ...t, path: arq, fileName, durationSec, peaks, rms, url } : t)) }))
    } else id = nova.id
  }
  useProject.setState((s) => ({
    trilhas: s.trilhas.map((t) => (t.id === id ? { ...t, at: l.at, inicioSec: l.inicioSec, usarSec: l.usarSec, faixa, ...patch } : t)),
    projectDirty: true,
    // O recado do levarSomParaAudio ("so tem som, foi para a faixa...") nao e erro.
    error: s.error?.includes('só tem som') ? null : s.error,
  }))
  const sobra = acimaDaVoz(m.lufsMomentaneoMax, gainDb)
  const voz = sobra === null ? '' : sobra > 0.5 ? `, COBRE A VOZ (${sobra.toFixed(0)} dB acima)` : `, ${Math.abs(sobra).toFixed(0)} dB abaixo da voz`
  if (sobra !== null && sobra > 0.5) avisos.push(`"${nomeDo(path)}" em ${s2(l.at)} cobre a voz: ${sobra.toFixed(0)} dB acima dela.`)
  return `"${nomeDo(path)}" ${l.bateEm !== null && p.bate !== undefined ? `bate em ${s2(l.bateEm)}: ` : ''}de ${s2(l.at)} a ${s2(l.at + toca)} na A${faixa + 1}, ${gainDb} dB${voz}${l.pulou > 0 ? `, pulou ${s2(l.pulou)} de silêncio do arquivo` : ''} (id ${id})`
}

// ------------------------------------------------------------- a palavra

function palavra(p: Extract<PassoDaEdicao, { tipo: 'palavra' }>): string {
  const s = agora()
  const t = s.transcript
  if (!t || t.words.length === 0) throw new Error('A narração ainda não tem as palavras com os tempos.')
  const { de, ate } = palavrasDe(p.palavra, { palavras: t.words }, p.vez)
  const words = corrigirPalavra(t.words, de, ate, p)
  const velho = t.words[de]!.start
  const novo = words[de]!.start
  const transcript = { ...t, words, cutCandidates: cutCandidatesFrom(words, t.segments) }
  // O corte e o trecho que comecavam nesta palavra continuam comecando nela.
  const perto = (x: number): boolean => Math.abs(x - velho) < 0.045
  let andou = 0
  const scenes = (s.plan?.scenes ?? []).map((c, i, todas) => {
    const start = i > 0 && perto(c.start) ? noQuadro(novo) : c.start
    const prox = todas[i + 1]
    if (start !== c.start) andou++
    return { ...c, start, end: prox && perto(prox.start) ? noQuadro(novo) : c.end }
  })
  if (scenes.some((c) => c.end - c.start < 1 / 24)) throw new Error('Um bloco ficaria sem tempo nenhum: mova o corte antes.')
  const plan = s.plan && { ...s.plan, scenes }
  useProject.setState({
    transcript,
    ...(plan ? { plan } : {}),
    scriptBlocks: s.scriptBlocks?.map((b) => ({ ...b, start: perto(b.start) ? novo : b.start, end: perto(b.end) || Math.abs(b.end - t.words[ate]!.end) < 0.045 ? (perto(b.end) ? novo : words[ate]!.end) : b.end })) ?? s.scriptBlocks,
    captions: s.captionsEdited ? retemporizar(s.captions, palavrasDasLegendas(s.captions, transcript), s.captionRules) : legendasDoPlano(transcript, s.captionRules, plan),
    projectDirty: true,
  })
  const dita = words.slice(de, ate + 1).map((w) => w.text).join(' ')
  return `"${dita}" de ${s2(velho)}-${s2(t.words[ate]!.end)} para ${s2(novo)}-${s2(words[ate]!.end)}${andou > 0 ? ', com o corte junto' : ''}`
}

// ------------------------------------------------------------- marcar e montar

/** O que veio junto com cada cena marcada, para pôr depois de montar. */
type Guardadas = Map<number, readonly CenaMarcada[]>

function marcar(p: Extract<PassoDaEdicao, { tipo: 'marcar' }>, guardadas: Guardadas): string {
  const s = agora()
  const i = p.trecho - 1
  const trecho = s.scriptBlocks?.[i]
  if (!trecho) throw new Error(`Não existe o trecho ${p.trecho} (o roteiro tem ${s.scriptBlocks?.length ?? 0}; veja a ferramenta "palavras").`)
  const lista = p.cenas ?? []
  const m = marcacaoDoTrecho(trecho, s.transcript?.words ?? [], lista.map((c) => (typeof c.palavra === 'string' && /^(cena|video)\s*:/.test(c.palavra) ? { ...c, palavra: instante(c.palavra) } : c)), s.audio?.durationSec ?? 0)
  const sem = <T,>(r: Record<number, T>): Record<number, T> => {
    const { [i]: _fora, ...resto } = r
    return resto
  }
  useProject.setState({
    blockClips: { ...s.blockClips, [i]: m.caminhos },
    blockWeights: sem(s.blockWeights),
    blockSplits: m.unioes.length > 0 ? { ...sem(s.blockSplits), [i]: m.unioes } : sem(s.blockSplits),
    blockCuts: m.cortes ? { ...sem(s.blockCuts), [i]: m.cortes } : sem(s.blockCuts),
    projectDirty: true,
  })
  guardadas.set(i, lista)
  return `trecho ${p.trecho} com ${m.blocos.length} ${m.blocos.length === 1 ? 'cena' : 'cenas'}`
}

async function montar(guardadas: Guardadas, avisos: string[]): Promise<string> {
  const antes = agora().plan
  await agora().applyBlockClips()
  const s = agora()
  if (s.plan === antes || !s.plan) throw new Error(s.libraryError ?? s.error ?? 'Não deu para montar.')
  numerar()
  // Os blocos nascem na ordem dos trechos, e dentro deles na ordem das marcas.
  let k = 0
  for (const i of (s.scriptBlocks ?? []).keys()) {
    const fita = s.blockClips[i] ?? []
    const unioes = new Set(s.blockSplits[i] ?? [])
    if (fita.length === 0) {
      if (s.rosto) k++
      continue
    }
    const lista = guardadas.get(i)
    for (let j = 0; j < fita.length; j++, k++) {
      const c = lista?.[j]
      const parceira = unioes.has(j) ? lista?.[j + 1] : undefined
      if (unioes.has(j)) j++
      if (!c) continue
      const { arquivo: _a, palavra: _p, junto: _j, ...dela } = c
      const debaixo = parceira
        ? { entradaB: parceira.entrada, focoXB: parceira.focoX, focoYB: parceira.focoY, efeitoB: parceira.efeito, intensidadeB: parceira.intensidade, zoomB: parceira.zoom, zoomEmB: parceira.zoomEm, cameraB: parceira.camera, espelharB: parceira.espelhar }
        : {}
      const m = { ...dela, ...Object.fromEntries(Object.entries(debaixo).filter(([, v]) => v !== undefined)) } as MudancaDaCena
      if (Object.keys(m).length > 0) await mexerNaCena(k, m)
    }
  }
  guardadas.clear()
  const f = agora()
  avisos.push(...avisosDaMontagem(f.plan!, f.images, f.formato))
  return `${f.plan!.scenes.length} cenas montadas (média ${((f.audio?.durationSec ?? 0) / f.plan!.scenes.length).toFixed(2)} s). Daqui em diante "cena" conta as cenas novas`
}

// ------------------------------------------------------------- um passo

async function fazer(p: PassoDaEdicao, guardadas: Guardadas, avisos: string[]): Promise<string> {
  switch (p.tipo) {
    case 'cena': {
      podeMexerNasCenas()
      const i = indiceDa(p)
      const { tipo: _t, cena: _c, em: _e, vez: _v, clipe, clipeB, trocarMetades, ...m } = p
      const dito: string[] = []
      if (trocarMetades) {
        mudarCena(i, metadesTrocadas)
        dito.push('cima e baixo trocados')
      }
      if (clipe !== undefined) {
        await trocarClipe(i, 'cima', clipe, m)
        // O zoom, a camera e a entrada eram do clipe que saiu.
        mudarCena(i, (c) => ({ ...c, sourceStart: 0, camera: null, escala: undefined, escalaOrigem: undefined, velocidade: c.imageIndexB === null ? undefined : c.velocidade }))
        dito.push(`clipe ${nomeDo(clipe)}`)
      }
      if (clipeB !== undefined) {
        await trocarClipe(i, 'baixo', clipeB, { ...(m.focoXB !== undefined ? { focoX: m.focoXB } : {}), ...(m.focoYB !== undefined ? { focoY: m.focoYB } : {}) })
        mudarCena(i, (c) => ({ ...c, sourceStartB: 0, cameraB: null, escalaB: undefined, escalaOrigemB: undefined }))
        dito.push(`embaixo ${nomeDo(clipeB)}`)
      }
      dito.push(...(await mexerNaCena(i, m)))
      return `cena ${i + 1}: ${dito.join(', ') || 'nada mudou'}`
    }
    case 'transicao': {
      podeMexerNasCenas()
      const tipo = transicaoPedida(p.transicao)
      const aj = ajustePedido(p)
      const quais = p.cena === 'todas' ? cenas().map((_, i) => i).slice(1) : p.cena === 'fim' ? [cenas().length] : [indiceDa(p as QualCena)]
      let sons = 0
      for (const e of quais) {
        // Trocar o tipo sem dizer o ajuste volta ao padrao do tipo novo: pedido por escrito nao herda o que nao ve.
        const c = cenas()[e]
        if (c && !aj) mudarCena(e, ({ transicao: _t, ...resto }) => resto as Scene)
        if (await porNaEmenda(e, tipo, aj, p.som !== false)) sons++
      }
      const onde = p.cena === 'todas' ? 'todas as emendas' : p.cena === 'fim' ? 'saída do vídeo' : `entrada da cena ${quais[0]! + 1}`
      return `${onde}: ${TRANSITION_LABEL[tipo]}${aj?.frames ? ` de ${aj.frames} quadros` : ''}${sons > 0 ? ', com o som do Pan' : ''}`
    }
    case 'juntar': {
      podeMexerNasCenas()
      const i = indiceDa(p)
      const s = agora()
      const { plan, images } = s
      const para = p.com === 'proxima' ? i + 1 : i - 1
      const outra = plan?.scenes[para]
      const some = plan?.scenes[i]
      if (!plan || !outra || !some) throw new Error(`A cena ${i + 1} não tem ${p.com === 'proxima' ? 'próxima' : 'anterior'} para juntar.`)
      // removerCena da o tempo para a anterior: indo para a proxima, o corte entre elas anda antes.
      const base = p.com === 'proxima' ? { ...plan, scenes: plan.scenes.map((c, k) => (k === para ? { ...c, start: some.start, transitionIn: some.transitionIn, transicao: some.transicao } : k === i ? { ...c, end: some.start } : c)) } : plan
      const r = removerCena(base, images, i)!
      useProject.setState({ plan: r.plan, images: r.images, planEdited: true, projectDirty: true })
      const n = cenas()[p.com === 'proxima' ? i : i - 1]!
      return `a cena de ${s2(some.start)} saiu, e a ${p.com === 'proxima' ? 'seguinte' : 'anterior'} fica de ${s2(n.start)} a ${s2(n.end)}`
    }
    case 'mover-corte': {
      podeMexerNasCenas()
      const i = indiceDa(p)
      if (i === 0) throw new Error('A primeira cena começa com o vídeo: diga a cena que começa no corte.')
      const t = noQuadro(instante(p.para))
      agora().moveBoundary(i, t)
      const ficou = cenas()[i]!.start
      if (Math.abs(ficou - t) > 0.5 / 24) throw new Error(`O corte da cena ${i + 1} não chega em ${s2(t)}: passaria por cima da cena vizinha.`)
      return `a cena ${i + 1} agora começa em ${s2(ficou)}`
    }
    case 'dividir': {
      podeMexerNasCenas()
      const t = noQuadro(instante(p.em, p.vez))
      const { plan, images } = agora()
      const r = plan && cortarBlocoEm(plan, images, t)
      if (!r) throw new Error(`Não dá para cortar em ${s2(t)}: já há um corte ali.`)
      useProject.setState({ plan: r.plan, images: r.images, planEdited: true, projectDirty: true })
      return `corte em ${s2(t)} (a segunda parte se aponta por "em": ${t.toFixed(2)})`
    }
    case 'imagem':
      return imagem(p)
    case 'ajuste':
      return ajuste(p)
    case 'som':
      return som(p, avisos)
    case 'tirar': {
      const ids = new Set(p.ids)
      const s = agora()
      const existem = [...s.trilhas, ...s.sobreposicoes].filter((x) => ids.has(x.id))
      const faltam = [...ids].filter((id) => !existem.some((x) => x.id === id))
      if (faltam.length > 0) throw new Error(`Não achei: ${faltam.join(', ')}.`)
      for (const x of existem) {
        if (s.trilhas.some((t) => t.id === x.id)) s.removeTrilha(x.id)
        else s.removeSobreposicao(x.id)
      }
      return `saíram ${existem.map((x) => `"${x.fileName}"`).join(', ')}`
    }
    case 'palavra':
      return palavra(p)
    case 'marcar':
      return marcar(p, guardadas)
    case 'montar':
      podeMexerNasCenas()
      return montar(guardadas, avisos)
    case 'tela': {
      podeMexerNasCenas()
      if (!agora().rosto) throw new Error('Este vídeo não tem a gravação do rosto.')
      const de = instante(p.em)
      const ate = instante(p.ate)
      if (ate <= de) throw new Error('O fim vem antes do começo.')
      agora().pintarTela(noQuadro(de), noQuadro(ate), p.lugar)
      return `de ${s2(de)} a ${s2(ate)}: ${p.lugar}`
    }
    case 'video': {
      const s = agora()
      const texto = p.titulos !== undefined || p.descricao !== undefined || p.hashtags !== undefined
      useProject.setState({
        ...(p.legendas !== undefined ? { captionsEnabled: p.legendas } : {}),
        ...(p.grao === false ? { grao: null } : {}),
        ...(p.marca === false ? { marcaDagua: '' } : {}),
        ...(texto ? { metadata: { titles: p.titulos ?? s.metadata?.titles ?? [], description: p.descricao ?? s.metadata?.description ?? '', hashtags: p.hashtags ?? s.metadata?.hashtags ?? [] } } : {}),
        projectDirty: true,
      })
      return Object.keys(p).filter((k) => k !== 'tipo').join(', ')
    }
  }
}

/** Os clipes novos do pedido, de uma vez: trazer um por um gastava o tempo de cada um. */
async function adiantarClipes(passos: readonly PassoDaEdicao[]): Promise<void> {
  const pedidos = passos.flatMap((p) => (p.tipo === 'cena' ? [{ path: p.clipe, x: p.focoX, y: p.focoY }, { path: p.clipeB, x: p.focoXB, y: p.focoYB }] : [])).filter((p): p is { path: string; x: number | undefined; y: number | undefined } => p.path !== undefined && p.x !== undefined)
  if (pedidos.length < 2) return
  // So adianta: o que falhar aqui e dito no passo dele.
  await window.dangai.importImages(pedidos.map((p) => p.path), pedidos.map((p) => ({ focusX: p.x!, focusY: p.y ?? 0.5, focusAuto: false }))).catch(() => null)
}

/** O projeto que ficou e um projeto que o Dangai sabe abrir? */
function conferirArquivo(): void {
  const arquivo = agora().toProjectFile()
  if (!arquivo) return
  const v = projectFileSchema.safeParse(JSON.parse(JSON.stringify(arquivo)))
  if (!v.success) throw new Error(`o projeto ficaria inválido (${v.error.issues.slice(0, 4).map((i) => `${i.path.join('.')}: ${i.message}`).join('; ')}).`)
}

/** Os trechos do roteiro: um projeto que nunca abriu a Biblioteca ainda nao os tem. */
async function lerTrechos(): Promise<void> {
  if (agora().scriptBlocks) return
  await agora().loadScriptBlocks()
  if (!agora().scriptBlocks) throw new Error(agora().libraryError ?? 'Não consegui ler os trechos do roteiro.')
}

/** A fala com os tempos (a ferramenta `palavras` do MCP). */
export async function falaDoProjeto(p: { de?: Onde; ate?: Onde; fins?: boolean } = {}): Promise<string> {
  if (!agora().audio) throw new Error('Nenhum vídeo aberto no Dangai.')
  if ((agora().transcript?.words.length ?? 0) === 0 || agora().script) await lerTrechos().catch(() => undefined)
  const s = agora()
  if (!s.transcript || s.transcript.words.length === 0) throw new Error('A narração ainda não tem as palavras com os tempos.')
  const ponto = (o: Onde | undefined): number | undefined => (o === undefined ? undefined : instanteDe(o, { palavras: s.transcript!.words, cenas: s.plan?.scenes ?? [], duracao: s.audio!.durationSec }))
  const de = ponto(p.de)
  const ate = ponto(p.ate)
  return falaComTempos({ palavras: s.transcript.words, trechos: s.scriptBlocks, cenas: s.plan?.scenes ?? [] }, { ...(de !== undefined ? { de } : {}), ...(ate !== undefined ? { ate } : {}), fins: p.fins === true })
}

/** (2.33) Um clipe de desenho que foi gravado de novo, e onde ele estava. */
export interface Regravado {
  lugar: { cena: number; metade: 'cima' | 'baixo' } | { clipe: string }
  arquivo: string
  entrada: number
  /** O trecho que ele tinha: se mudou enquanto gravava, nao troca. */
  de?: number
  ate?: number
}

/** Troca so o arquivo e a entrada: o zoom, a camera e o resto que ele ajustou ficam. */
async function trocarRegravado(r: Regravado): Promise<void> {
  const l = r.lugar
  const mudou = (de: number, ate: number): boolean => r.de !== undefined && r.ate !== undefined && (Math.abs(de - r.de) > 0.02 || Math.abs(ate - r.ate) > 0.02)
  if ('clipe' in l) {
    const o = porId(l.clipe)
    const toca = tocaDaSobreposicao(o)
    if (mudou(o.at, o.at + toca)) throw new Error('O clipe mudou de lugar enquanto o desenho gravava: regrave de novo.')
    await imagem({ tipo: 'imagem', id: o.id, arquivo: r.arquivo, em: o.at, duracao: toca, inicio: r.entrada, velocidade: 1 })
    return
  }
  const c = cenas()[l.cena]
  const alvo = imagemDaMetade(agora().plan, l.cena, l.metade)
  const img = alvo === null ? undefined : agora().images[alvo]
  if (!c || !img || mudou(c.start, c.end)) throw new Error('O bloco mudou enquanto o desenho gravava: regrave de novo.')
  await trocarClipe(l.cena, l.metade, r.arquivo, { focoX: img.focusX, focoY: img.focusY })
  mudarCena(l.cena, (x) => (l.metade === 'cima' ? { ...x, sourceStart: r.entrada, velocidade: x.imageIndexB === null ? undefined : x.velocidade } : { ...x, sourceStartB: r.entrada }))
}

/** O Regravar inteiro num Ctrl+Z. */
export async function porOsRegravados(trocas: readonly Regravado[]): Promise<void> {
  if (trocas.some((t) => 'cena' in t.lugar)) podeMexerNasCenas()
  await emUmPassoSo(async () => {
    for (const t of trocas) await trocarRegravado(t)
    conferirArquivo()
  })
}

export async function fazerPassos(pedido: readonly PassoDaEdicao[], o: { encaixar?: boolean } = {}, regravados: readonly Regravado[] = []): Promise<ResultadoDosPassos> {
  const s0 = agora()
  if (!s0.audio) throw new Error('Nenhum vídeo aberto no Dangai.')
  if (s0.busy) throw new Error(`O Dangai está ocupado: ${s0.busy}`)
  const passos = Array.isArray(pedido) ? passosAbertos(pedido) : []
  if (passos.length === 0) throw new Error('Mande "passos": uma lista, cada um com "tipo".')
  const erros = conferirPassos(passos)
  if (erros.length > 0) throw new Error(`${erros.join('\n')}\nNada foi mudado.`)
  if (passos.some((p) => p.tipo === 'marcar' || p.tipo === 'montar')) await lerTrechos()
  const faltavam = new Set(s0.plan ? faltasDeClipe(s0.plan, s0.images, s0.rosto, s0.audio.durationSec).map((f) => `${s0.plan!.scenes[f.cena]!.start.toFixed(2)}${f.metade}`) : [])
  const tela = { playhead: s0.playhead, selectedScene: s0.selectedScene, selecionados: s0.selecionados, clipeSelecionado: s0.clipeSelecionado, outrosClipes: s0.outrosClipes, libraryOpen: s0.libraryOpen, legendaEscolhida: s0.legendaEscolhida, captionsOpen: s0.captionsOpen, binsOpen: s0.binsOpen }
  const avisos: string[] = []
  const feitos: FeitoDoPasso[] = []
  try {
    await emUmPassoSo(async () => {
      numerar()
      await adiantarClipes(passos)
      const guardadas: Guardadas = new Map()
      for (const [n, p] of passos.entries()) {
        if (agora().audio?.path !== s0.audio!.path || agora().projectPath !== s0.projectPath) throw new Error('Outro projeto foi aberto no meio do pedido.')
        try {
          feitos.push({ tipo: p.tipo, detalhe: await fazer(p, guardadas, avisos) })
        } catch (e) {
          throw new Error(`Passo ${n + 1} (${p.tipo}): ${e instanceof Error ? e.message : String(e)} Nada foi mudado.`)
        }
      }
      for (const t of regravados) await trocarRegravado(t)
      if (guardadas.size > 0 && passos.some((p) => p.tipo === 'marcar')) avisos.push('As cenas foram marcadas, mas o vídeo ainda não foi montado com elas: mande o passo "montar" (junto, para as entradas e os enquadramentos entrarem).')
      // A sobra do clipe se ve no fim: um passo muda a conta do outro.
      const s = agora()
      if (s.plan) {
        const ver = (): ReturnType<typeof faltasDeClipe> => faltasDeClipe(agora().plan!, agora().images, agora().rosto, s.audio!.durationSec)
        if (o.encaixar) {
          for (const f of ver()) {
            if (f.entrada === null) continue
            const antes = cenas()[f.cena]!
            const campo = f.metade === 'cima' ? 'sourceStart' : 'sourceStartB'
            avisos.push(`Cena ${f.cena + 1}${f.metade === 'baixo' ? ' (baixo)' : ''}: entrada de ${(antes[campo] ?? 0).toFixed(2)} para ${f.entrada.toFixed(2)} s, para o clipe cobrir a cena e a transição.`)
            mudarCena(f.cena, (c) => ({ ...c, [campo]: f.entrada! }))
          }
        }
        for (const f of ver()) if (!faltavam.has(`${agora().plan!.scenes[f.cena]!.start.toFixed(2)}${f.metade}`)) avisos.push(faltaEmTexto(f))
      }
      // O bloco e a legenda dele trocam no mesmo quadro (2.30).
      const f = agora()
      const comecos = (p: ProjectState['plan']): string => (p?.scenes ?? []).map((c) => c.start).join()
      if (f.plan && comecos(f.plan) !== comecos(s0.plan)) {
        const plan = { ...f.plan, scenes: cenasNoQuadro(f.plan.scenes) }
        useProject.setState({ plan, ...(f.transcript && !f.captionsEdited ? { captions: legendasDoPlano(f.transcript, f.captionRules, plan) } : {}) })
      }
      semNumeros()
      try {
        conferirArquivo()
      } catch (e) {
        throw new Error(`${e instanceof Error ? e.message : String(e)} Nada foi mudado.`)
      }
    })
  } finally {
    // A tela dele fica como estava: a agulha, a escolha e o que estava aberto.
    const f = agora()
    const existe = (c: { tipo: 'video' | 'audio'; id: string } | null): boolean => c !== null && (c.tipo === 'video' ? f.sobreposicoes : f.trilhas).some((x) => x.id === c.id)
    const mesmas = f.plan?.scenes.length === s0.plan?.scenes.length
    useProject.setState({
      ...tela,
      playhead: Math.min(tela.playhead, f.audio?.durationSec ?? 0),
      selectedScene: mesmas ? tela.selectedScene : null,
      selecionados: mesmas ? tela.selecionados : [],
      clipeSelecionado: existe(tela.clipeSelecionado) ? tela.clipeSelecionado : null,
      outrosClipes: existe(tela.clipeSelecionado) ? tela.outrosClipes.filter(existe) : [],
      busy: null,
    })
  }
  // (2.33) O parallax e recortado por tras: espera, e diz onde ele nao entrou.
  if (cenas().some((c) => c.parallax || c.parallaxB)) {
    await parallaxPronto()
    for (const [i] of cenas().entries()) {
      for (const metade of ['cima', 'baixo'] as const) {
        const r = situacaoDoParallax(agora(), i, metade)
        if (r === 'sem') avisos.push(`Cena ${i + 1}${metade === 'baixo' ? ' (baixo)' : ''}: não deu para separar um personagem nesta imagem, então o parallax virou o movimento comum.`)
        if (r === 'corte') avisos.push(`Cena ${i + 1}${metade === 'baixo' ? ' (baixo)' : ''}: neste enquadramento o parallax mostraria o lado em que a imagem corta o personagem, então virou o movimento comum. Mude focoX/focoY, a direção ou a força.`)
      }
    }
  }
  const m = equilibrioDoVideo(agora())
  return { feitos, avisos, equilibrio: m && { artes: m.artes.length, sons: m.sons.length, respiros: m.calmas.length, avisos: m.avisos } }
}
