import { useEffect, useState } from 'react'
import {
  Bookmark, Camera, EllipsisVertical, Heart, MessageCircle, MessageSquareText, Music2, Plus, Repeat2, Search, Send, Share2, Smartphone, ThumbsDown, ThumbsUp,
} from 'lucide-react'
import { APPS, AREA_DO_APP, areaDe, debaixoDe, faixasCobertas, QUADRO_DO_APP, type AppDeVideo, type AreaEscolhida } from '@shared/area-do-app'
import { dicaDoAtalho } from '@/store/atalhos'
import { useAreaDoApp } from '@/store/layout'
import { useProject } from '@/store/project'

/**
 * (2.26) A AREA DO TIKTOK, DO REELS E DO SHORTS em cima da previa, como no
 * CapCut: a interface de cada um desenhada no lugar dela, para ver o video como
 * quem assiste ve. So na previa, nunca no arquivo.
 *
 * O desenho e uma interface generica (nomes e numeros de exemplo); os lugares
 * saem de shared/area-do-app.ts, os mesmos que os motion clean evitam.
 */
const { w: W, h: H } = QUADRO_DO_APP
const branco = { color: '#fff', strokeWidth: 1.9 } as const

/** Um botao da coluna: o desenho e o numero embaixo. */
function Botao({ x, y, icone: Icone, n, cheio = false }: { x: number; y: number; icone: typeof Heart; n?: string; cheio?: boolean }) {
  return (
    <g>
      <Icone x={x - 36} y={y - 36} width={72} height={72} {...branco} {...(cheio ? { fill: '#fff' } : {})} />
      {n && (
        <text x={x} y={y + 68} textAnchor="middle" fontSize={27} fontWeight={600} fill="#fff">
          {n}
        </text>
      )}
    </g>
  )
}

function Escrito({ x, y, t, tam = 32, peso = 400, o = 1, ancora = 'start' }: { x: number; y: number; t: string; tam?: number; peso?: number; o?: number; ancora?: 'start' | 'middle' | 'end' }) {
  return (
    <text x={x} y={y} fontSize={tam} fontWeight={peso} fill="#fff" opacity={o} textAnchor={ancora}>
      {t}
    </text>
  )
}

function TikTok() {
  const x = W - 78
  const pe = H - AREA_DO_APP.tiktok.base
  return (
    <>
      <Escrito x={W / 2 - 24} y={108} t="Seguindo" tam={36} peso={600} o={0.7} ancora="end" />
      <Escrito x={W / 2 + 24} y={108} t="Para você" tam={36} peso={700} />
      <rect x={W / 2 + 78} y={126} width={64} height={5} rx={2.5} fill="#fff" />
      <Search x={W - 104} y={68} width={54} height={54} {...branco} />
      <circle cx={x} cy={890} r={48} fill="#8a8f98" stroke="#fff" strokeWidth={4} />
      <circle cx={x} cy={940} r={21} fill="#fff" />
      <Plus x={x - 15} y={925} width={30} height={30} color="#111" strokeWidth={3} />
      <Botao x={x} y={1030} icone={Heart} n="12,4 mil" cheio />
      <Botao x={x} y={1160} icone={MessageCircle} n="318" cheio />
      <Botao x={x} y={1290} icone={Bookmark} n="1.024" cheio />
      <Botao x={x} y={1420} icone={Share2} n="542" />
      <circle cx={x} cy={H - 300} r={44} fill="#1c1d21" stroke="#fff" strokeOpacity={0.5} strokeWidth={10} />
      <Escrito x={36} y={pe + 70} t="seucanal" tam={38} peso={700} />
      <Escrito x={36} y={pe + 124} t="A descrição do vídeo fica aqui, com duas linhas" />
      <Escrito x={36} y={pe + 168} t="quando ela é comprida #anime #recap  mais" />
      <Music2 x={34} y={pe + 196} width={32} height={32} {...branco} />
      <Escrito x={78} y={pe + 224} t="som original — seucanal" tam={30} />
    </>
  )
}

function Reels() {
  const x = W - 72
  const pe = H - AREA_DO_APP.reels.base
  return (
    <>
      <Escrito x={40} y={122} t="Reels" tam={50} peso={700} />
      <Camera x={W - 106} y={76} width={60} height={60} {...branco} />
      <Botao x={x} y={1060} icone={Heart} n="12,4 mil" />
      <Botao x={x} y={1190} icone={MessageCircle} n="318" />
      <Botao x={x} y={1320} icone={Repeat2} n="96" />
      <Botao x={x} y={1450} icone={Send} n="542" />
      <EllipsisVertical x={x - 26} y={1530} width={52} height={52} {...branco} />
      <rect x={x - 32} y={pe + 40} width={64} height={64} rx={12} fill="#8a8f98" stroke="#fff" strokeWidth={3} />
      <circle cx={74} cy={pe + 70} r={36} fill="#8a8f98" />
      <Escrito x={128} y={pe + 82} t="seucanal" tam={36} peso={700} />
      <rect x={308} y={pe + 42} width={140} height={56} rx={14} fill="none" stroke="#fff" strokeWidth={2.5} />
      <Escrito x={378} y={pe + 81} t="Seguir" tam={30} peso={600} ancora="middle" />
      <Escrito x={38} y={pe + 156} t="A descrição do vídeo fica aqui..." />
      <Music2 x={36} y={pe + 188} width={30} height={30} {...branco} />
      <Escrito x={78} y={pe + 214} t="seucanal · Áudio original" tam={29} />
    </>
  )
}

