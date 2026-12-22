import { create } from 'zustand'

/**
 * POR ONDE ELE ANDOU NA BIBLIOTECA (2.30): a serie e o ultimo episodio aberto de
 * cada uma, para o "Continuar" da estante. Gosto desta maquina, e nao do projeto.
 */
export interface Visita {
  anime: string
  /** O episodio ("S04E12") ou null: a serie inteira. */
  episodio: string | null
}

const CHAVE = 'dangai.biblioteca.visitas'
const MAXIMO = 8

function ler(): Visita[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(CHAVE) ?? '[]')
    if (!Array.isArray(v)) return []
    return v
      .filter((x): x is Visita => typeof x === 'object' && x !== null && typeof (x as Visita).anime === 'string')
      .map((x) => ({ anime: x.anime, episodio: typeof x.episodio === 'string' ? x.episodio : null }))
      .slice(0, MAXIMO)
  } catch {
    return []
  }
}

export const useVisitas = create<{ lista: Visita[]; visitar: (v: Visita) => void }>((set, get) => ({
  lista: ler(),
  visitar: (v) => {
    const antes = get().lista
    // A serie inteira nao apaga o episodio em que ele estava.
    const episodio = v.episodio ?? antes.find((x) => x.anime === v.anime)?.episodio ?? null
    const lista = [{ anime: v.anime, episodio }, ...antes.filter((x) => x.anime !== v.anime)].slice(0, MAXIMO)
    if (JSON.stringify(lista) === JSON.stringify(antes)) return
    set({ lista })
    try {
      localStorage.setItem(CHAVE, JSON.stringify(lista))
    } catch {
      /* vale so nesta sessao */
    }
  },
}))
