import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, Clapperboard, GalleryHorizontalEnd, ImageOff, Lightbulb, ListPlus, MapPin, X } from 'lucide-react'
import { VIDEO_FPS, tocaDaSobreposicao, type SobreposicaoSalva } from '@shared/contract'
import { contaDaFala, INFO_DO_USO, lerNumero, montarConta, escreverNumero, type UsoDaPagina } from '@shared/pagina'
import { relogio } from '@shared/quadro'
import type { SomPronto } from '@shared/texto'
import { useUrlsDoAnime } from '@/store/anime'
import { avisar } from '@/store/aviso'
import { abrirPagina, fecharPagina, horasDosItens, lembrarCorDaPagina, mudarItemDaPagina, mudarPagina, porPagina, trocarFotoDaPagina, useJanelaDaPagina } from '@/store/pagina'
import { useProject } from '@/store/project'
import { abrirQuadro } from '@/store/quadro'
import { porSpoiler } from '@/store/spoiler'
import { MenuDaBarra } from './MenuDaBarra'
import { Botaozinho, Coluna, Colunas, Grupo, Segmentos, ValorDigitavel } from './painel'
import { Janela } from './RevisarCena'
import { SeletorDeCor } from './SeletorDeCor'
import { AmostraDoSpoiler } from './SpoilerEdit'
import { SomDoTexto } from './TextoEdit'

/**
 * (2.31) EXPLICAR: o quadro da lista e a pagina de explicacao num botao so. A
 * janela pede o minimo (o nome e os itens); a hora de cada um sai da fala, e as
 * fotos, das cenas que ja estao ali.
 */

const cartao = 'rounded-[2px] bg-[#6b6b78]'
const AMOSTRA: Readonly<Record<UsoDaPagina, React.ReactNode>> = {
  poderes: (
    <span className="grid h-6 w-11 grid-cols-[1fr_1.1fr_1fr] grid-rows-2 gap-0.5">
      <span className={cartao} />
      <span className="row-span-2 rounded-[2px] bg-[#ffc400]" />
      <span className={cartao} />
      <span className={cartao} />
      <span className={cartao} />
    </span>
  ),
  ligacao: (
    <span className="flex w-11 items-center">
      <span className={`h-6 w-3.5 ${cartao}`} />
      <span className="h-0.5 flex-1 bg-[#ffc400]" />
      <span className={`h-6 w-3.5 ${cartao}`} />
    </span>
  ),
  conta: (
    <span className="flex items-end gap-1 leading-none">
      <span className="origin-bottom scale-y-[1.7] text-[13px] font-black text-white">100</span>
      <span className="text-[9px] font-black text-[#ffc400]">-40</span>
    </span>
  ),
}

export function BotaoDeExplicar() {
  const pode = useProject((s) => s.audio !== null && s.render === null)
  const temLista = useProject((s) => s.quadro !== null)
  return (
    <MenuDaBarra
      id="explicar"
      nome="Explicar"
      disabled={!pode}
      dica="Uma arte que se monta junto com a sua fala: a lista, os poderes, quem se liga com quem, uma conta, ou o alerta de spoiler"
      icone={<Lightbulb size={14} strokeWidth={1.5} />}
      itens={[
        { id: 'lista', nome: temLista ? 'Quadro da lista: mudar' : 'Quadro da lista', dica: 'Vídeo de lista: um item acende por vez, no vídeo todo', amostra: <GalleryHorizontalEnd size={16} strokeWidth={1.5} className="text-white" />, fazer: abrirQuadro },
        ...(['poderes', 'ligacao', 'conta'] as const).map((u) => ({ id: u, nome: INFO_DO_USO[u].nome, dica: INFO_DO_USO[u].dica, amostra: AMOSTRA[u], fazer: () => abrirPagina(u) })),
        { id: 'spoiler', nome: 'Alerta de spoiler', dica: 'O vídeo vira mangá e o aviso bate na tela', amostra: <AmostraDoSpoiler />, fazer: () => void porSpoiler() },
      ]}
    />
  )
}

