import { ehDeAnime } from './anime'
import { ehClean, type ModeloClean } from './clean'

/**
 * (2.26) O EQUILIBRIO: "nao quero poluir os videos, essas coisas que fizemos
 * sao muito situacionais, mais em momentos especificos e transicoes". Uma cena
 * forte so e forte se vier depois de calma. Aqui mora a conta: o que pesa na
 * tela, quantos momentos cabem neste video e quanto respiro um pede do outro.
 *
 * Calibrado num short dele de 85 s (Adam Smasher, 16/12): quatro letras grandes
 * entre 0:17 e 0:36, duas delas coladas, foi onde ele falou em poluicao.
 */
export type Peso = 'forte' | 'medio' | 'leve'

/** O pouco que a conta precisa de um clipe da faixa de video. */
export interface ClipeNaTela {
  id: string
  tipo: string
  at: number
  /** Segundos que ele toca. */
  dur: number
  motion?: { modelo: string; titulo: string } | undefined
}

/** Quanto este clipe pesa, ou null se ele e conteudo (cena, print, imagem) e nao enfeite. */
export function pesoDe(c: Pick<ClipeNaTela, 'tipo' | 'motion'>): Peso | null {
  if (c.tipo === 'texto') return 'leve'
  if (c.tipo !== 'motion' || !c.motion) return null
  const m = c.motion.modelo
  // Cobre a tela: pesa como uma letra grande.
  if (m === 'palavra') return 'medio'
  if (ehClean(m)) return 'leve'
  return ehDeAnime(m) || m === 'capitulo' ? 'forte' : 'medio'
}

const ehExplicacao = (c: ClipeNaTela): boolean => c.motion?.modelo === 'quadro' || c.motion?.modelo === 'pagina'

export interface Regras {
  /** Um momento forte a cada tantos segundos de video. */
  cada: number
  /** O respiro entre um forte e o proximo (do fim de um ao comeco do outro). */
  respiro: number
  /** O respiro entre quaisquer duas letras grandes. */
  entreLetras: number
}
/** Com ele falando para a camera, o rosto e que segura: menos momentos. */
export function regrasDo(v: { formato: 'short' | 'long'; comRosto: boolean }): Regras {
  if (v.formato === 'long') return { cada: 60, respiro: 25, entreLetras: 6 }
  return v.comRosto ? { cada: 30, respiro: 12, entreLetras: 4 } : { cada: 25, respiro: 10, entreLetras: 3 }
}
export const quantosCabem = (duracao: number, r: Regras): number => Math.max(1, Math.round(duracao / r.cada))

export interface Aviso {
  /** O clipe a mexer, e quando ele entra. */
  id: string
  at: number
  texto: string
}
export interface Equilibrio {
  fortes: ClipeNaTela[]
  medios: ClipeNaTela[]
  leves: ClipeNaTela[]
  cabem: number
  nivel: 'limpo' | 'equilibrado' | 'carregado'
  avisos: Aviso[]
}

const seg = (v: number): string => `${(Math.round(v * 10) / 10).toString().replace('.', ',')} s`

export function equilibrioDo(
  clipes: readonly ClipeNaTela[],
  video: { duracao: number; formato: 'short' | 'long'; comRosto: boolean },
  nomeDo: (c: ClipeNaTela) => string = (c) => c.motion?.titulo ?? '',
): Equilibrio {
  const r = regrasDo(video)
  const ordem = [...clipes].sort((a, b) => a.at - b.at)
  const por = (p: Peso): ClipeNaTela[] => ordem.filter((c) => pesoDe(c) === p)
  const fortes = por('forte')
  const medios = por('medio')
  const leves = por('leve')
  const cabem = quantosCabem(video.duracao, r)
  const avisos = new Map<string, Aviso>()
  const avisar = (c: ClipeNaTela, texto: string): void => {
    if (!avisos.has(c.id)) avisos.set(c.id, { id: c.id, at: c.at, texto })
  }

  // Duas letras grandes seguidas: a segunda e a que sobra.
  const grandes = ordem.filter((c) => fortes.includes(c) || medios.includes(c))
  grandes.forEach((c, i) => {
    const antes = grandes[i - 1]
    if (!antes) return
    // (2.31) O quadro da lista e a pagina de explicacao andam juntos: quanto tempo seguido, quem cobra e o medidor.
    if (ehExplicacao(antes) && ehExplicacao(c)) return
    const folga = c.at - (antes.at + antes.dur)
    if (folga < -0.05) avisar(c, `Duas letras grandes ao mesmo tempo: esta e “${nomeDo(antes)}”.`)
    else if (folga < r.entreLetras) avisar(c, folga < 0.1 ? `Entra colado em “${nomeDo(antes)}”, sem respiro.` : `Só ${seg(folga)} depois de “${nomeDo(antes)}”. O olho ainda está lendo a outra.`)
  })
  fortes.forEach((c, i) => {
    const antes = fortes[i - 1]
    if (antes && c.at - (antes.at + antes.dur) < r.respiro) avisar(c, `Dois momentos fortes em menos de ${r.respiro} s: um tira a força do outro.`)
    else if (antes && antes.motion?.modelo === c.motion?.modelo) avisar(c, 'O mesmo desenho do momento anterior: parece modelo pronto.')
  })
  // Passou da conta sem nenhum colado: sobram os ultimos.
  if (fortes.length > cabem) {
    const jaVao = fortes.filter((c) => avisos.has(c.id)).length
    const faltam = fortes.length - cabem - jaVao
    if (faltam > 0) for (const c of fortes.filter((x) => !avisos.has(x.id)).slice(-faltam)) avisar(c, `São ${fortes.length} momentos num vídeo em que cabem ${cabem}.`)
  }
  /*
   * A cena que se mexe toda hora cansa tanto quanto a letra grande: entre um
   * clean e o proximo, um tempo com ela inteira. O texto livre fica de fora.
   */
  const queMexem = ordem.filter((c) => c.tipo === 'motion' && leves.includes(c))
  queMexem.forEach((c, i) => {
    const antes = queMexem[i - 1]
    if (antes && c.at - (antes.at + antes.dur) < r.entreLetras) avisar(c, `A cena mexe de novo logo depois de “${nomeDo(antes)}”. Deixe ela inteira por uns ${r.entreLetras} s.`)
  })
  // Letra pequena em cima da cena forte: some no meio dela.
  for (const c of leves) {
    const f = fortes.find((x) => c.at < x.at + x.dur - 0.05 && c.at + c.dur > x.at + 0.05)
    if (f) avisar(c, `Aparece junto com “${nomeDo(f)}”. Uma letra de cada vez.`)
  }
  const lista = [...avisos.values()].sort((a, b) => a.at - b.at)
  return {
    fortes, medios, leves, cabem, avisos: lista,
    nivel: lista.length > 0 || fortes.length > cabem ? 'carregado' : fortes.length + medios.length === 0 ? 'limpo' : 'equilibrado',
  }
}

