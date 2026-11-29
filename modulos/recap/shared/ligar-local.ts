/**
 * (29/11) LIGAR AS FRASES SEM IA: cada frase do roteiro ganha o evento do
 * episodio de onde ela vem (e a fala do instante), so por palavras em comum e
 * pela ordem do roteiro.
 *
 * Por que: o religar pela IA (Gemini) falhou em TODOS os rascunhos desde 18/11
 * (503 / demora): as frases ficavam sem evento e a sugestao de cenas andava as
 * cegas (sem momento, "Nada perto deste momento"). Este e o socorro, local e de
 * graca: o casar usa a ligacao daqui so nas frases que a IA nao ligou.
 *
 * Como:
 * - o texto de cada evento = o resumo + os personagens + as falas dele; o peso
 *   de cada palavra e o idf entre os eventos (palavra que aparece em todos nao
 *   conta);
 * - o GANCHO (a 1a secao) pega o melhor evento de cada frase, sem ordem (ele
 *   conta o melhor momento, de qualquer ponto do episodio);
 * - o resto segue a ORDEM do episodio: programacao dinamica que soma a nota das
 *   frases e cobra para voltar no tempo (flashback e raro, mas existe);
 * - a fala do instante (cueDoMomento) = a fala do evento com mais palavras da frase.
 */

export interface EventoParaLigar {
  id: string
  cueIds: readonly string[]
  t0: number
  resumo: string
  personagens: readonly string[]
}

export interface FraseParaLigar {
  id: string
  texto: string
  /** A frase e do gancho (sem ordem). */
  gancho: boolean
}

export interface LigacaoLocal {
  eventoId: string
  cueDoMomento: string | null
  /** A nota da palavra em comum (0 = a ordem decidiu sozinha). */
  nota: number
}

const PARADAS = new Set(
  (
    'que com para por uma um uns umas dos das nos nas aos ele ela eles elas isso esse essa este esta isto aquilo aquele aquela ' +
    'mas mais nao sim tem ter tinha tava estava esta estao foi era sao ser sua seu suas seus meu minha tudo todo toda todos todas ' +
    'quando como onde porque pois entao depois antes ainda ate sem muito muita muitos pra pro pela pelo pelas pelos the and you ' +
    'cara mano tipo vai vou vem veio fica ficou faz fazer fez acaba acabou consegue conseguiu agora aqui ali isso so ja bem tao ' +
    'dela dele deles delas nele nela num numa qual quem cada outro outra outros outras mesmo mesma alguns algumas lhe voce voces'
  ).split(/\s+/),
)

/** Palavras do texto, sem acento, minusculas, sem as vazias; as longas viram o radical de 5 letras (medido: 69% igual a IA, 81% a 1 evento). */
export function palavrasParaLigar(texto: string): string[] {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter((w) => w.length >= 3 && !PARADAS.has(w))
    .map((w) => (w.length > 5 ? w.slice(0, 5) : w.replace(/s$/, '')))
}

/** A nota minima para ligar (soma do idf das palavras em comum). */
export const NOTA_MINIMA = 4

