/**
 * SHIFT ANDA RETO (01/12, refeito 02/12): "mesmo segurando o Shift, as vezes
 * nao vai reto". O lado era decidido a cada movimento pelo que a mao tinha
 * andado ate ali -- perto da diagonal, ou nos primeiros pixels, ele trocava de
 * lado no meio do arraste. Agora e como nos editores: o lado e escolhido UMA
 * vez, depois de uns pixels, e fica ate soltar (ou ate soltar o Shift).
 *
 * Apertar ou soltar o Shift no MEIO do arraste nao da pulo: a conta recomeca
 * de onde o clipe esta naquele instante.
 *
 * Uma trava por arraste: `const trava = travaDeEixo()` no pointerdown e
 * `trava(dx, dy, e.shiftKey)` a cada movimento, com dx/dy desde o comeco.
 */
export type Eixo = 'x' | 'y'

/** Quantos px a mao anda antes de o lado ser escolhido. */
const DECIDE_EM_PX = 6

export function travaDeEixo(): (dx: number, dy: number, shift: boolean) => { dx: number; dy: number; eixo: Eixo | null } {
  let eixo: Eixo | null = null
  let shiftAntes: boolean | null = null
  // O que ja tinha andado quando o Shift mudou, e onde a mao estava.
  let base = { dx: 0, dy: 0 }
  let origem = { dx: 0, dy: 0 }
  let ultimo = { dx: 0, dy: 0 }
  return (dx, dy, shift) => {
    if (shiftAntes !== null && shift !== shiftAntes) {
      base = ultimo
      origem = { dx, dy }
      eixo = null
    }
    shiftAntes = shift
    let rx = dx - origem.dx
    let ry = dy - origem.dy
    if (shift) {
      if (eixo === null) {
        // Ainda sem lado: parado, para nao tremer na diagonal.
        if (Math.hypot(rx, ry) < DECIDE_EM_PX) rx = ry = 0
        else eixo = Math.abs(rx) >= Math.abs(ry) ? 'x' : 'y'
      }
      if (eixo === 'x') ry = 0
      else if (eixo === 'y') rx = 0
    }
    ultimo = { dx: base.dx + rx, dy: base.dy + ry }
    return { ...ultimo, eixo: shift ? eixo : null }
  }
}
