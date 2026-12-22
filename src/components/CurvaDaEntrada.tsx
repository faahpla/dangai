import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Download, Pencil, Plus, Trash2, Upload, X } from 'lucide-react'
import { useProject } from '@/store/project'
import { removerCurvaDeEntrada, salvarCurvaDeEntrada } from '@/store/estilo-legenda'
import { CURVA_DA_ENTRADA_PADRAO, VIDEO_FPS, alcasDaEntrada, curvaDaEntradaSchema, escalaDaEntrada, type CurvaDaEntrada } from '@shared/contract'
import { comIma, PONTOS_MAX, porPontoNaLinha } from '@shared/curva-da-entrada'
import { Segmentos, ValorDigitavel } from './painel'

/**
 * O EDITOR DE CURVA DA ENTRADA (2.30): o TAMANHO da legenda (de baixo para cima)
 * ao longo da entrada (da esquerda para a direita, em segundos).
 *
 * "Melhorar esse grafico pra um de curvas de verdade." O jeito e o do After
 * Effects e do CapCut:
 *
 *   - clicar NA LINHA cria um ponto ali sem mudar o desenho, e ja sai arrastando
 *   - o ponto escolhido mostra as alcas; puxar uma muda a curva (Alt quebra)
 *   - Delete apaga, as setas empurram, Shift anda so para cima e para baixo
 *   - perto de 100% ele gruda no tamanho normal
 *   - a bolinha corre pela linha no ritmo de verdade, junto da previa
 *
 * O primeiro ponto so sobe e desce (o tamanho com que ela aparece) e o ultimo e
 * fixo: toda entrada termina no tamanho normal.
 */

/** Quanto a previa fica parada entre uma entrada e outra. */
const DESCANSO_MS = 900

/** O andamento da entrada agora (0..1), igual no grafico e na previa: o relogio e um so. */
export function voltaDaEntrada(agora: number, frames: number): number {
  const entrada = (Math.max(frames, 1) / VIDEO_FPS) * 1000
  return Math.min(1, (agora % (entrada + DESCANSO_MS)) / entrada)
}

/** Formatos prontos, para partir de algum lugar. */
const PRONTAS: { nome: string; curva: CurvaDaEntrada }[] = [
  { nome: 'Padrão', curva: CURVA_DA_ENTRADA_PADRAO },
  {
    nome: 'Pop',
    curva: [
      { t: 0, v: 0.3 },
      { t: 0.35, v: 1.25 },
      { t: 0.65, v: 0.94 },
      { t: 1, v: 1 },
    ],
  },
  {
    nome: 'Repique duplo',
    curva: [
      { t: 0, v: 0.5 },
      { t: 0.25, v: 1.18 },
      { t: 0.45, v: 0.9 },
      { t: 0.65, v: 1.06 },
      { t: 0.82, v: 0.98 },
      { t: 1, v: 1 },
    ],
  },
  /*
   * EASY EASE, o do After Effects: dois pontos com as alcas DEITADAS a um
   * terco -- sai parado, acelera no meio e pousa parado, sem passar do tamanho.
   */
  {
    nome: 'Easy Ease',
    curva: [
      { t: 0, v: 0.6, sai: { dt: 1 / 3, dv: 0 } },
      { t: 1, v: 1, ent: { dt: -1 / 3, dv: 0 } },
    ],
  },
  {
    nome: 'Easy Ease do zero',
    curva: [
      { t: 0, v: 0, sai: { dt: 1 / 3, dv: 0 } },
      { t: 1, v: 1, ent: { dt: -1 / 3, dv: 0 } },
    ],
  },
  /* Chega grande e bate no lugar, como um carimbo. */
  {
    nome: 'Carimbo',
    curva: [
      { t: 0, v: 1.5, sai: { dt: 0.2, dv: 0 } },
      { t: 0.55, v: 0.94 },
      { t: 1, v: 1 },
    ],
  },
  {
    nome: 'Suave',
    curva: [
      { t: 0, v: 0.8 },
      { t: 0.6, v: 1.02 },
      { t: 1, v: 1 },
    ],
  },
]

/*
 * AS PRONTAS QUE ELE ESCONDEU: "me da a possibilidade de deletar os presets
 * padrao que eu nao quiser". Ficam escondidas nesta maquina (localStorage); o
 * "restaurar" traz todas de volta.
 */