/** Cabe um momento forte aqui? Se nao, por que, e a partir de quando (antes do proximo) cabe. */
export function cabeMomento(e: Equilibrio, t: number, dur: number, video: { duracao: number; formato: 'short' | 'long'; comRosto: boolean }): { cabe: boolean; motivo: 'ok' | 'cheio' | 'perto'; aPartirDe: number | null } {
  const { respiro } = regrasDo(video)
  const livre = (x: number): boolean => e.fortes.every((f) => x >= f.at + f.dur + respiro - 1e-6 || x + dur <= f.at - respiro + 1e-6)
  if (e.fortes.length >= e.cabem) return { cabe: false, motivo: 'cheio', aPartirDe: null }
  if (livre(t)) return { cabe: true, motivo: 'ok', aPartirDe: null }
  const depois = e.fortes.map((f) => f.at + f.dur + respiro).filter((x) => x > t && x + dur <= video.duracao && livre(x)).sort((a, b) => a - b)[0]
  return { cabe: false, motivo: 'perto', aPartirDe: depois ?? null }
}

/**
 * NO CORTE: o momento forte e uma virada, e virada acontece no corte. Perto de
 * um, ele comeca (e termina) nele, em vez de deixar uma lasca de meia duzia de
 * quadros da cena antes ou depois. Para comecar, so o corte que ja passou: a
 * cena que ele esta vendo na agulha e a que vira o desenho.
 */
export function encaixarNosCortes(at: number, dur: number, cortes: readonly number[], perto = 0.4): { at: number; dur: number } {
  const maisPerto = (x: number, ateOnde = Infinity): number | undefined =>
    cortes.filter((c) => c <= ateOnde && Math.abs(c - x) <= perto).sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0]
  const de = maisPerto(at, at + 1e-3) ?? at
  const ate = maisPerto(de + dur) ?? de + dur
  return ate - de >= Math.min(dur * 0.7, 1.2) ? { at: de, dur: ate - de } : { at: de, dur }
}

/** O mesmo recado, pequeno: o que cada cena forte vira na versao clean. null = nao tem uma que faca sentido. */
export function versaoClean(m: { modelo: string; titulo: string; apoio: string; extra: string }): { modelo: ModeloClean; titulo: string; apoio: string; extra: string } | null {
  const limpo = (x: string): string => x.replace(/\s+/g, ' ').trim()
  switch (m.modelo) {
    case 'ficha': case 'lugar': case 'entrada': case 'cartaz': case 'perfil': case 'muro': case 'olhar': case 'retrato':
      return { modelo: 'nome', titulo: limpo(m.titulo), apoio: limpo(m.apoio), extra: '' }
    case 'titulo': case 'impacto': case 'golpe': case 'manga': case 'fala': case 'citacao': case 'capitulo': case 'episodio':
      return { modelo: 'palavra', titulo: limpo(m.titulo), apoio: '', extra: '' }
    case 'duelo': case 'versus':
      return { modelo: 'palavra', titulo: limpo(`${m.titulo} x ${m.apoio}`), apoio: '', extra: '' }
    case 'ranking': case 'posto':
      return { modelo: 'passo', titulo: limpo(m.titulo), apoio: '', extra: limpo(m.extra) }
    case 'numero':
      return { modelo: 'dado', titulo: limpo(m.titulo), apoio: limpo(m.apoio), extra: '' }
    default:
      return null
  }
}