function Shorts() {
  const x = W - 82
  const pe = H - AREA_DO_APP.shorts.base
  return (
    <>
      <Search x={W - 206} y={66} width={58} height={58} {...branco} />
      <EllipsisVertical x={W - 100} y={66} width={58} height={58} {...branco} />
      <Botao x={x} y={930} icone={ThumbsUp} n="12 mil" cheio />
      <Botao x={x} y={1060} icone={ThumbsDown} n="Não gostei" cheio />
      <Botao x={x} y={1190} icone={MessageSquareText} n="318" />
      <Botao x={x} y={1320} icone={Share2} n="Enviar" />
      <Botao x={x} y={1450} icone={Repeat2} n="Remix" />
      <rect x={x - 38} y={pe + 66} width={76} height={76} rx={12} fill="#8a8f98" stroke="#fff" strokeWidth={3} />
      <circle cx={74} cy={pe + 72} r={36} fill="#8a8f98" />
      <Escrito x={128} y={pe + 84} t="@seucanal" tam={35} peso={600} />
      <rect x={336} y={pe + 42} width={204} height={60} rx={30} fill="#fff" />
      <text x={438} y={pe + 82} fontSize={29} fontWeight={600} textAnchor="middle" fill="#111">
        Inscrever-se
      </text>
      <Escrito x={38} y={pe + 162} t="O título do vídeo fica aqui, em até" tam={34} />
      <Escrito x={38} y={pe + 206} t="duas linhas #shorts #anime" tam={34} />
    </>
  )
}

const DESENHO: Record<AppDeVideo, () => React.ReactNode> = { tiktok: TikTok, reels: Reels, shorts: Shorts }

/** A interface por cima do quadro. Sem mouse: nada que esta embaixo deixa de ser clicavel. */
export function AreaDoAppNaPrevia({ quadroRef }: { quadroRef: React.RefObject<HTMLDivElement | null> }) {
  const area = useAreaDoApp((s) => s.area)
  if (!area) return null
  const Desenho = area === 'todos' ? null : DESENHO[area]
  const a = areaDe(area)
  return (
    <div className="pointer-events-none absolute inset-0 z-10" data-area-do-app={area}>
      <svg viewBox={`0 0 ${W} ${H}`} className="absolute inset-0 h-full w-full" style={{ fontFamily: 'Inter, system-ui, sans-serif' }}>
        {faixasCobertas(area).map((f) => (
          <rect key={f.onde} x={f.r.x * W} y={f.r.y * H} width={f.r.w * W} height={f.r.h * H} fill="#000" opacity={Desenho ? 0.26 : 0.5} />
        ))}
        {Desenho ? (
          <g style={{ filter: 'drop-shadow(0 1px 5px rgba(0,0,0,0.55))' }}>
            <Desenho />
          </g>
        ) : (
          // Os tres juntos: so o contorno do que sobra livre em todos.
          <path
            d={`M40 ${a.topo} H${W - 40} V${a.botoesDe} H${W - a.botoes} V${H - a.base} H40 Z`}
            fill="none" stroke="#fff" strokeOpacity={0.75} strokeWidth={3} strokeDasharray="14 12"
          />
        )}
      </svg>
      <AvisoDaArea quadroRef={quadroRef} area={area} />
    </div>
  )
}

const NOME_DA_FAIXA = { topo: 'em cima', base: 'na descrição', botoes: 'nos botões' } as const

/**
 * O que entrou embaixo da interface neste quadro: mede as letras que estao na
 * tela de verdade (legenda, texto, motion), com o video parado.
 */
