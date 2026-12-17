import type { EdicaoDeAudio } from '@shared/edicao-de-audio'
import { avisar } from './aviso'
import { ROSTO_POR_TRAS as CHAVE, usePreparo } from './preparo'
import type { GetProjeto, SetProjeto } from './project'
import { assarRosto } from './projeto/rosto'
import { semPassoDeDesfazer } from './quiet'

/**
 * O ROSTO CORTADO POR TRAS (17/12). Cortar o video de uma gravacao de 7 min leva
 * mais de um minuto, e o "Pronto" segurava ele ali parado. A etapa seguinte (o
 * roteiro e a sincronia) so precisa do som: ele segue, e o video termina
 * enquanto isso. Quem precisa do rosto (montar o video) espera por aqui.
 */
let pedido = 0
let fazendo: { bruto: string; pronto: Promise<void> } | null = null

/** Espera o rosto deste projeto, dizendo quanto falta. Sem nada andando, segue na hora. */
export async function esperarRosto(set: SetProjeto, get: GetProjeto): Promise<void> {
  if (!fazendo || fazendo.bruto !== get().edicaoDeAudio?.bruto) return
  const dizer = (): void => set({ busy: `Terminando de cortar o vídeo do seu rosto... ${Math.floor((usePreparo.getState().andando[CHAVE]?.fracao ?? 0) * 100)}%` })
  dizer()
  const relogio = setInterval(dizer, 500)
  try {
    await fazendo.pronto
  } finally {
    clearInterval(relogio)
    set({ busy: null })
  }
}
/** Um Pronto mais novo, ou outro projeto: o resultado do anterior nao entra mais. */
export function esquecerRostoPorTras(): void {
  pedido++
  fazendo = null
  mostrar(null)
}

function mostrar(fracao: number | null): void {
  usePreparo.setState(({ andando }) => {
    const { [CHAVE]: _fora, ...resto } = andando
    return { andando: fracao === null ? resto : { ...resto, [CHAVE]: { nome: 'o vídeo do seu rosto', fracao } } }
  })
}

export function avisarParados(parado: readonly [number, number][]): void {
  const pararam = parado.filter(([de, ate]) => ate - de > 0.15).length
  if (pararam > 0)
    avisar(
      `${pararam === 1 ? 'Um pedaço da sua fala foi regravado' : `${pararam} pedaços da sua fala foram regravados`} só com áudio: ali o seu rosto fica parado. Cubra com uma cena do anime.`,
      12000,
    )
}

export function cortarRostoPorTras(set: SetProjeto, get: GetProjeto, edicao: EdicaoDeAudio): void {
  esquecerRostoPorTras()
  const meu = pedido
  const parar = window.dangai.onProgressoDaEdicao((m) => {
    if (meu === pedido && get().edicaoDeAudio?.bruto !== edicao.bruto) esquecerRostoPorTras()
    const pct = /rosto.*?(\d+)%/.exec(m)?.[1]
    if (pct && meu === pedido) mostrar(Number(pct) / 100)
  })
  mostrar(0)
  const pronto = (async () => {
    const r = await assarRosto(get, edicao).catch((e: unknown) => ({ rosto: null, imagens: null, erro: e instanceof Error ? e.message : String(e) }))
    parar()
    // Trocou de projeto ou de gravacao no meio: este video nao e mais deste lugar.
    if (meu !== pedido || get().edicaoDeAudio?.bruto !== edicao.bruto) return
    mostrar(null)
    fazendo = null
    if (r.erro) {
      set({ error: `Não deu para cortar o vídeo do seu rosto: ${r.erro} Volte na etapa de Áudio e clique em Pronto de novo.` })
      return
    }
    if (!r.rosto) return
    semPassoDeDesfazer(() => set({ rosto: r.rosto, ...(r.imagens ? { images: r.imagens } : {}), projectDirty: true }))
    avisarParados(r.rosto.parado)
  })()
  fazendo = { bruto: edicao.bruto, pronto }
}
