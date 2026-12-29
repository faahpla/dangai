import type { ImagemDoAnime } from '@shared/anime'
import { VIDEO_FPS } from '@shared/contract'
import { iniciosDasCenas, instanteDoArquivo, pontoDoArquivo, pontoNaTela, type Ponto } from '@shared/na-tela'
import { instanteDe, type Onde } from '@shared/onde'
import { useProject } from './project'
import { propsDoVideo } from './projeto/render'

/**
 * (2.33) AS PECAS para animar em cima do video: a cena parada, o personagem
 * recortado (com os lados que o quadro cortou), o fundo sem ele, e o caminho de
 * um ponto que anda, ja no lugar em que ele cai na tela.
 */
export interface PedidoDePecas {
  /** Um arquivo solto (clipe, print, arte), no `instante` dele... */
  arquivo?: string
  instante?: number
  /** ...ou uma cena do video (contando de 1), no ponto `em` (padrao: o meio dela). */
  cena?: number
  em?: Onde
  metade?: 'cima' | 'baixo'
  /** Tapar o buraco que ele deixa. */
  fundo?: boolean
  /** So numa cena: segue o ponto de `em` ate `ate` (padrao: do comeco ao fim dela). */
  seguir?: { naTela?: Ponto; noArquivo?: Ponto; /** O lado da caixa, em fracao da largura do arquivo. */ tamanho?: number }
  ate?: Onde
}

export interface PontoSeguido {
  /** O instante do VIDEO. */
  t: number
  /** Onde ele cai na tela final (fracao). */
  x: number
  y: number
  confianca: number
}

export interface PecasProntas {
  imagem: ImagemDoAnime | null
  /** A cena sem ele. null = nao foi pedido, ou nao houve recorte. */
  fundo: string | null
  seguido: { pontos: PontoSeguido[]; confianca: number; perdeuEm: number | null } | null
  avisos: string[]
}

const valor = <T>(r: { ok: true; value: T } | { ok: false; error: string }): T => {
  if (!r.ok) throw new Error(r.error)
  return r.value
}
const r3 = (n: number): number => Math.round(n * 1000) / 1000

