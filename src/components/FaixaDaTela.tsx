import { useMemo, useRef, useState } from 'react'
import { Wand2 } from 'lucide-react'
import { instanteDaTroca, modoDoLugar, trechosDaTela, type Modo } from '@shared/dinamica'
import { NOMES_DOS_LUGARES, type LugarDoRosto } from '@shared/rosto'
import { dicaDoAtalho } from '@/store/atalhos'
import { useProject } from '@/store/project'
import { blocosDaTela } from '@/store/projeto/rosto'
import { Cabecalho, Linha } from './Faixas'
import { DesenhoDoLugar } from './LugaresDoRosto'

/**
 * (2.26) A TELA DO VIDEO NO TEMPO: "quero uma dinamica boa entre a minha
 * gravacao na tela inteira, momentos so com a cena do anime e momentos onde a
 * tela vai estar dividida". A faixa mostra o ritmo do video inteiro de uma
 * olhada; os tres botoes (1, 2, 3) trocam a tela dali em diante, tocando ou
 * parado.
 */
function useTrechos(): ReturnType<typeof trechosDaTela> {
  const plan = useProject((s) => s.plan)
  const images = useProject((s) => s.images)
  const rosto = useProject((s) => s.rosto)
  return useMemo(() => trechosDaTela(blocosDaTela({ plan, images, rosto })), [plan, images, rosto])
}

const NOME: Record<Modo, string> = { eu: 'Só eu', dividido: 'Dividida', anime: 'Só anime', janela: 'Janelinha' }
const COR: Record<Modo, string> = {
  eu: 'bg-accent/75 text-white',
  dividido: 'bg-accent/30 text-ink',
  anime: 'bg-white/[0.07] text-ink-2',
  janela: 'bg-accent/15 text-ink',
}
/** Listrado: ele pediu o anime, e falta escolher a cena. */
const LISTRAS = 'repeating-linear-gradient(135deg, rgba(255,255,255,0.16) 0 5px, transparent 5px 10px)'

export function FaixaDaTela({ largura, duration, timeAt, onAgulha }: { largura: number; duration: number; timeAt: (clientX: number) => number; onAgulha: (event: React.PointerEvent) => void }) {
  const temRosto = useProject((s) => s.rosto !== null)
  const deitado = useProject((s) => s.formato) === 'long'
  const parado = useProject((s) => s.render !== null)
  const trechos = useTrechos()
  const [puxando, setPuxando] = useState<{ i: number; t: number } | null>(null)
  const ultimo = useRef(0)
  if (!temRosto || trechos.length === 0) return null
  const p = (t: number): string => `${(t / duration) * 100}%`

  /** Puxar a divisa: um lado toma o espaco do outro. So grava ao soltar. */
  const puxar = (i: number) => (event: React.PointerEvent): void => {
    if (event.button !== 0 || parado) return
    event.preventDefault()
    event.stopPropagation()
    const antes = trechos[i - 1]!
    const este = trechos[i]!
    const s = useProject.getState()
    const cortes = s.plan?.scenes.map((c) => c.start).filter((c) => Math.abs(c - este.de) > 1e-3) ?? []
    const mover = (e: PointerEvent): void => {
      const cru = Math.min(este.ate, Math.max(antes.de, timeAt(e.clientX)))
      const t = e.altKey ? cru : Math.min(este.ate, Math.max(antes.de, instanteDaTroca(cru, cortes, s.transcript?.words ?? [])))
      ultimo.current = t
      setPuxando({ i, t })
    }
    const fim = (): void => {
      window.removeEventListener('pointermove', mover)
      window.removeEventListener('pointerup', fim)
      setPuxando(null)
      const t = ultimo.current
      const pedido = (x: typeof este): LugarDoRosto => (x.falta ? (useProject.getState().plan?.scenes[x.blocos[0]!]?.rosto ?? x.lugar) : x.lugar)
      if (t > este.de + 1e-3) s.pintarTela(este.de, t, pedido(antes))
      else if (t < este.de - 1e-3) s.pintarTela(t, este.de, pedido(este))
    }
    ultimo.current = este.de
    window.addEventListener('pointermove', mover)
    window.addEventListener('pointerup', fim)
  }

  return (
    <Linha largura={largura} altura={24} cabecalho={<Cabecalho nome="Tela" extra={<BotaoDeSugerir />} />}>
      <div className="absolute inset-0" onPointerDown={onAgulha} data-faixa-da-tela>
        {trechos.map((t, i) => {
          const modo = modoDoLugar(t.lugar)
          const px = ((t.ate - t.de) / duration) * largura
          return (
            <button
              key={`${i}-${t.lugar}`}
              type="button"
              data-tela={t.falta ? 'falta' : modo}
              onPointerDown={(e) => {
                if (e.button !== 0 || parado) return
                e.stopPropagation()
                const s = useProject.getState()
                s.selectScene(t.blocos[0]!)
                useProject.setState({ selecionados: t.blocos })
              }}
              onClick={() => t.falta && useProject.getState().openLibraryToReplace(t.blocos[0]!)}
              title={t.falta ? 'Aqui falta a cena do anime. Clique para escolher.' : `${NOMES_DOS_LUGARES[t.lugar].nome}, ${(t.ate - t.de).toFixed(1).replace('.', ',')} s. Clique escolhe estes blocos; puxe a borda para esticar.`}
              className={['absolute inset-y-[2px] flex items-center gap-1 overflow-hidden rounded-[4px] px-1 text-left transition-[filter] hover:brightness-125', COR[modo]].join(' ')}
              style={{ left: `calc(${p(t.de)} + 1px)`, width: `calc(${p(t.ate - t.de)} - 2px)`, backgroundImage: t.falta ? LISTRAS : undefined }}
            >
              {/* Rosa cheio ja e ele: o desenho, tambem rosa, sumiria ali. */}
              {px > 22 && modo !== 'eu' && <DesenhoDoLugar lugar={t.lugar} deitado={deitado} className="h-[15px] w-auto shrink-0" />}
              {px > 78 && <span className="truncate text-[10px] font-medium leading-none">{t.falta ? 'Escolher a cena' : NOME[modo]}</span>}
            </button>
          )
        })}
        {trechos.slice(1).map((t, n) => (
          <span
            key={n}
            data-divisa={n + 1}
            onPointerDown={puxar(n + 1)}
            className="absolute inset-y-0 z-10 w-[9px] -translate-x-1/2 cursor-col-resize"
            style={{ left: p(t.de) }}
          />
        ))}
        {puxando && <span className="pointer-events-none absolute -inset-y-1 z-20 w-[2px] -translate-x-1/2 rounded-full bg-ink" style={{ left: p(puxando.t) }} />}
      </div>
    </Linha>
  )
}

