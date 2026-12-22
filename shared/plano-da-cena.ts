/**
 * O TAMANHO DO PERSONAGEM NA CENA (2.30): close, meio corpo ou plano aberto, e
 * a barra preta do proprio anime.
 *
 * "Evita super close" foi o pedido que mais se repetiu nos ultimos videos dele,
 * e a Biblioteca nao sabia dizer. O detector de cabeca (electron/services/
 * cabecas.ts) diz onde esta cada cabeca; aqui mora a conta, igual para a
 * Biblioteca, o enquadramento e o Conferir.
 */

/** Uma cabeca achada, em fracao do quadro (0..1, canto de cima a esquerda). */
export interface Cabeca {
  x: number
  y: number
  w: number
  h: number
  /** A certeza do detector (0..1). */
  c: number
}

export type Plano = 'close' | 'medio' | 'aberto' | 'vazio'

/** O que se sabe de uma cena da Biblioteca. */
export interface PlanoDaCena {
  /** O tamanho da maior cabeca, em alturas do quadro (1 = a tela inteira). 0 = ninguem. */
  t: number
  /** O centro dela, em fracao do quadro (so com alguem). */
  x?: number
  y?: number
  /** Quantas cabecas. */
  n?: number
  /** A barra preta de cima+baixo (ou dos lados), em fracao do quadro. Ausente = sem barra. */
  barra?: number
}

/**
 * A regua, medida nas 1.039 cenas com rosto dos videos que ele finalizou em
 * dezembro: metade tem a cabeca ate 0,45 da altura, e so uma em cada cinco
 * passa de 0,72. No 9:16 uma cabeca de 0,72 da altura ja toma 4/5 da largura.
 */
export const CLOSE = 0.72
export const MEDIO = 0.3

/**
 * O tamanho de uma cabeca em alturas do quadro. Vale a LARGURA tambem: numa boca
 * em tela cheia a caixa e baixa (o resto da cabeca esta fora) mas larga.
 */
export function tamanhoDaCabeca(b: Pick<Cabeca, 'w' | 'h'>, aspecto = 16 / 9): number {
  return Math.max(b.h, b.w * aspecto * 0.9)
}

export function planoDoTamanho(t: number): Plano {
  return t <= 0 ? 'vazio' : t >= CLOSE ? 'close' : t >= MEDIO ? 'medio' : 'aberto'
}

export const NOME_DO_PLANO: Record<Plano, string> = {
  close: 'Close',
  medio: 'Meio corpo',
  aberto: 'Plano aberto',
  vazio: 'Sem ninguém',
}

/** A maior cabeca do quadro, a que o olho ve primeiro. */
export function maiorCabeca(cs: readonly Cabeca[], aspecto = 16 / 9): Cabeca | null {
  let melhor: Cabeca | null = null
  for (const c of cs) if (!melhor || tamanhoDaCabeca(c, aspecto) > tamanhoDaCabeca(melhor, aspecto)) melhor = c
  return melhor
}

/**
 * A BARRA PRETA do proprio anime, num quadro pequeno em cinza: quanto do quadro
 * e faixa preta em cima e embaixo (ou dos dois lados). Precisa das DUAS, quase
 * do mesmo tamanho, e de imagem no meio: cena escura nao e barra.
 */
export function barraPreta(cinza: ArrayLike<number>, w: number, h: number): number {
  const PRETO = 14
  const linhaPreta = (y: number): boolean => {
    for (let x = 0; x < w; x++) if (cinza[y * w + x]! > PRETO) return false
    return true
  }
  const colunaPreta = (x: number): boolean => {
    for (let y = 0; y < h; y++) if (cinza[y * w + x]! > PRETO) return false
    return true
  }
  const pontas = (preta: (i: number) => boolean, n: number): number => {
    let a = 0
    while (a < n && preta(a)) a++
    if (a === n) return 0
    let b = 0
    while (b < n && preta(n - 1 - b)) b++
    if (a === 0 || b === 0 || Math.abs(a - b) > Math.max(1, n * 0.025)) return 0
    const total = (a + b) / n
    return total >= 0.05 && total <= 0.6 ? total : 0
  }
  const f = pontas(linhaPreta, h) || pontas(colunaPreta, w)
  if (f === 0) return 0
  // O miolo tem de ter imagem: numa tela quase toda preta a "barra" e so escuro.
  let soma = 0
  for (let i = 0; i < w * h; i++) soma += cinza[i]!
  return soma / (w * h) > 8 ? Math.round(f * 1000) / 1000 : 0
}