export function JanelaDaPagina() {
  const uso = useJanelaDaPagina((s) => s.uso)
  return uso ? <Escrever key={uso} uso={uso} /> : null
}

const campo = 'h-8 min-w-0 rounded-sm border border-line bg-elevated px-2 text-[12px] text-ink outline-none placeholder:text-ink-3 focus:border-accent'

interface Rascunho {
  id: number
  nome: string
  elo: string
}

function Escrever({ uso }: { uso: UsoDaPagina }) {
  const info = INFO_DO_USO[uso]
  const proximo = useRef(0)
  const novo = (nome = ''): Rascunho => ({ id: proximo.current++, nome, elo: '' })
  // A conta que ele ja fala daqui para a frente vem escrita.
  const [daFala] = useState(() => {
    const s = useProject.getState()
    return uso === 'conta' ? contaDaFala(s.transcript?.words ?? [], s.playhead) : []
  })
  const [nome, setNome] = useState('')
  const [itens, setItens] = useState<Rascunho[]>(() => (daFala.length > 0 ? daFala.map((t) => novo(t)) : Array.from({ length: Math.max(2, info.min) }, () => novo())))
  const [som, setSom] = useState<SomPronto | null>('passagem')
  const [pondo, setPondo] = useState(false)
  const campos = useRef(new Map<number, HTMLInputElement | null>())
  const [focar, setFocar] = useState<number | null>(null)
  useEffect(() => {
    if (focar === null) return
    campos.current.get(focar)?.focus()
    setFocar(null)
  }, [focar])

  const horas = useMemo(() => horasDosItens(uso, itens.map((i) => i.nome)), [uso, itens])
  const cheios = itens.filter((i) => i.nome.trim() !== '')
  const conta = useMemo(() => (uso === 'conta' ? montarConta(itens.filter((i) => i.nome.trim()).map((i) => ({ nome: i.nome, em: 0 }))) : null), [uso, itens])
  const semNumero = uso === 'conta' && cheios.some((i) => lerNumero(i.nome) === null)
  const naoDitos = cheios.filter((i) => horas[itens.indexOf(i)] === null).length

  const mudar = (id: number, patch: Partial<Rascunho>): void => setItens((l) => l.map((i) => (i.id === id ? { ...i, ...patch } : i)))
  const depoisDe = (n: number): void => {
    const seguinte = itens[n + 1]
    if (seguinte) setFocar(seguinte.id)
    else if (itens.length < info.max) {
      const v = novo()
      setItens((l) => [...l, v])
      setFocar(v.id)
    }
  }
  const colar = (n: number, texto: string): boolean => {
    const linhas = texto.split(/\r?\n/).map((l) => l.replace(/^\s*(?:\d{1,2}\s*[.)]|[•*])\s*/, '').trim()).filter(Boolean)
    if (linhas.length < 2) return false
    setItens((l) => [...l.slice(0, n), ...linhas.map((t) => novo(t.slice(0, 80))), ...l.slice(n + 1).filter((i) => i.nome.trim() !== '')].slice(0, info.max))
    return true
  }
  const por = async (): Promise<void> => {
    setPondo(true)
    const id = await porPagina({ uso, nome, itens, som })
    fecharPagina()
    if (id) avisar(`${info.nome}: entrou no vídeo${uso === 'conta' ? '' : ', com as fotos das cenas dali'}. Ctrl+Z desfaz.`, 7000)
  }

  return (
    <Janela titulo={info.nome} aoFechar={fecharPagina} largura={620}>
      <div className="flex min-h-0 flex-col gap-3 px-4 py-4" data-pagina={uso}>
        <input autoFocus value={nome} onChange={(e) => setNome(e.target.value.slice(0, 80))} onKeyDown={(e) => e.key === 'Enter' && setFocar(itens[0]!.id)} placeholder={info.principal} aria-label={info.principal} className={`${campo} text-[13px]`} />
        <div className="flex flex-col gap-1">
          {itens.map((i, n) => (
            <div key={i.id} className="flex min-w-0 items-center gap-1.5">
              {uso === 'ligacao' && (
                <input value={i.elo} onChange={(e) => mudar(i.id, { elo: e.target.value.slice(0, 40) })} placeholder={n === 0 ? 'A ligação (ex.: irmãos)' : 'A ligação'} aria-label={`Ligação ${n + 1}`} className={`${campo} w-[190px]`} />
              )}
              <input
                ref={(el) => {
                  campos.current.set(i.id, el)
                }}
                value={i.nome}
                onChange={(e) => mudar(i.id, { nome: e.target.value.slice(0, 80) })}
                onPaste={(e) => {
                  if (colar(n, e.clipboardData.getData('text'))) e.preventDefault()
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    depoisDe(n)
                  } else if (e.key === 'Backspace' && i.nome === '' && itens.length > info.min) {
                    e.preventDefault()
                    setItens((l) => l.filter((x) => x.id !== i.id))
                    setFocar(itens[n - 1]?.id ?? itens[n + 1]!.id)
                  }
                }}
                placeholder={`${info.item}${info.exemplo[n] ? ` (ex.: ${info.exemplo[n]})` : ''}`}
                aria-label={`${info.item} ${n + 1}`}
                className={`${campo} flex-1`}
              />
              <span className="tnum w-[72px] shrink-0 text-right text-[11px] text-ink-3" title={horas[n] === null ? 'Não achei isto na sua fala daqui para a frente: entra logo depois do anterior. O tempo dá para mudar depois.' : 'Entra na hora em que você diz'}>
                {i.nome.trim() === '' ? '' : horas[n] === null ? 'não ouvi' : relogio(horas[n]!)}
              </span>
              <button type="button" disabled={itens.length <= info.min} onClick={() => setItens((l) => l.filter((x) => x.id !== i.id))} aria-label={`Tirar ${info.item} ${n + 1}`} title="Tirar" className="grid size-6 shrink-0 place-items-center rounded-sm text-ink-3 hover:text-ink disabled:opacity-25">
                <X size={12} strokeWidth={1.75} />
              </button>
            </div>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <Botaozinho disabled={itens.length >= info.max} onClick={() => depoisDe(itens.length - 1)} title="Mais um (Enter também)">
            <ListPlus size={12} strokeWidth={1.75} /> Mais um
          </Botaozinho>
          <span className="flex-1" />
          <span className="shrink-0 text-[12px] text-ink-2">Som ao entrar</span>
          <span className="w-[210px]">
            <Segmentos<SomPronto | null>
              opcoes={[
                { valor: null, rotulo: 'Sem' },
                { valor: 'passagem', rotulo: 'Passagem' },
                { valor: 'impacto', rotulo: 'Impacto' },
              ]}
              ativo={(v) => v === som}
              onChange={setSom}
            />
          </span>
        </div>
        <div className="flex items-center gap-2 border-t border-line pt-3">
          <span className="flex-1 text-[12px] leading-snug text-ink-3" data-recado>
            {semNumero
              ? 'Cada linha precisa de um número: “100 anos”, “-40 do contrato”, “x2”, “= 60”.'
              : conta && conta.passos.length > 1
                ? `Termina em ${conta.passos.at(-1)!.antes}${escreverNumero(conta.passos.at(-1)!.para, conta)}${conta.passos.at(-1)!.depois}.`
                : cheios.length < info.min
                  ? uso === 'conta'
                    ? 'O primeiro é o número de partida; os outros somam (+), tiram (-), multiplicam (x) ou dão o resultado (=).'
                    : 'Escreva como você fala: cada um entra na hora em que você diz.'
                  : naoDitos > 0
                    ? `${naoDitos === 1 ? 'Um deles' : `${naoDitos} deles`} eu não ouvi daqui para a frente: ${naoDitos === 1 ? 'entra' : 'entram'} logo depois do anterior.`
                    : 'Achei todos na sua fala.'}
          </span>
          <button type="button" onClick={fecharPagina} className="lift rounded-sm border border-line bg-elevated px-3 py-1.5 text-[12px] text-ink-2 hover:text-ink">
            Cancelar
          </button>
          <button type="button" data-confirmar disabled={pondo || semNumero || cheios.length < info.min} onClick={() => void por()} className="lift rounded-sm border border-accent bg-accent-dim px-3 py-1.5 text-[12px] font-medium text-ink disabled:opacity-40">
            Pôr no vídeo
          </button>
        </div>
      </div>
    </Janela>
  )
}

/** O painel do clipe: os textos e a hora de cada um, e a foto do escolhido. */
export function PaginaNoPainel({ o }: { o: SobreposicaoSalva }) {
  const p = o.pagina!
  const info = INFO_DO_USO[p.uso]
  const toca = tocaDaSobreposicao(o)
  /** De quem e a foto do lado: null = o principal. */
  const [dono, setDono] = useState<string | null>(null)
  const item = p.itens.find((i) => i.id === dono) ?? null
  const comFoto = p.uso !== 'conta'
  const entrar = (item: string, em: number): void => mudarItemDaPagina(o.id, item, { em: Math.min(Math.max(0.1, toca - 0.4), Math.max(0.1, em)) })
  const linha = (ativo: boolean): string => `flex min-w-0 items-center gap-1.5 rounded-sm px-1 py-0.5 ${ativo ? 'bg-accent-dim' : ''}`
  return (
    <Colunas>
      <Coluna largo>
        <Grupo titulo={info.nome}>
          <div className={linha(comFoto && item === null)} onFocusCapture={() => setDono(null)} onPointerDown={() => setDono(null)}>
            <input value={p.nome} onChange={(e) => mudarPagina(o.id, { nome: e.target.value.slice(0, 80) })} placeholder={info.principal} aria-label={info.principal} className={`${campo} h-7 flex-1 font-medium`} />
            <SeletorDeCor
              cor={p.cor}
              onChange={(cor) => {
                mudarPagina(o.id, { cor })
                lembrarCorDaPagina(cor)
              }}
              titulo="Cor da página"
              className="size-6 shrink-0 rounded-full border border-line"
              style={{ background: p.cor }}
            />
          </div>
          {p.itens.map((i, n) => (
            <div key={i.id} className={linha(comFoto && item?.id === i.id)} onFocusCapture={() => setDono(i.id)} onPointerDown={() => setDono(i.id)}>
              {p.uso === 'ligacao' && <input value={i.elo} onChange={(e) => mudarItemDaPagina(o.id, i.id, { elo: e.target.value.slice(0, 40) })} placeholder="A ligação" aria-label={`Ligação ${n + 1}`} className={`${campo} h-7 w-[28%]`} />}
              <input value={i.nome} onChange={(e) => mudarItemDaPagina(o.id, i.id, { nome: e.target.value.slice(0, 80) })} placeholder={info.item} aria-label={`${info.item} ${n + 1}`} className={`${campo} h-7 flex-1`} />
              <span title="Entra tanto tempo depois de a página abrir. Dois cliques para digitar.">
                <ValorDigitavel texto={`${i.em.toFixed(1).replace('.', ',')}s`} numero={i.em} aplicar={(n) => entrar(i.id, n)} className="w-9 text-[11px] text-ink-3" />
              </span>
              <button type="button" onClick={() => entrar(i.id, useProject.getState().playhead - o.at)} aria-label={`${info.item} ${n + 1} entra na agulha`} title="Entra onde a agulha está" className="grid size-6 shrink-0 place-items-center rounded-sm text-ink-3 hover:text-ink">
                <MapPin size={12} strokeWidth={1.75} />
              </button>
              <button type="button" disabled={p.itens.length <= info.min} onClick={() => mudarPagina(o.id, { itens: p.itens.filter((x) => x.id !== i.id) })} aria-label={`Tirar ${info.item} ${n + 1}`} title="Tirar" className="grid size-6 shrink-0 place-items-center rounded-sm text-ink-3 hover:text-ink disabled:opacity-25">
                <X size={12} strokeWidth={1.75} />
              </button>
            </div>
          ))}
          <div className="flex">
            <Botaozinho
              disabled={p.itens.length >= info.max}
              onClick={() => mudarPagina(o.id, { itens: [...p.itens, { id: `p-${Date.now().toString(36)}`, nome: '', elo: '', imagem: null, em: Math.min(toca - 0.4, Math.max(0.1, ...p.itens.map((i) => i.em)) + 0.8) }] })}
              title="Mais um, depois do último"
            >
              <ListPlus size={12} strokeWidth={1.75} /> Mais um
            </Botaozinho>
          </div>
        </Grupo>
      </Coluna>
      <Coluna>
        {comFoto && <FotoDaPagina key={dono ?? 'principal'} o={o} item={item?.id ?? null} nome={item ? item.nome : p.nome || 'o principal'} />}
        <SomDoTexto id={o.id} bate={0} />
      </Coluna>
    </Colunas>
  )
}

function FotoDaPagina({ o, item, nome }: { o: SobreposicaoSalva; item: string | null; nome: string }) {
  const urls = useUrlsDoAnime((s) => s.urls)
  const [aviso, setAviso] = useState<string | null>(null)
  const imagem = item === null ? o.pagina!.imagem : (o.pagina!.itens.find((i) => i.id === item)?.imagem ?? null)
  const foto = imagem ? urls[imagem.placa] : undefined
  return (
    <Grupo titulo={`Foto: ${nome || 'sem nome'}`}>
      {foto && imagem ? (
        <button
          type="button"
          className="relative block w-full max-w-[250px] cursor-crosshair overflow-hidden rounded-sm border border-line hover:border-accent"
          style={{ aspectRatio: `${imagem.largura} / ${imagem.altura}` }}
          title="Clique no rosto: o painel fica em volta dele"
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect()
            mudarItemDaPagina(o.id, item, { imagem: { ...imagem, rosto: { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height } } })
          }}
        >
          <img src={foto} alt="" draggable={false} className="size-full object-cover" />
          <span className="pointer-events-none absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(0,0,0,.6)]" style={{ left: `${imagem.rosto.x * 100}%`, top: `${imagem.rosto.y * 100}%` }} />
        </button>
      ) : (
        <p className="text-[11px] leading-snug text-ink-3">Sem foto. Leve a agulha até uma cena dele, ou deixe só a cor.</p>
      )}
      <div className="flex flex-wrap gap-1">
        <Botaozinho onClick={() => void trocarFotoDaPagina(o.id, item).then((ok) => setAviso(ok ? null : 'Não há cena de anime na agulha.'))} title="Congela a cena que está embaixo da agulha agora">
          <Clapperboard size={11} strokeWidth={1.75} /> Cena da agulha
        </Botaozinho>
        {imagem && (
          <>
            <Botaozinho onClick={() => void trocarFotoDaPagina(o.id, item, -3 / VIDEO_FPS)} title="Três quadros antes, no mesmo clipe">
              <ChevronLeft size={12} strokeWidth={1.75} />
            </Botaozinho>
            <Botaozinho onClick={() => void trocarFotoDaPagina(o.id, item, 3 / VIDEO_FPS)} title="Três quadros depois, no mesmo clipe">
              <ChevronRight size={12} strokeWidth={1.75} />
            </Botaozinho>
            <Botaozinho onClick={() => mudarItemDaPagina(o.id, item, { imagem: null })} title="Sem foto: só a cor e o nome">
              <ImageOff size={12} strokeWidth={1.75} />
            </Botaozinho>
          </>
        )}
      </div>
      {aviso && <p className="text-[11px] leading-snug text-ink-3">{aviso}</p>}
    </Grupo>
  )
}
