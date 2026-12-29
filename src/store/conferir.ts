import { useMemo } from 'react'
import { create } from 'zustand'
import { cenasParaOlhar, cenasRepetidas, conferirQuadros, conferirSincronia, conferirSons, type CenaParaOlhar, type QuadroVisto } from '@shared/conferir'
import { duracaoDoTrecho, medidasDo } from '@shared/contract'
import { EFEITO_ATE_SEC, encaixarNoCorte, volumeQueNaoCobreAVoz } from '@shared/encaixar-som'
import type { Aviso, AvisoTipo } from '@shared/preflight'
import { relogio } from '@shared/quadro'
import { medidaPronta, medir, useMedidas } from './medida-do-som'
import { useMedidor } from './medidor'
import { useProject } from './project'
import { regravar, useDesenhos } from './desenhos'

/**
 * O CONFERIR (2.30). Os quadros sao olhados quando ele ABRE a lista; os avisos
 * saem deles na hora, entao arrumar uma cena apaga o aviso dela sem olhar de novo.
 */
interface Estado {
  olhando: boolean
  /** O projeto (pela narracao) que ele mandou conferir: outro projeto comeca quieto. */
  olhou: string | null
  vistos: Record<string, QuadroVisto | null>
}
export const useConferir = create<Estado>(() => ({ olhando: false, olhou: null, vistos: {} }))

const chave = (c: Pick<CenaParaOlhar, 'path' | 'instante'>): string => `${c.path.toLowerCase()}|${c.instante.toFixed(1)}`
const LOTE = 24

function aOlhar(): CenaParaOlhar[] {
  const { plan, images, rosto } = useProject.getState()
  return plan ? cenasParaOlhar(plan.scenes, images, rosto?.capa ?? null) : []
}

export async function olharAsCenas(): Promise<void> {
  if (useConferir.getState().olhando) return
  const faltam = aOlhar().filter((c) => useConferir.getState().vistos[chave(c)] === undefined)
  for (const t of useProject.getState().trilhas) if (duracaoDoTrecho(t) <= EFEITO_ATE_SEC) void medir(t.path)
  useConferir.setState({ olhando: faltam.length > 0, olhou: useProject.getState().audio?.path ?? null })
  try {
    for (let i = 0; i < faltam.length; i += LOTE) {
      const lote = faltam.slice(i, i + LOTE)
      const r = await window.dangai.quadrosParaConferir(lote.map(({ path, instante, duracao }) => ({ path, instante, ...(duracao ? { duracao } : {}) })))
      const novos: Record<string, QuadroVisto | null> = {}
      lote.forEach((c, k) => (novos[chave(c)] = r.ok ? (r.value[k] ?? null) : null))
      useConferir.setState((s) => ({ vistos: { ...s.vistos, ...novos } }))
    }
  } finally {
    useConferir.setState({ olhando: false })
  }
}

/** Os avisos do Conferir, com o que ja foi olhado. */
export function useAvisosDoConferir(): Aviso[] {
  const plan = useProject((s) => s.plan)
  const images = useProject((s) => s.images)
  const capa = useProject((s) => s.rosto?.capa ?? null)
  const formato = useProject((s) => s.formato)
  const trilhas = useProject((s) => s.trilhas)
  const captions = useProject((s) => s.captions)
  const transcript = useProject((s) => s.transcript)
  const vistos = useConferir((s) => s.vistos)
  const narracao = useProject((s) => s.audio?.path ?? null)
  const olhou = useConferir((s) => s.olhou !== null && s.olhou === narracao)
  const medidas = useMedidas((s) => s.porArquivo)
  const medidor = useMedidor()
  const desenhos = useDesenhos((d) => d.usos)
  return useMemo(() => {
    if (!plan || !olhou) return []
    const m = medidasDo(formato)
    return [
      ...conferirQuadros(
        plan.scenes,
        images,
        m.width / m.height,
        cenasParaOlhar(plan.scenes, images, capa).map((c) => ({ cena: c.cena, visto: vistos[chave(c)] ?? null })),
      ),
      ...cenasRepetidas(plan.scenes, images, capa),
      ...conferirSons(
        // (2.31) O som da cena que fala nao cobre ninguem: a narracao esta parada ali, e ele ja saiu na altura certa.
        trilhas.filter((t) => duracaoDoTrecho(t) <= EFEITO_ATE_SEC && !images.some((i) => i.path === t.path)).map((t) => ({ ...t, medida: medidas[t.path] })),
        plan.scenes,
      ),
      ...conferirSincronia(plan.scenes, captions, transcript),
      ...Object.values(desenhos).flatMap((u): Aviso[] => (u.motivo ? [{ tipo: 'desenho-atrasado', texto: `${relogio(u.de)}: ${u.motivo}`, desenho: u.lugar, scene: 'cena' in u.lugar ? u.lugar.cena : Math.max(0, plan.scenes.findIndex((c) => u.de + 0.01 >= c.start && u.de + 0.01 < c.end)) }] : [])),
      ...(medidor?.avisos ?? []).map((a): Aviso => ({ tipo: 'ritmo', texto: `${relogio(a.de)}: ${a.texto}`, scene: Math.max(0, plan.scenes.findIndex((c) => a.de + 0.01 >= c.start && a.de + 0.01 < c.end)) })),
    ]
  }, [plan, images, capa, formato, trilhas, captions, transcript, vistos, olhou, medidas, medidor, desenhos])
}

/** Quais avisos tem conserto de um clique, e o que ele faz. */
export const CONSERTOS: Partial<Record<AvisoTipo, string>> = {
  'som-alto': 'Desce o volume para baixo da voz',
  'som-fora-do-corte': 'Põe a batida do som no corte',
  'desenho-atrasado': 'Grava o desenho de novo, com os tempos de agora. Ctrl+Z volta.',
  'fora-da-fala': 'Leva blocos, legendas e sons para o começo da fala. Ctrl+Z desfaz.',
}

/** O "Arrumar": poe o estalo no corte, desce para baixo da voz, ou sincroniza tudo com a fala. */
export function arrumar(aviso: Aviso): void {
  if (aviso.tipo === 'desenho-atrasado') {
    if (aviso.desenho) regravar(aviso.desenho).catch((e: unknown) => useProject.setState({ error: e instanceof Error ? e.message : String(e) }))
    return
  }
  if (aviso.tipo === 'fora-da-fala') {
    void useProject.getState().ressincronizarLegendas()
    return
  }
  const { trilhas, plan, moveTrilha, ajustarTrilha } = useProject.getState()
  const t = trilhas.find((x) => x.id === aviso.som)
  const m = t && medidaPronta(t.path)
  if (!t || !m) return
  if (aviso.tipo === 'som-alto') {
    const v = volumeQueNaoCobreAVoz(m.lufsMomentaneoMax, t.gainDb)
    if (v !== null) ajustarTrilha(t.id, { gainDb: v })
  } else if (aviso.tipo === 'som-fora-do-corte') {
    const lugar = encaixarNoCorte(t, m.ataqueSec, (plan?.scenes ?? []).slice(1).map((c) => c.start))
    if (lugar) moveTrilha(t.id, lugar.at)
  }
}