const CHAVE_OCULTAS = 'dangai.curvasProntasOcultas'
function lerOcultas(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(CHAVE_OCULTAS) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}
function gravarOcultas(lista: string[]): void {
  try {
    localStorage.setItem(CHAVE_OCULTAS, JSON.stringify(lista))
  } catch {
    /* vale so nesta sessao */
  }
}

/*
 * EXPORTAR E IMPORTAR CURVAS: "deixa exportar um preset, e que outra pessoa
 * possa importar o mesmo". Um arquivo .dangai-curva e um JSON pequeno; o import
 * confere tudo pelo schema antes de guardar, e nome repetido ganha um numero.
 */
const TIPO_DO_ARQUIVO = 'dangai.curva-da-entrada'

async function exportarCurva(nome: string, curva: CurvaDaEntrada): Promise<void> {
  const conteudo = JSON.stringify({ tipo: TIPO_DO_ARQUIVO, versao: 1, nome, curva }, null, 2)
  await window.dangai.exportarTexto({
    titulo: 'Exportar curva da entrada',
    nome,
    extensao: 'dangai-curva',
    descricao: 'Curva da entrada do Dangai',
    conteudo,
  })
}

async function importarCurva(): Promise<string | null> {
  const r = await window.dangai.importarTexto({
    titulo: 'Importar curva da entrada',
    extensoes: ['dangai-curva'],
    descricao: 'Curva da entrada do Dangai',
  })
  if (!r.ok) return r.error
  if (!r.value) return null
  let dados: unknown
  try {
    dados = JSON.parse(r.value.conteudo)
  } catch {
    return 'Esse arquivo não é uma curva do Dangai.'
  }
  const bruto = dados as { tipo?: unknown; nome?: unknown; curva?: unknown }
  const curva = curvaDaEntradaSchema.safeParse(bruto?.curva)
  if (bruto?.tipo !== TIPO_DO_ARQUIVO || !curva.success) return 'Esse arquivo não é uma curva do Dangai.'
  const base = (typeof bruto.nome === 'string' && bruto.nome.trim() ? bruto.nome.trim() : r.value.nome).slice(0, 26)
  const usados = new Set(useProject.getState().curvasDeEntrada.map((c) => c.nome))
  let nome = base
  for (let n = 2; usados.has(nome); n++) nome = `${base} (${n})`
  salvarCurvaDeEntrada(nome, curva.data)
  return `"${nome}" importada.`
}

const MARGEM = { esq: 38, dir: 14, cima: 12, baixo: 20 }
const arred = (v: number): number => Math.round(v * 1000) / 1000
const segundos = (v: number): string => `${v.toFixed(2).replace('.', ',')}s`

type Pega = { i: number; qual: 'ponto' | 'ent' | 'sai'; de: { t: number; v: number } }

