import { create } from 'zustand'
import type { MedidaDoSom } from '@shared/loudness'

/** A medida de cada som, pedida uma vez ao main (medirSom). null = nao deu para medir. */
const pedidas = new Map<string, Promise<MedidaDoSom | null>>()

/** As que ja chegaram, para quem desenha (o ima que gruda pelo estalo) e para o preview comecar no volume certo. */
export const useMedidas = create<{ porArquivo: Record<string, MedidaDoSom | null> }>(() => ({ porArquivo: {} }))

export const medidaPronta = (path: string): MedidaDoSom | null | undefined => useMedidas.getState().porArquivo[path]

export function medir(path: string): Promise<MedidaDoSom | null> {
  let p = pedidas.get(path)
  if (!p) {
    p = window.dangai
      .medirSom(path)
      .then((r) => (r.ok ? r.value : null))
      .catch(() => null)
      .then((m) => {
        useMedidas.setState((s) => ({ porArquivo: { ...s.porArquivo, [path]: m } }))
        return m
      })
    pedidas.set(path, p)
  }
  return p
}
