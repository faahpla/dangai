import { useEffect, useMemo, useSyncExternalStore } from 'react'
import type { LibraryClip } from '@shared/channels'
import { planoDoTamanho, type PlanoDaCena } from '@shared/plano-da-cena'

/**
 * O PLANO DAS CENAS NA TELA (2.30): quem e close, quem tem barra preta. O main
 * olha (e guarda no perfil); aqui fica o que ja veio, e a fila do que falta.
 *
 * So se pede o que esta na tela, ou o que o "Sem close" precisa para encher a
 * tela. O acervo inteiro, nunca.
 */
const vistos = new Map<string, PlanoDaCena | null>()
const naFila = new Set<string>()
let fila: LibraryClip[] = []
let rodando = false
let versao = 0
const ouvintes = new Set<() => void>()

const chave = (c: LibraryClip): string => `${c.id}|${c.start}|${c.duration}`
/** Quadrinho de manga e arquivo solto nao tem plano: passam direto. */
const semPlano = (c: LibraryClip): boolean => Boolean(c.manga || c.solto)

/** undefined = ainda nao olhou; null = nao da para saber. */
export const planoDe = (c: LibraryClip): PlanoDaCena | null | undefined => (semPlano(c) ? null : vistos.get(chave(c)))
export const ehClose = (p: PlanoDaCena | null | undefined): boolean => Boolean(p && planoDoTamanho(p.t) === 'close')

async function rodar(): Promise<void> {
  if (rodando) return
  rodando = true
  try {
    while (fila.length > 0) {
      const lote = fila.splice(0, 32)
      const r = await window.dangai.planosDasCenas(
        lote.map((c) => ({ quadro: c.keyframe || c.thumbPath, marca: `${c.start.toFixed(2)}-${c.duration.toFixed(2)}` })),
      )
      lote.forEach((c, i) => {
        naFila.delete(chave(c))
        vistos.set(chave(c), r.ok ? (r.value[i] ?? null) : null)
      })
      versao++
      for (const f of ouvintes) f()
    }
  } catch (e) {
    console.error('[planos]', e)
    fila = []
    naFila.clear()
  } finally {
    rodando = false
  }
}

/** Pede o plano destas cenas. `ja` = na frente da fila (o que ele esta vendo). */
export function pedirPlanos(clips: readonly LibraryClip[], ja = false): void {
  const novos = clips.filter((c) => !semPlano(c) && !vistos.has(chave(c)) && (ja || !naFila.has(chave(c))))
  if (novos.length === 0) return
  const ids = new Set(novos.map(chave))
  fila = ja ? [...novos, ...fila.filter((c) => !ids.has(chave(c)))] : [...fila, ...novos]
  for (const k of ids) naFila.add(k)
  void rodar()
}

/** Muda a cada leva que chega: quem desenha com `planoDe` redesenha. */
export function useVersaoDosPlanos(): number {
  return useSyncExternalStore(
    (f) => {
      ouvintes.add(f)
      return () => ouvintes.delete(f)
    },
    () => versao,
  )
}

/**
 * A lista SEM CLOSE. Ela so mostra ate a primeira cena ainda nao olhada: assim a
 * grade cresce pelo fim, e nenhum cartao foge debaixo do mouse dele.
 */
export function useSemClose(
  clips: readonly LibraryClip[],
  ligado: boolean,
  quantas: number,
  sempre: string | null = null,
): { clips: readonly LibraryClip[]; olhando: boolean } {
  const v = useVersaoDosPlanos()
  const { lista, parou } = useMemo(() => {
    if (!ligado) return { lista: clips, parou: -1 }
    /*
     * Com a cena do "ir ate o clipe", a lista vem inteira na hora (ela pode estar
     * no fim do episodio) e os closes saem conforme sao achados.
     */
    if (sempre !== null) return { lista: clips.filter((c) => c.id === sempre || !ehClose(planoDe(c))), parou: clips.findIndex((c) => planoDe(c) === undefined) }
    const boas: LibraryClip[] = []
    for (let i = 0; i < clips.length; i++) {
      const c = clips[i]!
      if (boas.length >= quantas) return { lista: boas, parou: -1 }
      const p = planoDe(c)
      if (p === undefined) return { lista: boas, parou: i }
      if (!ehClose(p)) boas.push(c)
    }
    return { lista: boas, parou: -1 }
    // `v` e a leva que chegou: a conta e a mesma, com mais cenas olhadas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clips, ligado, quantas, sempre, v])
  useEffect(() => {
    if (parou >= 0) pedirPlanos(clips.slice(parou, parou + 64))
  }, [clips, parou])
  return { clips: lista, olhando: parou >= 0 }
}

const CHAVE = 'dangai.biblioteca.semClose'
export const lerSemClose = (): boolean => localStorage.getItem(CHAVE) === '1'
export const gravarSemClose = (v: boolean): void => localStorage.setItem(CHAVE, v ? '1' : '0')