export function CurvaDaEntradaEditor({
  curva,
  frames,
  onChange,
}: {
  curva: CurvaDaEntrada
  /** Quanto a entrada dura, em quadros: o eixo do tempo mostra segundos de verdade. */
  frames: number
  onChange: (curva: CurvaDaEntrada) => void
}) {
  const caixa = useRef<HTMLDivElement | null>(null)
  const svg = useRef<SVGSVGElement | null>(null)
  const bolinha = useRef<SVGCircleElement | null>(null)
  const [tamanho, setTamanho] = useState({ w: 420, h: 210 })
  const [escolhido, setEscolhido] = useState<number | null>(null)
  const [pega, setPega] = useState<Pega | null>(null)
  const [naLinha, setNaLinha] = useState<number | null>(null)
  /*
   * DESENHAR A MAO: "deixa eu desenhar uma propria". Ligado, arrastar no
   * grafico risca a curva; ao soltar, o risco vira pontos editaveis.
   */
  const [desenhando, setDesenhando] = useState(false)
  const [risco, setRisco] = useState<{ t: number; v: number }[] | null>(null)

  // O grafico enche o lugar que tem: a conta e em px da tela, e nada estica torto.
  useLayoutEffect(() => {
    const el = caixa.current
    if (!el) return
    const medir = (): void => setTamanho({ w: Math.max(200, el.clientWidth), h: Math.max(120, el.clientHeight) })
    medir()
    const olho = new ResizeObserver(medir)
    olho.observe(el)
    return () => olho.disconnect()
  }, [])

  const pontos = [...curva].sort((a, b) => a.t - b.t)
  const ultimo = pontos.length - 1
  const alcas = alcasDaEntrada(pontos)
  const sel = escolhido !== null && escolhido <= ultimo ? escolhido : null
  const vMax = pontos.some((p) => p.v > 1.55) ? 2 : 1.6

  const { w, h } = tamanho
  const larg = w - MARGEM.esq - MARGEM.dir
  const alt = h - MARGEM.cima - MARGEM.baixo
  const xDe = (t: number): number => MARGEM.esq + t * larg
  const yDe = (v: number): number => MARGEM.cima + (1 - v / vMax) * alt
  const noGrafico = (e: { clientX: number; clientY: number }): { t: number; v: number } => {
    const r = svg.current!.getBoundingClientRect()
    const t = (((e.clientX - r.left) / r.width) * w - MARGEM.esq) / larg
    const v = (1 - (((e.clientY - r.top) / r.height) * h - MARGEM.cima) / alt) * vMax
    return { t: Math.min(Math.max(t, 0), 1), v: Math.min(Math.max(v, 0), vMax) }
  }

  // A bolinha anda sem passar pelo React: 60 vezes por segundo so para ela.
  const aoVivo = useRef({ pontos, xDe, yDe, frames })
  aoVivo.current = { pontos, xDe, yDe, frames }
  useEffect(() => {
    let quadro = 0
    const andar = (): void => {
      const { pontos: p, xDe: x, yDe: y, frames: f } = aoVivo.current
      const t = voltaDaEntrada(performance.now(), f)
      bolinha.current?.setAttribute('cx', String(x(t)))
      bolinha.current?.setAttribute('cy', String(y(escalaDaEntrada(p, t))))
      quadro = requestAnimationFrame(andar)
    }
    quadro = requestAnimationFrame(andar)
    return () => cancelAnimationFrame(quadro)
  }, [])

  const mover = (i: number, alvo: { t: number; v: number }): void => {
    if (i === ultimo) return // o fim e fixo: a alca dele e que anda
    const novos = pontos.map((p) => ({ ...p }))
    // O ponto nao atravessa os vizinhos: a ordem no tempo e a da curva.
    const t = i === 0 ? 0 : Math.min(Math.max(alvo.t, pontos[i - 1]!.t + 0.02), pontos[i + 1]!.t - 0.02)
    novos[i] = { ...novos[i]!, t: arred(t), v: arred(Math.min(Math.max(alvo.v, 0), vMax)) }
    onChange(novos)
  }

  /** Puxa uma alca ate o ponteiro; a do outro lado gira junto, salvo com Alt. */
  const puxarAlca = (i: number, qual: 'ent' | 'sai', alvo: { t: number; v: number }, livre: boolean): void => {
    const p = pontos[i]!
    const bruto = alvo.t - p.t
    const nova = { dt: arred(qual === 'sai' ? Math.max(bruto, 0.005) : Math.min(bruto, -0.005)), dv: arred(alvo.v - p.v) }
    const outra: 'ent' | 'sai' = qual === 'sai' ? 'ent' : 'sai'
    const temOutra = qual === 'sai' ? i > 0 : i < ultimo
    const ponto = { ...p, [qual]: nova }
    if (temOutra) {
      const efetiva = alcas[i]![outra]
      if (livre) {
        ponto[outra] = { dt: arred(efetiva.dt), dv: arred(efetiva.dv) }
      } else {
        // Alinhada: a mesma reta na TELA, sentido contrario, com o comprimento dela.
        const sx = larg
        const sy = alt / vMax
        const comp = Math.hypot(efetiva.dt * sx, efetiva.dv * sy)
        const dir = Math.hypot(nova.dt * sx, nova.dv * sy) || 1
        ponto[outra] = { dt: arred((-nova.dt * comp) / dir), dv: arred((-nova.dv * comp) / dir) }
      }
    }
    onChange(pontos.map((q, k) => (k === i ? ponto : q)))
  }

  const formaDe = (i: number): 'suave' | 'auto' | 'reta' | null => {
    const p = pontos[i]!
    if (!p.ent && !p.sai) return 'auto'
    const deitada = (a?: { dv: number }): boolean => !a || Math.abs(a.dv) < 0.002
    return deitada(p.ent) && deitada(p.sai) ? 'suave' : null
  }
  const formaDoPonto = (i: number, forma: 'suave' | 'auto' | 'reta'): void => {
    const { ent: _e, sai: _s, ...p } = pontos[i]!
    const antes = i > 0 ? pontos[i - 1]! : null
    const depois = i < ultimo ? pontos[i + 1]! : null
    const novo: CurvaDaEntrada[number] = p
    if (forma !== 'auto') {
      const inclina = forma === 'reta' ? 1 : 0
      if (antes) novo.ent = { dt: arred(-(p.t - antes.t) / 3), dv: arred((inclina * (antes.v - p.v)) / 3) }
      if (depois) novo.sai = { dt: arred((depois.t - p.t) / 3), dv: arred((inclina * (depois.v - p.v)) / 3) }
    }
    onChange(pontos.map((q, k) => (k === i ? novo : q)))
  }
  const podeApagar = (i: number | null): i is number => i !== null && i > 0 && i < ultimo && pontos.length > 2
  const apagar = (i: number): void => {
    onChange(pontos.filter((_, k) => k !== i))
    setEscolhido(null)
  }

  const caminho = Array.from({ length: 121 }, (_, k) => {
    const t = k / 120
    return `${k === 0 ? 'M' : 'L'}${xDe(t).toFixed(1)},${yDe(escalaDaEntrada(pontos, t)).toFixed(1)}`
  }).join(' ')
  const niveis = vMax === 2 ? [0, 0.5, 1, 1.5, 2] : [0, 0.5, 1, 1.5]
  const duracao = frames / VIDEO_FPS
  /** O que o rotulo flutuante diz: o ponto na mao, ou o lugar da linha embaixo do mouse. */
  const rotulo =
    pega !== null && pega.qual === 'ponto' && pontos[pega.i]
      ? { t: pontos[pega.i]!.t, v: pontos[pega.i]!.v }
      : naLinha !== null
        ? { t: naLinha, v: escalaDaEntrada(pontos, naLinha) }
        : null

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-1.5">
      <div ref={caixa} className="relative min-h-[150px] flex-1">
        <svg
          ref={svg}
          viewBox={`0 0 ${w} ${h}`}
          tabIndex={0}
          aria-label="Curva da entrada da legenda"
          className={[
            'absolute inset-0 h-full w-full touch-none select-none rounded-sm bg-bg outline-none ring-1 ring-inset',
            desenhando ? 'cursor-crosshair ring-accent' : 'ring-line focus-visible:ring-line-strong',
          ].join(' ')}
          onPointerDown={(e) => {
            svg.current?.focus({ preventScroll: true })
            if (!desenhando) {
              if (e.target === svg.current) setEscolhido(null)
              return
            }
            svg.current?.setPointerCapture(e.pointerId)
            setRisco([noGrafico(e)])
          }}
          onPointerMove={(e) => {
            if (desenhando) {
              if (!risco) return
              const p = noGrafico(e)
              // So anda para a frente no tempo: a curva e uma funcao do tempo.
              if (p.t > risco.at(-1)!.t) setRisco([...risco, p])
              return
            }
            if (!pega) return
            const p = noGrafico(e)
            if (pega.qual === 'ponto') mover(pega.i, { t: e.shiftKey ? pega.de.t : p.t, v: comIma(p.v) })
            else puxarAlca(pega.i, pega.qual, p, e.altKey)
          }}
          onPointerUp={() => {
            setPega(null)
            if (desenhando && risco && risco.length > 2) {
              // As pontas sao fixas: o risco que encosta nelas sai, senao sobram dois pontos no mesmo instante.
              const miolo = risco.filter((p) => p.t > 0.03 && p.t < 0.97)
              onChange(simplificar([{ t: 0, v: risco[0]!.v }, ...miolo, { t: 1, v: 1 }]))
              setDesenhando(false)
              setEscolhido(null)
            }
            setRisco(null)
          }}
          onPointerCancel={() => {
            setPega(null)
            setRisco(null)
          }}
          onKeyDown={(e) => {
            // Com o grafico na mao, o Delete apaga o ponto -- e nunca o bloco da linha do tempo.
            const passo = e.shiftKey ? 0.05 : 0.01
            const anda: Record<string, [number, number]> = { ArrowUp: [0, passo], ArrowDown: [0, -passo], ArrowLeft: [-passo, 0], ArrowRight: [passo, 0] }
            const seta = anda[e.key]
            if (e.key === 'Delete' || e.key === 'Backspace') {
              if (podeApagar(sel)) apagar(sel)
            } else if (seta && sel !== null) {
              mover(sel, { t: pontos[sel]!.t + seta[0], v: pontos[sel]!.v + seta[1] })
            } else if (e.key === 'Escape' && (sel !== null || desenhando)) {
              setEscolhido(null)
              setDesenhando(false)
            } else return
            e.preventDefault()
            e.stopPropagation()
          }}
        >
          {/* A grade: o tamanho em %, o tempo em segundos. A linha de 100% e o tamanho normal. */}
          {niveis.map((v) => (
            <g key={v}>
              <line x1={MARGEM.esq} x2={w - MARGEM.dir} y1={yDe(v)} y2={yDe(v)} stroke={v === 1 ? 'rgb(255 255 255 / 0.32)' : 'rgb(255 255 255 / 0.07)'} strokeDasharray={v === 1 ? '4 4' : undefined} />
              <text x={MARGEM.esq - 7} y={yDe(v) + 3} textAnchor="end" className={['tnum text-[9px]', v === 1 ? 'fill-ink-2' : 'fill-ink-3'].join(' ')}>
                {Math.round(v * 100)}%
              </text>
            </g>
          ))}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => (
            <g key={t}>
              <line x1={xDe(t)} x2={xDe(t)} y1={MARGEM.cima} y2={h - MARGEM.baixo} stroke="rgb(255 255 255 / 0.07)" />
              <text x={xDe(t)} y={h - 6} textAnchor={t === 0 ? 'start' : t === 1 ? 'end' : 'middle'} className="tnum fill-ink-3 text-[9px]">
                {segundos(t * duracao)}
              </text>
            </g>
          ))}

          {risco ? (
            <path
              d={risco.map((p, k) => `${k === 0 ? 'M' : 'L'}${xDe(p.t).toFixed(1)},${yDe(p.v).toFixed(1)}`).join(' ')}
              fill="none"
              className="stroke-ink"
              strokeWidth={2}
            />
          ) : (
            <>
              <path d={`${caminho} L${xDe(1)},${yDe(0)} L${xDe(0)},${yDe(0)} Z`} className="fill-accent/[0.07]" pointerEvents="none" />
              <path d={caminho} fill="none" className="stroke-accent" strokeWidth={2} strokeLinejoin="round" pointerEvents="none" />
              {/* A linha larga e invisivel: e ela que se clica para por um ponto. */}
              <path
                d={caminho}
                data-linha-da-curva
                fill="none"
                stroke="transparent"
                strokeWidth={16}
                style={desenhando ? { pointerEvents: 'none' } : undefined}
                className={pontos.length < PONTOS_MAX ? 'cursor-copy' : undefined}
                onPointerMove={(e) => setNaLinha(pega ? null : noGrafico(e).t)}
                onPointerLeave={() => setNaLinha(null)}
                onPointerDown={(e) => {
                  const novo = porPontoNaLinha(pontos, noGrafico(e).t)
                  setNaLinha(null)
                  if (!novo) return
                  svg.current?.setPointerCapture(e.pointerId)
                  onChange(novo.curva)
                  setEscolhido(novo.indice)
                  const p = novo.curva[novo.indice]!
                  setPega({ i: novo.indice, qual: 'ponto', de: { t: p.t, v: p.v } })
                }}
              />
            </>
          )}

          <circle ref={bolinha} r={3} className="fill-ink" opacity={risco ? 0 : 0.85} pointerEvents="none" />

          {/* As alcas do ponto escolhido. */}
          {sel !== null &&
            !desenhando &&
            (['ent', 'sai'] as const).map((qual) => {
              if ((qual === 'ent' && sel === 0) || (qual === 'sai' && sel === ultimo)) return null
              const p = pontos[sel]!
              const a = alcas[sel]![qual]
              const x = xDe(p.t + a.dt)
              const y = Math.min(Math.max(yDe(p.v + a.dv), 5), h - 5)
              return (
                <g key={qual}>
                  <line x1={xDe(p.t)} y1={yDe(p.v)} x2={x} y2={y} stroke="#f6a23c" strokeWidth={1.25} pointerEvents="none" />
                  <circle cx={x} cy={y} r={4} fill="#17171a" stroke="#f6a23c" strokeWidth={1.75} pointerEvents="none" />
                  <circle
                    cx={x}
                    cy={y}
                    r={10}
                    fill="transparent"
                    data-alca={qual}
                    className="cursor-move"
                    onPointerDown={(e) => {
                      e.stopPropagation()
                      svg.current?.setPointerCapture(e.pointerId)
                      setPega({ i: sel, qual, de: { t: p.t, v: p.v } })
                    }}
                  >
                    <title>Puxe para mudar a curva. Alt solta esta alça da outra.</title>
                  </circle>
                </g>
              )
            })}

          {pontos.map((p, i) => (
            <g key={i}>
              <rect
                x={xDe(p.t) - 4.5}
                y={yDe(p.v) - 4.5}
                width={9}
                height={9}
                rx={2}
                transform={`rotate(45 ${xDe(p.t)} ${yDe(p.v)})`}
                className={i === sel ? 'fill-[#f6a23c]' : i === ultimo ? 'fill-ink-3' : 'fill-ink'}
                stroke="#0a0a0b"
                strokeWidth={1.5}
                pointerEvents="none"
              />
              <circle
                cx={xDe(p.t)}
                cy={yDe(p.v)}
                r={11}
                fill="transparent"
                data-ponto={i}
                // Desenhando, os pontos nao pegam o clique: o risco comeca onde ele clicar.
                style={desenhando ? { pointerEvents: 'none' } : undefined}
                className={i === ultimo ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'}
                onPointerDown={(e) => {
                  e.stopPropagation()
                  svg.current?.focus({ preventScroll: true })
                  setEscolhido(i)
                  if (i === ultimo) return
                  svg.current?.setPointerCapture(e.pointerId)
                  setPega({ i, qual: 'ponto', de: { t: p.t, v: p.v } })
                }}
                onDoubleClick={(e) => {
                  e.stopPropagation()
                  if (podeApagar(i)) apagar(i)
                }}
              />
            </g>
          ))}

          {rotulo && !desenhando && (
            <g pointerEvents="none" transform={`translate(${Math.min(Math.max(xDe(rotulo.t), MARGEM.esq + 44), w - 58)} ${Math.max(yDe(rotulo.v) - 26, 4)})`}>
              <rect x={-44} y={0} width={88} height={16} rx={4} fill="#26262b" />
              <text x={0} y={11.5} textAnchor="middle" className="tnum fill-ink text-[10px]">
                {Math.round(rotulo.v * 100)}% · {segundos(rotulo.t * duracao)}
              </text>
            </g>
          )}
        </svg>
      </div>

      {/* A linha de baixo tem sempre a mesma altura: escolher um ponto nao empurra nada. */}
      <div className="flex h-7 shrink-0 items-center gap-2 text-[11px] text-ink-3">
        {sel !== null && !desenhando ? (
          <>
            <div className="flex w-[210px] shrink-0">
              <Segmentos
                opcoes={[
                  { valor: 'suave' as const, rotulo: 'Suave', title: 'Chega e sai devagar deste ponto (easy ease)' },
                  { valor: 'auto' as const, rotulo: 'Automático', title: 'O Dangai arredonda sozinho' },
                  { valor: 'reta' as const, rotulo: 'Reta', title: 'Chega e sai em linha reta' },
                ]}
                ativo={(f) => formaDe(sel) === f}
                onChange={(f) => formaDoPonto(sel, f)}
              />
            </div>
            {sel !== ultimo && (
              <ValorDigitavel
                texto={`${Math.round(pontos[sel]!.v * 100)}%`}
                numero={pontos[sel]!.v * 100}
                aplicar={(n) => mover(sel, { t: pontos[sel]!.t, v: n / 100 })}
                className="w-11 text-[11px] text-ink-2"
              />
            )}
            <span className="tnum">{segundos(pontos[sel]!.t * duracao)}</span>
            {podeApagar(sel) && (
              <button type="button" onClick={() => apagar(sel)} title="Apagar este ponto (Delete, ou dois cliques nele)" aria-label="Apagar o ponto" className="ml-auto grid size-7 place-items-center rounded-sm hover:bg-white/[0.05] hover:text-danger">
                <Trash2 size={13} strokeWidth={1.5} />
              </button>
            )}
          </>
        ) : (
          <>
            <span className="min-w-0 truncate">
              {desenhando ? 'Risque a curva no gráfico, da esquerda para a direita.' : 'Clique na linha para criar um ponto e arraste.'}
            </span>
            <button
              type="button"
              onClick={() => {
                setDesenhando((v) => !v)
                setEscolhido(null)
              }}
              aria-pressed={desenhando}
              className={[
                'ml-auto flex h-7 shrink-0 items-center gap-1.5 rounded-sm px-2',
                desenhando ? 'bg-accent-dim text-ink' : 'text-ink-2 hover:bg-white/[0.05] hover:text-ink',
              ].join(' ')}
            >
              <Pencil size={12} strokeWidth={1.5} />
              {desenhando ? 'Cancelar' : 'Desenhar à mão'}
            </button>
          </>
        )}
      </div>
    </div>
  )
}

