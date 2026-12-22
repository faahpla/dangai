import { useCallback, useRef, useState } from 'react'

/**
 * A largura e a altura de um pedaco da tela, em px (0 antes de medir), para quando
 * o CSS sozinho nao decide. Devolve o `ref` a por no elemento: por funcao, e nao por
 * objeto, porque ele pode trocar de elemento sem que o componente saia da tela.
 */
export function useLargura(): [ref: (el: HTMLElement | null) => void, largura: number, altura: number] {
  const [medida, setMedida] = useState({ w: 0, h: 0 })
  const olho = useRef<ResizeObserver | null>(null)
  const ref = useCallback((el: HTMLElement | null) => {
    olho.current?.disconnect()
    olho.current = null
    if (!el) return
    const medir = (): void => setMedida((m) => (m.w === el.clientWidth && m.h === el.clientHeight ? m : { w: el.clientWidth, h: el.clientHeight }))
    medir()
    olho.current = new ResizeObserver(medir)
    olho.current.observe(el)
  }, [])
  return [ref, medida.w, medida.h]
}