function AvisoDaArea({ quadroRef, area }: { quadroRef: React.RefObject<HTMLDivElement | null>; area: NonNullable<AreaEscolhida> }) {
  const playing = useProject((s) => s.playing)
  const playhead = useProject((s) => s.playhead)
  const sobreposicoes = useProject((s) => s.sobreposicoes)
  const captionY = useProject((s) => s.captionY)
  const captionScale = useProject((s) => s.captionScale)
  const [aviso, setAviso] = useState<string | null>(null)
  useEffect(() => {
    if (playing) return setAviso(null)
    // O player desenha o quadro depois que a agulha muda: espera a tela assentar.
    const espera = setTimeout(() => {
      const quadro = quadroRef.current
      if (!quadro) return
      const q = quadro.getBoundingClientRect()
      if (q.width < 1) return
      const achados: string[] = []
      for (const [seletor, nome] of [['[data-legenda]', 'A legenda'], ['[data-texto]', 'O texto']] as const) {
        for (const el of quadro.querySelectorAll<HTMLElement>(seletor)) {
          const r = caixaDasLetras(el)
          // Uma cena que cobre a tela inteira passa por baixo de tudo, e e assim mesmo.
          if (!r || r.height > q.height * 0.6) continue
          const onde = debaixoDe({ x: (r.left - q.left) / q.width, y: (r.top - q.top) / q.height, w: r.width / q.width, h: r.height / q.height }, area)
          if (onde) achados.push(`${nome} encosta ${NOME_DA_FAIXA[onde]}`)
        }
      }
      setAviso(achados[0] ?? null)
    }, 180)
    return () => clearTimeout(espera)
  }, [playing, playhead, sobreposicoes, captionY, captionScale, area, quadroRef])
  if (!aviso) return null
  return (
    <div className="absolute left-1/2 top-[10.5%] -translate-x-1/2 whitespace-nowrap rounded-sm bg-black/75 px-2 py-1 text-[11px] font-medium text-white" data-aviso-da-area>
      {aviso}
    </div>
  )
}

/** A caixa das letras que se ve, e nao a do bloco em volta delas. */
function caixaDasLetras(el: HTMLElement): DOMRect | null {
  const andar = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
  let l = Infinity
  let t = Infinity
  let r = -Infinity
  let b = -Infinity
  const faixa = document.createRange()
  for (let n = andar.nextNode(); n; n = andar.nextNode()) {
    if (!n.textContent?.trim()) continue
    faixa.selectNodeContents(n)
    const c = faixa.getBoundingClientRect()
    if (c.width < 1) continue
    l = Math.min(l, c.left)
    t = Math.min(t, c.top)
    r = Math.max(r, c.right)
    b = Math.max(b, c.bottom)
  }
  return r > l ? new DOMRect(l, t, r - l, b - t) : null
}

const OPCOES: readonly { valor: AreaEscolhida; nome: string; dica: string }[] = [
  { valor: null, nome: 'Nenhuma', dica: 'Só o vídeo' },
  ...APPS.map((a) => ({ valor: a, nome: AREA_DO_APP[a].nome, dica: `Os botões e a descrição do ${AREA_DO_APP[a].nome}` })),
  { valor: 'todos' as const, nome: 'Os três juntos', dica: 'Só o que fica livre em todos: para publicar o mesmo vídeo em qualquer um' },
]

/** O botao do celular na barra do visor: escolhe de qual app e a area. */
export function MenuDaAreaDoApp({ claro = false }: { claro?: boolean }) {
  const area = useAreaDoApp((s) => s.area)
  const escolher = useAreaDoApp((s) => s.escolher)
  const [aberto, setAberto] = useState(false)
  const atalho = dicaDoAtalho('areaDoApp')
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        title={`Área do TikTok, do Reels e do Shorts: o que os botões de cada um cobrem${atalho ? ` (${atalho} troca)` : ''}`}
        aria-label="Área do TikTok, do Reels e do Shorts"
        data-botao-da-area
        className={[
          'grid size-7 shrink-0 place-items-center rounded-sm transition-colors hover:bg-white/[0.06]',
          area ? 'text-accent' : claro ? 'text-white/80 hover:text-white' : 'text-ink-2 hover:text-ink',
        ].join(' ')}
      >
        <Smartphone size={14} strokeWidth={1.5} />
      </button>
      {aberto && (
        <>
          <div className="fixed inset-0 z-40" onPointerDown={() => setAberto(false)} />
          <div className="glass enter absolute bottom-[calc(100%+6px)] right-0 z-50 flex w-[220px] flex-col gap-0.5 rounded-md p-1.5">
            <span className="px-2 pt-1 pb-1.5 text-[11px] font-medium text-ink-3">Área do app na prévia</span>
            {OPCOES.map((o) => (
              <button
                key={o.nome}
                type="button"
                data-area={o.valor ?? 'nenhuma'}
                aria-pressed={area === o.valor}
                onClick={() => {
                  escolher(o.valor)
                  setAberto(false)
                }}
                title={o.dica}
                className={['rounded-sm px-2 py-1.5 text-left text-[12px] hover:bg-white/[0.05] hover:text-ink', area === o.valor ? 'bg-accent-dim text-ink' : 'text-ink-2'].join(' ')}
              >
                {o.nome}
              </button>
            ))}
            <p className="px-2 pt-1 pb-0.5 text-[11px] leading-relaxed text-ink-3">Aparece só aqui. O vídeo sai sem ela.</p>
          </div>
        </>
      )}
    </div>
  )
}