/** Uma curva em miniatura: o nome "Repique duplo" nao diz como ela e; o desenho diz. */
function Miniatura({ curva }: { curva: CurvaDaEntrada }) {
  const d = Array.from({ length: 33 }, (_, k) => {
    const t = k / 32
    return `${k === 0 ? 'M' : 'L'}${(4 + t * 52).toFixed(1)},${(28 - Math.min(escalaDaEntrada(curva, t), 1.6) * 15).toFixed(1)}`
  }).join(' ')
  return (
    <svg viewBox="0 0 60 32" className="h-6 w-full" aria-hidden>
      <line x1={4} x2={56} y1={13} y2={13} stroke="rgb(255 255 255 / 0.14)" strokeDasharray="2 3" />
      <path d={d} fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

const mesma = (a: CurvaDaEntrada, b: CurvaDaEntrada): boolean => JSON.stringify(a) === JSON.stringify(b)

/** As curvas prontas e as dele, em miniaturas. */
export function CurvasProntas({ curva, onChange }: { curva: CurvaDaEntrada; onChange: (curva: CurvaDaEntrada) => void }) {
  const guardadas = useProject((s) => s.curvasDeEntrada)
  const [ocultas, setOcultas] = useState<string[]>(lerOcultas)
  const [nomeando, setNomeando] = useState(false)
  const [nome, setNome] = useState('')
  const [recado, setRecado] = useState<string | null>(null)
  const salvar = (): void => {
    if (nome.trim()) salvarCurvaDeEntrada(nome, curva)
    setNomeando(false)
    setNome('')
  }
  const mudarOcultas = (lista: string[]): void => {
    setOcultas(lista)
    gravarOcultas(lista)
  }

  const cartao = (c: { nome: string; curva: CurvaDaEntrada }, dele: boolean) => {
    const ativa = mesma(c.curva, curva)
    return (
      <div key={`${dele ? 'dele' : 'pronta'}-${c.nome}`} className="group/curva relative">
        <button
          type="button"
          onClick={() => onChange(c.curva)}
          aria-pressed={ativa}
          title={c.nome}
          className={[
            'flex w-full flex-col items-center gap-0.5 rounded-sm px-1 pt-1 pb-1.5 transition-colors',
            ativa ? 'bg-accent-dim text-accent ring-1 ring-inset ring-accent' : 'bg-elevated text-ink-3 hover:text-ink-2',
          ].join(' ')}
        >
          <Miniatura curva={c.curva} />
          <span className={['line-clamp-2 w-full text-center text-[10px] leading-[1.1]', ativa ? 'text-ink' : 'text-ink-2'].join(' ')}>{c.nome}</span>
        </button>
        <span className="absolute right-0.5 top-0.5 hidden gap-0.5 rounded-[4px] bg-black/70 group-hover/curva:flex">
          {dele && (
            <button type="button" onClick={() => void exportarCurva(c.nome, c.curva)} aria-label={`Exportar a curva ${c.nome}`} title="Exportar para um arquivo (para mandar para outra pessoa)" className="grid size-4 place-items-center text-ink-2 hover:text-ink">
              <Upload size={9} strokeWidth={2} />
            </button>
          )}
          <button
            type="button"
            onClick={() => (dele ? removerCurvaDeEntrada(c.nome) : mudarOcultas([...ocultas, c.nome]))}
            aria-label={`${dele ? 'Apagar' : 'Esconder'} a curva ${c.nome}`}
            title={dele ? 'Apagar' : 'Esconder esta pronta'}
            className="grid size-4 place-items-center text-ink-2 hover:text-danger"
          >
            <X size={10} strokeWidth={2} />
          </button>
        </span>
      </div>
    )
  }

  const acao = 'grid size-6 place-items-center rounded-sm text-ink-3 hover:bg-white/[0.05] hover:text-ink'
  return (
    <div className="flex min-h-0 flex-col gap-1.5">
      <div className="flex items-center">
        <span className="flex-1 text-[11px] text-ink-3">Curvas prontas</span>
        <button type="button" onClick={() => setNomeando(true)} aria-label="Salvar esta curva" title="Salvar a curva do gráfico com um nome" className={acao}>
          <Plus size={13} strokeWidth={1.75} />
        </button>
        <button type="button" onClick={() => void importarCurva().then(setRecado)} aria-label="Importar uma curva" title="Importar uma curva que alguém exportou (.dangai-curva)" className={acao}>
          <Download size={12} strokeWidth={1.75} />
        </button>
        <button type="button" onClick={() => void exportarCurva('curva', curva)} aria-label="Exportar a curva" title="Exportar a curva que está no gráfico agora" className={acao}>
          <Upload size={12} strokeWidth={1.75} />
        </button>
      </div>
      {nomeando && (
        <input
          autoFocus
          value={nome}
          maxLength={30}
          placeholder="Nome da curva"
          onChange={(e) => setNome(e.target.value)}
          onKeyDown={(e) => {
            e.stopPropagation()
            if (e.key === 'Enter') salvar()
            if (e.key === 'Escape') setNomeando(false)
          }}
          onBlur={salvar}
          className="w-full rounded-sm border border-accent bg-elevated px-2 py-1 text-[11px] text-ink focus:outline-none"
        />
      )}
      <div className="grid grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-1">
        {guardadas.map((g) => cartao(g, true))}
        {PRONTAS.filter((p) => !ocultas.includes(p.nome)).map((p) => cartao(p, false))}
      </div>
      {ocultas.length > 0 && (
        <button type="button" onClick={() => mudarOcultas([])} className="self-start text-[10px] text-ink-3 underline decoration-dotted underline-offset-2 hover:text-ink">
          Trazer de volta as {ocultas.length} escondidas
        </button>
      )}
      {recado && <span className="text-[10px] text-accent">{recado}</span>}
    </div>
  )
}

/**
 * O risco a mao vira no maximo dez pontos (Ramer-Douglas-Peucker): fica so o
 * que muda a forma -- os picos, os vales, as viradas --, e o resto e reta.
 */
function simplificar(pts: { t: number; v: number }[]): CurvaDaEntrada {
  const rdp = (lista: { t: number; v: number }[], eps: number): { t: number; v: number }[] => {
    if (lista.length < 3) return lista
    const a = lista[0]!
    const b = lista.at(-1)!
    let maior = 0
    let idx = 0
    for (let i = 1; i < lista.length - 1; i++) {
      const p = lista[i]!
      // A distancia vertical ate a reta a-b, no instante do ponto.
      const f = (p.t - a.t) / Math.max(b.t - a.t, 1e-9)
      const d = Math.abs(p.v - (a.v + (b.v - a.v) * f))
      if (d > maior) {
        maior = d
        idx = i
      }
    }
    if (maior <= eps) return [a, b]
    return [...rdp(lista.slice(0, idx + 1), eps).slice(0, -1), ...rdp(lista.slice(idx), eps)]
  }
  let eps = 0.01
  let r = rdp(pts, eps)
  while (r.length > 10) {
    eps *= 1.5
    r = rdp(pts, eps)
  }
  // Pontos colados demais no tempo viram um so: o grafico nao os separa, e o
  // arraste de um levaria o outro junto.
  const espacados = r.filter((p, i) => i === 0 || i === r.length - 1 || (p.t - r[i - 1]!.t >= 0.03 && r.at(-1)!.t - p.t >= 0.03))
  return espacados.map((p) => ({
    t: Math.round(p.t * 1000) / 1000,
    v: Math.round(Math.min(Math.max(p.v, 0), 2) * 1000) / 1000,
  }))
}