function BotaoDeSugerir() {
  return (
    <button
      type="button"
      onClick={() => useProject.getState().sugerirTela()}
      aria-label="Sugerir uma dinâmica"
      title="Sugerir: distribui você, a tela dividida e o anime pelos cortes que já existem. Ctrl+Z volta como estava."
      className="grid size-[18px] shrink-0 place-items-center rounded-[3px] border border-line text-ink-3 hover:text-ink"
    >
      <Wand2 size={10} strokeWidth={2} />
    </button>
  )
}

export const ALTURA_DA_MESA = 40
const BOTOES = [
  { modo: 'eu', lugar: 'cheio', acao: 'telaEu' },
  { modo: 'dividido', lugar: null, acao: 'telaDividida' },
  { modo: 'anime', lugar: 'nenhum', acao: 'telaAnime' },
] as const

/** Os tres botoes embaixo da previa: a tela que esta no ar acesa, e um clique troca dali em diante. */
export function MesaDaTela({ largura }: { largura: number }) {
  const deitado = useProject((s) => s.formato) === 'long'
  const parado = useProject((s) => s.render !== null)
  const trechos = useTrechos()
  // So o indice do trecho: a mesa nao se redesenha a cada quadro.
  const atual = useProject((s) => trechos.findIndex((t) => s.playhead >= t.de - 1e-3 && s.playhead < t.ate - 1e-3))
  const agora = trechos[atual < 0 ? trechos.length - 1 : atual]
  const divisao = agora && modoDoLugar(agora.lugar) === 'dividido' ? agora.lugar : (trechos.find((t) => modoDoLugar(t.lugar) === 'dividido')?.lugar ?? (deitado ? 'direita' : 'baixo'))
  return (
    <div className="mt-2 flex h-8 shrink-0 gap-1" style={{ width: Math.max(largura, 0) }} role="radiogroup" aria-label="O que aparece na tela, daqui em diante" data-mesa-da-tela>
      {BOTOES.map((b) => {
        const ligado = agora !== undefined && modoDoLugar(agora.lugar) === b.modo
        const tecla = dicaDoAtalho(b.acao)
        return (
          <button
            key={b.modo}
            type="button"
            role="radio"
            aria-checked={ligado}
            disabled={parado}
            data-modo={b.modo}
            onClick={() => useProject.getState().trocarATela(b.modo)}
            title={`${NOME[b.modo]}, da agulha até a próxima troca${tecla ? ` (${tecla})` : ''}. Funciona com o vídeo tocando.`}
            className={[
              'flex min-w-0 flex-1 items-center justify-center gap-1.5 rounded-sm border text-[12px] transition-colors duration-150 disabled:opacity-40',
              ligado ? 'border-accent bg-accent-dim text-ink' : 'border-line bg-elevated text-ink-2 hover:border-line-strong hover:text-ink',
            ].join(' ')}
          >
            <DesenhoDoLugar lugar={b.lugar ?? divisao} deitado={deitado} className="h-[18px] w-auto shrink-0" />
            {largura >= 250 && <span className="truncate">{NOME[b.modo]}</span>}
            {tecla && largura >= 330 && <span className="tnum rounded-[3px] bg-white/[0.07] px-1 text-[10px] leading-[15px] text-ink-3">{tecla}</span>}
          </button>
        )
      })}
    </div>
  )
}