export async function pedirPecas(p: PedidoDePecas): Promise<PecasProntas> {
  const avisos: string[] = []
  let origem = p.arquivo ?? ''
  let instante = p.instante ?? 0
  let seguido: PecasProntas['seguido'] = null

  if (p.cena !== undefined) {
    const s = useProject.getState()
    const cena = s.plan?.scenes[p.cena - 1]
    if (!s.audio || !s.plan || !cena) throw new Error(`Não existe a cena ${p.cena} (o vídeo tem ${s.plan?.scenes.length ?? 0}).`)
    const metade = p.metade ?? 'cima'
    const k = metade === 'baixo' ? cena.imageIndexB : cena.imageIndex
    const img = k === null ? undefined : s.images[k]
    if (!img) throw new Error(`A cena ${p.cena} não tem metade de baixo.`)
    const props = propsDoVideo(s, s.images)
    const feita = props.scenes[p.cena - 1]!
    const inicio = iniciosDasCenas(props.scenes)[p.cena - 1]!
    const regua = { palavras: s.transcript?.words ?? [], cenas: s.plan.scenes, duracao: s.audio.durationSec }
    const quadroDe = (o: Onde | undefined, padrao: number): number => {
      const t = o === undefined ? padrao : instanteDe(o, regua)
      return Math.max(inicio, Math.min(inicio + feita.durationInFrames - 1, Math.round(t * VIDEO_FPS)))
    }
    origem = img.path
    const arquivoEm = (q: number): number => instanteDoArquivo(feita, q - inicio, metade, VIDEO_FPS)
    instante = arquivoEm(quadroDe(p.em, p.seguir ? cena.start : (cena.start + cena.end) / 2))

    if (p.seguir) {
      if (img.kind !== 'video') throw new Error('Essa cena é uma imagem parada: não há o que seguir.')
      if (img.inteira) throw new Error('Essa cena está como "imagem inteira": seguir um ponto só funciona com a cena enchendo a tela.')
      const [q0, q1] = [quadroDe(p.em, cena.start), quadroDe(p.ate, cena.end - 1 / VIDEO_FPS)]
      const [W, H] = s.formato === 'long' ? [1920, 1080] : [1080, 1920]
      const conta = { largura: W, altura: H, metade, aspectoDaFonte: img.width / img.height, rosto: props.rosto }
      const alvo = p.seguir.noArquivo ?? (p.seguir.naTela ? pontoDoArquivo(feita, q0, q0 - inicio, p.seguir.naTela, conta) : null)
      if (!alvo) throw new Error('Diga o ponto a seguir: "naTela" {x, y} (fração do vídeo final) ou "noArquivo" {x, y}.')
      if (alvo.x < 0 || alvo.y < 0 || alvo.x > 1 || alvo.y > 1) throw new Error('Esse ponto cai fora do clipe.')
      const [s0, s1] = [arquivoEm(q0), arquivoEm(q1)]
      if (s1 - s0 < 0.1) throw new Error('O trecho para seguir é curto demais (o clipe está parado ali?).')
      const w = Math.max(0.03, Math.min(0.6, p.seguir.tamanho ?? 0.12))
      const h = w * (img.width / img.height)
      // Meio quadro antes: o instante arredondado caia depois do quadro que esta na tela, e ele era pulado.
      const meio = Math.min(s0, 0.5 / VIDEO_FPS)
      const r = valor(await window.dangai.trackBox(img.path, s0 - meio, s1 - s0 + 2 * meio, { x: alvo.x - w / 2, y: alvo.y - h / 2, width: w, height: h }, { porSegundo: VIDEO_FPS, conferir: true }))
      if (r.caminho.length === 0) throw new Error('Não deu para seguir esse ponto.')
      const total = (r.quadros - 1) / VIDEO_FPS
      const pontos: PontoSeguido[] = []
      for (let q = q0; q <= q1; q++) {
        const f = Math.min(1, (arquivoEm(q) - s0) / total)
        if (f > r.ateOnde + 1e-6 && pontos.length > 0) break
        const j = Math.max(1, r.caminho.findIndex((c) => c.t >= f - 1e-9))
        const b = r.caminho[j] ?? r.caminho.at(-1)!
        const a = r.caminho[j - 1] ?? b
        const m = b.t > a.t ? Math.max(0, Math.min(1, (f - a.t) / (b.t - a.t))) : 0
        const onde = pontoNaTela(feita, q, q - inicio, { x: a.centroX + (b.centroX - a.centroX) * m, y: a.centroY + (b.centroY - a.centroY) * m }, conta)
        pontos.push({ t: r3(q / VIDEO_FPS), x: r3(onde.x), y: r3(onde.y), confianca: m === 0 ? (a.confianca ?? 1) : Math.min(a.confianca ?? 1, b.confianca ?? 1) })
      }
      const confianca = Math.min(...pontos.map((x) => x.confianca))
      const perdeu = pontos.length < q1 - q0 + 1 ? pontos.at(-1)!.t : null
      seguido = { pontos, confianca, perdeuEm: perdeu }
      const fraco = pontos.find((x) => x.confianca < 0.5)
      if (perdeu !== null) avisos.push(`Perdi o ponto em ${perdeu} s: dali em diante não há caminho.`)
      if (fraco) avisos.push(`De ${fraco.t} s em diante o caminho é pouco confiável: confira na prévia ou escolha um ponto com mais desenho (olho, símbolo, borda).`)
      if (feita.transitionInFrames > 0 && q0 < inicio + feita.transitionInFrames) avisos.push('O trecho pega a transição de entrada: o movimento dela não está na conta.')
      return { imagem: null, fundo: null, seguido, avisos }
    }
  }
  if (!origem) throw new Error('Diga a "cena" ou o "arquivo".')

  const { imagem } = valor(await window.dangai.prepararCenaDeAnime(origem, instante, true))
  if (!imagem.recorte) {
    const e = valor(await window.dangai.estadoDoRecorte())
    avisos.push(e.pronto ? 'Não achei um personagem para recortar nesta cena.' : `O recorte de personagem não está neste PC (${e.mb} MB): peça a ele para baixar em Motion > Personagem.`)
  } else {
    const nomes = { c: 'cima', b: 'baixo', e: 'esquerda', d: 'direita' } as const
    const lados = (Object.keys(nomes) as (keyof typeof nomes)[]).filter((k) => imagem.toca[k]).map((k) => nomes[k])
    if (lados.length) avisos.push(`O quadro corta o personagem em: ${lados.join(', ')}. Esses lados TÊM de sair pela borda da tela, nunca aparecer retos.`)
  }
  const fundo = p.fundo && imagem.recorte ? valor(await window.dangai.fundoSemPersonagem(imagem)).caminho : null
  return { imagem, fundo, seguido, avisos }
}
