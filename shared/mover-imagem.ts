/**
 * MEXER NO QUADRO DE QUALQUER COISA (2.30): "eu nao tenho a liberdade de
 * ajustar manualmente por que?", "eu n posso mexer no enquadramento desses
 * paines do manga?".
 *
 * Um cartao, uma pagina ou um clipe que ja tem o formato do video nao sobra
 * para lado nenhum, e arrastar nao fazia nada. Agora ele anda com a mao e
 * CRESCE SO O NECESSARIO para nunca abrir barra preta: andar 10% do quadro pede
 * 120% de zoom. A conta e a do zoom fixo do bloco (escala + para onde aponta),
 * que ja existe no video -- nada novo no render.
 */

export const ESCALA_MAX = 3

export interface ZoomDoBloco {
  escala: number
  origem: { x: number; y: number }
}

const redondo = (v: number): number => Math.round(v * 1000) / 1000
const preso = (v: number): number => Math.min(Math.max(v, 0), 1)

/** Quanto o centro da imagem esta fora do centro do quadro, em fracao dele. */
const desvio = (origem: number, escala: number): number => (0.5 - origem) * (escala - 1)

/**
 * O zoom depois de a mao andar (dx, dy) -- em fracao do quadro, para o lado que
 * a IMAGEM anda. Parte do zoom de quando o gesto comecou: voltar a mao volta ao
 * que era.
 */
export function moverSemFolga(inicio: ZoomDoBloco, dx: number, dy: number): ZoomDoBloco {
  const teto = (ESCALA_MAX - 1) / 2
  const prender = (v: number): number => Math.min(Math.max(v, -teto), teto)
  const x = prender(desvio(inicio.origem.x, inicio.escala) + dx)
  const y = prender(desvio(inicio.origem.y, inicio.escala) + dy)
  // Para CIMA nos centesimos: arredondar para baixo deixaria um fio de fundo na borda.
  const precisa = Math.ceil((1 + 2 * Math.max(Math.abs(x), Math.abs(y))) * 100 - 1e-6) / 100
  const escala = Math.min(ESCALA_MAX, Math.max(inicio.escala, precisa))
  if (escala <= 1.001) return { escala: 1, origem: { x: 0.5, y: 0.5 } }
  return { escala, origem: { x: redondo(preso(0.5 - x / (escala - 1))), y: redondo(preso(0.5 - y / (escala - 1))) } }
}

/**
 * O mesmo gesto pela JANELA do painel (o retangulo do que fica no quadro, por
 * cima da imagem parada): aqui quem anda e a janela, e ela encolhe para caber.
 * (dx, dy) em fracao da imagem.
 */
export function moverAJanela(inicio: ZoomDoBloco, dx: number, dy: number): ZoomDoBloco {
  const sobra0 = 1 - 1 / inicio.escala
  const teto = (1 - 1 / ESCALA_MAX) / 2
  const prender = (v: number): number => Math.min(Math.max(v, -teto), teto)
  const x = prender((inicio.origem.x - 0.5) * sobra0 + dx)
  const y = prender((inicio.origem.y - 0.5) * sobra0 + dy)
  const precisa = Math.ceil((1 / (1 - 2 * Math.max(Math.abs(x), Math.abs(y)))) * 100 - 1e-6) / 100
  const escala = Math.min(ESCALA_MAX, Math.max(inicio.escala, precisa))
  if (escala <= 1.001) return { escala: 1, origem: { x: 0.5, y: 0.5 } }
  const sobra = 1 - 1 / escala
  return { escala, origem: { x: redondo(preso(0.5 + x / sobra)), y: redondo(preso(0.5 + y / sobra)) } }
}

/** O pedaco do quadro que a imagem INTEIRA ocupa (0..1 de cada lado). */
export function tamanhoDaInteira(imagem: number, quadro: number): { w: number; h: number } {
  return imagem >= quadro ? { w: 1, h: quadro / imagem } : { w: imagem / quadro, h: 1 }
}