// ------------------------------------------------------------ quem enquadrar

/** Uma cabeca com a pontuacao de ser quem a frase cita (0..1), quando se sabe. */
export interface CabecaVista extends Cabeca {
  /** Parece com quem a frase cita? null = nao da para saber. */
  citado?: boolean | null
}

/**
 * EM QUEM O CLIPE SE CENTRA: o centro (0..1) de uma pessoa so, olhando varios
 * instantes. Quem a frase cita ganha; sem isso, quem e grande e APARECE nos
 * instantes todos (alguem que so passa na frente num deles nao manda). Junta as
 * cabecas da mesma pessoa pela posicao.
 *
 * O centro e a media dela nos instantes, pesada pelo tamanho; se ela anda mais
 * que a janela, fica com o instante do meio, que e onde a fala costuma cair.
 */
export function sujeitoDoClipe(instantes: readonly (readonly CabecaVista[])[], aspecto = 16 / 9): { x: number; y: number; t: number } | null {
  type Pessoa = { vistas: { i: number; c: CabecaVista }[] }
  const pessoas: Pessoa[] = []
  instantes.forEach((cs, i) => {
    for (const c of cs) {
      const cx = c.x + c.w / 2
      const cy = c.y + c.h / 2
      const dona = pessoas.find((p) => {
        const u = p.vistas.at(-1)!
        if (u.i === i) return false
        const dx = (u.c.x + u.c.w / 2 - cx) * aspecto
        const dy = u.c.y + u.c.h / 2 - cy
        const a = tamanhoDaCabeca(u.c, aspecto)
        const b = tamanhoDaCabeca(c, aspecto)
        return Math.hypot(dx, dy) < Math.max(a, b) * 0.8 && Math.max(a, b) < Math.min(a, b) * 2.2
      })
      if (dona) dona.vistas.push({ i, c })
      else pessoas.push({ vistas: [{ i, c }] })
    }
  })
  if (pessoas.length === 0) return null
  const n = Math.max(1, instantes.filter((x) => x.length > 0).length)
  const nota = (p: Pessoa): number => {
    const t = Math.max(...p.vistas.map((v) => tamanhoDaCabeca(v.c, aspecto)))
    const presenca = p.vistas.length / n
    const certeza = p.vistas.reduce((s, v) => s + v.c.c, 0) / p.vistas.length
    const citado = p.vistas.some((v) => v.c.citado === true) ? 4 : 1
    // Cabeca cortada pela borda (alguem de costas na frente) nao e o assunto.
    const meio = p.vistas[Math.floor(p.vistas.length / 2)]!.c
    const naBorda = meio.x <= 0.005 || meio.x + meio.w >= 0.995 ? 0.6 : 1
    return t * (0.4 + 0.6 * presenca) * (0.5 + 0.5 * certeza) * citado * naBorda
  }
  const dono = pessoas.reduce((a, b) => (nota(b) > nota(a) ? b : a))
  const xs = dono.vistas.map((v) => v.c.x + v.c.w / 2)
  const meio = dono.vistas[Math.floor(dono.vistas.length / 2)]!.c
  const t = Math.max(...dono.vistas.map((v) => tamanhoDaCabeca(v.c, aspecto)))
  if (Math.max(...xs) - Math.min(...xs) > 0.2) return { x: meio.x + meio.w / 2, y: meio.y + meio.h / 2, t }
  let sx = 0
  let sy = 0
  let s = 0
  for (const v of dono.vistas) {
    const p = v.c.w * v.c.h
    sx += (v.c.x + v.c.w / 2) * p
    sy += (v.c.y + v.c.h / 2) * p
    s += p
  }
  return { x: sx / s, y: sy / s, t }
}

/** Onde a janela do video para (focusX/focusY, 0..1) para centrar neste ponto. */
export function focoNoPonto(ponto: { x: number; y: number }, aspecto: number, quadro: number): { focusX: number; focusY: number } {
  const w = aspecto > quadro ? quadro / aspecto : 1
  const h = aspecto > quadro ? 1 : aspecto / quadro
  const eixo = (p: number, tam: number): number => (tam > 0.999 ? 0.5 : Math.min(Math.max((p - tam / 2) / (1 - tam), 0), 1))
  return { focusX: eixo(ponto.x, w), focusY: eixo(ponto.y, h) }
}