export function ligarLocal(
  frases: readonly FraseParaLigar[],
  eventos: readonly EventoParaLigar[],
  falaDaCue: ReadonlyMap<string, string>,
): Map<string, LigacaoLocal> {
  const saida = new Map<string, LigacaoLocal>()
  if (eventos.length === 0 || frases.length === 0) return saida
  const ordenados = [...eventos].sort((a, b) => a.t0 - b.t0)
  const textos = ordenados.map((e) => new Set(palavrasParaLigar([e.resumo, e.personagens.join(' '), ...e.cueIds.map((c) => falaDaCue.get(c) ?? '')].join(' '))))
  const df = new Map<string, number>()
  for (const t of textos) for (const w of t) df.set(w, (df.get(w) ?? 0) + 1)
  const m = ordenados.length
  const idf = (w: string): number => Math.log((m + 1) / ((df.get(w) ?? 0) + 0.5))
  const nota = frases.map((f) => {
    const ws = [...new Set(palavrasParaLigar(f.texto))]
    return textos.map((t) => ws.reduce((s, w) => s + (t.has(w) ? Math.max(0, idf(w)) : 0), 0))
  })

  // O gancho: o melhor de cada frase, sem ordem.
  const escolhido: number[] = frases.map(() => -1)
  for (const [i, f] of frases.entries()) {
    if (!f.gancho) continue
    const linha = nota[i]!
    let melhor = 0
    for (let j = 1; j < m; j++) if (linha[j]! > linha[melhor]!) melhor = j
    if (linha[melhor]! > 0) escolhido[i] = melhor
  }

  // O resto: pela ordem. dp[j] = a melhor soma terminando no evento j.
  const resto = frases.map((f, i) => (f.gancho ? -1 : i)).filter((i) => i >= 0)
  if (resto.length > 0) {
    const media = resto.reduce((s, i) => s + Math.max(...nota[i]!), 0) / resto.length
    const voltar = Math.max(1, media * 0.9)
    // Pular para muito longe custa um pouco (o roteiro anda pelo episodio aos poucos).
    const salto = (de: number, para: number): number => (para < de ? voltar + 0.04 * media * (de - para) : 0.04 * media * Math.max(0, para - de - 2))
    let dp = nota[resto[0]!]!.map((n, j) => n - 0.02 * media * j)
    const de: number[][] = []
    for (let k = 1; k < resto.length; k++) {
      const linha = nota[resto[k]!]!
      const novo = new Array<number>(m).fill(-Infinity)
      const vem = new Array<number>(m).fill(0)
      for (let j = 0; j < m; j++) {
        for (let a = 0; a < m; a++) {
          const v = dp[a]! - salto(a, j)
          if (v > novo[j]!) {
            novo[j] = v
            vem[j] = a
          }
        }
        novo[j] = novo[j]! + linha[j]!
      }
      de.push(vem)
      dp = novo
    }
    let j = 0
    for (let x = 1; x < m; x++) if (dp[x]! > dp[j]!) j = x
    for (let k = resto.length - 1; k >= 0; k--) {
      escolhido[resto[k]!] = j
      if (k > 0) j = de[k - 1]![j]!
    }
  }

  for (const [i, f] of frases.entries()) {
    const j = escolhido[i]!
    // So com palavra forte em comum: medido contra a IA, nota >= 4 acerta ~88%; abaixo, ~50%
    // (ligar errado prende a sugestao na janela errada -- pior que ficar sem evento).
    if (j < 0 || nota[i]![j]! < NOTA_MINIMA) continue
    const e = ordenados[j]!
    const ws = new Set(palavrasParaLigar(f.texto))
    let cue: string | null = null
    let melhor = 0
    for (const c of e.cueIds) {
      const n = palavrasParaLigar(falaDaCue.get(c) ?? '').filter((w) => ws.has(w)).reduce((s, w) => s + Math.max(0, idf(w)), 0)
      if (n > melhor) {
        melhor = n
        cue = c
      }
    }
    saida.set(f.id, { eventoId: e.id, cueDoMomento: cue, nota: nota[i]![j]! })
  }
  return saida
}

/**
 * O roteiro com a ligacao local nas frases SEM evento (as que a IA ligou ficam
 * como estao). So em memoria: o casar, a grade e o grid usam; o rascunho, o texto
 * e a aprovacao nao mudam. Sem eventos (a IA nunca leu o episodio): igual.
 */
export function roteiroComLigacaoLocal<
  T extends { secoes: readonly { papel: string; frases: readonly { id: string; texto: string; eventoIds: string[]; cueDoMomento: string | null }[] }[] },
>(roteiro: T, eventos: readonly EventoParaLigar[], cues: readonly { id: string; texto: string }[]): T {
  const todas = roteiro.secoes.flatMap((s) => s.frases.map((f) => ({ f, gancho: s.papel === 'gancho' })))
  if (eventos.length === 0 || todas.every(({ f }) => f.eventoIds.length > 0)) return roteiro
  const lig = ligarLocal(
    todas.map(({ f, gancho }) => ({ id: f.id, texto: f.texto, gancho })),
    eventos,
    new Map(cues.map((c) => [c.id, c.texto])),
  )
  return {
    ...roteiro,
    secoes: roteiro.secoes.map((s) => ({
      ...s,
      frases: s.frases.map((f) => {
        if (f.eventoIds.length > 0) return f
        const l = lig.get(f.id)
        return l ? { ...f, eventoIds: [l.eventoId], cueDoMomento: l.cueDoMomento } : f
      }),
    })),
  }
}
