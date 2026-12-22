import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronLeft, ChevronRight, ChevronUp, Clapperboard, ListPlus, MapPin, Pencil, X } from 'lucide-react'
import { VIDEO_FPS, type SobreposicaoSalva } from '@shared/contract'
import { MAX_ITENS, relogio, type ItemDoQuadro } from '@shared/quadro'
import type { SomPronto } from '@shared/texto'
import { useUrlsDoAnime } from '@/store/anime'
import { avisar } from '@/store/aviso'
import { useProject } from '@/store/project'
import { abrirQuadro, fecharQuadro, lugaresDosItens, mudarRosto, novoId, salvarQuadro, trocarFoto, useJanelaDoQuadro } from '@/store/quadro'
import { Botaozinho, Coluna, Colunas, Deslizante, Grupo, Interruptor, Linha, Segmentos } from './painel'
import { Janela } from './RevisarCena'
import { SeletorDeCor } from './SeletorDeCor'
import { SomDoTexto } from './TextoEdit'

/**
 * (2.31) O QUADRO DA LISTA: ele escreve os itens (ou cola todos de uma vez), o
 * app diz onde achou cada um na narracao, e um clique poe o quadro em todos.
 */

export function JanelaDoQuadro() {
  const aberta = useJanelaDoQuadro((s) => s.aberta)
  return aberta ? <Itens /> : null
}

const vazio = (): ItemDoQuadro => ({ id: novoId(), nome: '', imagem: null })

function Itens() {
  const guardado = useProject.getState().quadro
  const [titulo, setTitulo] = useState(guardado?.titulo ?? '')
  const [itens, setItens] = useState<ItemDoQuadro[]>(() => (guardado && guardado.itens.length > 0 ? guardado.itens : [vazio(), vazio(), vazio()]))
  const [naMao, setNaMao] = useState<ReadonlyMap<string, number>>(new Map())
  const [abertura, setAbertura] = useState(() => (guardado ? useProject.getState().sobreposicoes.some((o) => o.quadro && o.quadro.item === null) : true))
  const [som, setSom] = useState<SomPronto | null>('passagem')
  const [salvando, setSalvando] = useState(false)
  const agulha = useProject((s) => s.playhead)
  const campos = useRef(new Map<string, HTMLInputElement | null>())
  const [focar, setFocar] = useState<string | null>(null)

  useEffect(() => {
    if (!focar) return
    campos.current.get(focar)?.focus()
    setFocar(null)
  }, [focar])

  const cheios = useMemo(() => itens.filter((i) => i.nome.trim() !== ''), [itens])
  const lugares = useMemo(() => lugaresDosItens(cheios), [cheios])
  const onde = (id: string): number | undefined => naMao.get(id) ?? lugares.get(id)?.at
  const semLugar = cheios.filter((i) => onde(i.id) === undefined)

  const nome = (id: string, v: string): void => setItens((l) => l.map((i) => (i.id === id ? { ...i, nome: v.slice(0, 80) } : i)))
  /** Colou varias linhas: cada uma vira um item (o numero ou o traco da frente sai). */
  const colar = (id: string, texto: string): boolean => {
    const linhas = texto.split(/\r?\n/).map((l) => l.replace(/^\s*(?:\d{1,2}\s*[.)\-–:]|[-•*])\s*/, '').trim()).filter(Boolean)
    if (linhas.length < 2) return false
    setItens((l) => {
      const n = l.findIndex((i) => i.id === id)
      const novos = linhas.map((t) => ({ ...vazio(), nome: t.slice(0, 80) }))
      return [...l.slice(0, n), ...novos, ...l.slice(n + 1).filter((i) => i.nome.trim() !== '')].slice(0, MAX_ITENS)
    })
    return true
  }
  const depoisDe = (n: number): void => {
    const seguinte = itens[n + 1]
    if (seguinte && seguinte.nome === '') setFocar(seguinte.id)
    else if (itens.length < MAX_ITENS) {
      const v = vazio()
      setItens((l) => [...l.slice(0, n + 1), v, ...l.slice(n + 1)])
      setFocar(v.id)
    }
  }

  const salvar = async (): Promise<void> => {
    setSalvando(true)
    const cor = useProject.getState().quadro?.cor ?? '#ffc400'
    const novos = await salvarQuadro({ quadro: { titulo: titulo.trim(), cor, itens: cheios.map((i) => ({ ...i, nome: i.nome.trim() })) }, naMao, abertura, som })
    fecharQuadro()
    if (novos > 0) avisar(`O quadro entrou em ${novos} ${novos === 1 ? 'ponto' : 'pontos'} do vídeo. Cada um se move como qualquer clipe. Ctrl+Z desfaz.`, 8000)
  }

  return (
    <Janela titulo="Quadro da lista" aoFechar={fecharQuadro} largura={760}>
      <div className="flex min-h-0 flex-col gap-3 px-4 py-4" data-quadro-da-lista>
        <input
          value={titulo}
          onChange={(e) => setTitulo(e.target.value)}
          placeholder="Título do quadro (ex.: As formas do Asta)"
          aria-label="Título do quadro"
          className="h-8 rounded-sm border border-line bg-elevated px-2.5 text-[13px] text-ink outline-none placeholder:text-ink-3 focus:border-accent"
        />
        <div className={`grid min-h-0 gap-x-4 gap-y-1 overflow-y-auto ${itens.length > 8 ? 'grid-flow-col grid-cols-2' : 'grid-cols-1'}`} style={itens.length > 8 ? { gridTemplateRows: `repeat(${Math.ceil(itens.length / 2)}, auto)` } : undefined}>
          {itens.map((i, n) => {
            const t = onde(i.id)
            const mao = naMao.has(i.id)
            return (
              <div key={i.id} className="flex min-w-0 items-center gap-1.5">
                <span className="tnum w-5 shrink-0 text-right text-[11px] text-ink-3">{n + 1}</span>
                <input
                  ref={(el) => {
                    campos.current.set(i.id, el)
                  }}
                  value={i.nome}
                  onChange={(e) => nome(i.id, e.target.value)}
                  onPaste={(e) => {
                    if (colar(i.id, e.clipboardData.getData('text'))) e.preventDefault()
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      depoisDe(n)
                    } else if (e.key === 'Backspace' && i.nome === '' && itens.length > 1) {
                      e.preventDefault()
                      setItens((l) => l.filter((x) => x.id !== i.id))
                      setFocar(itens[n - 1]?.id ?? itens[n + 1]!.id)
                    }
                  }}
                  placeholder={n === 0 ? 'Nome do item (ou cole a lista toda aqui)' : 'Nome do item'}
                  aria-label={`Item ${n + 1}`}
                  className="h-8 min-w-0 flex-1 rounded-sm border border-line bg-elevated px-2 text-[12px] text-ink outline-none placeholder:text-ink-3 focus:border-accent"
                />
                <button
                  type="button"
                  disabled={i.nome.trim() === ''}
                  onClick={() => setNaMao((m) => new Map(m).set(i.id, agulha))}
                  aria-label={`Acender o item ${n + 1} na agulha`}
                  title={t === undefined ? 'Não achei este nome na sua fala. Clique para acender onde a agulha está.' : `Acende em ${relogio(t)}${mao ? ' (você escolheu)' : ''}. Clique para trocar pelo ponto da agulha (${relogio(agulha)}).`}
                  className={`tnum inline-flex h-7 w-[74px] shrink-0 items-center justify-center gap-1 rounded-sm border text-[11px] disabled:opacity-35 ${t === undefined ? 'border-dashed border-line text-ink-3 hover:text-ink' : 'border-line bg-elevated text-ink-2 hover:text-ink'}`}
                >
                  <MapPin size={11} strokeWidth={1.75} />
                  {i.nome.trim() === '' ? '' : t === undefined ? 'agulha' : relogio(t)}
                </button>
                <button type="button" disabled={n === 0} onClick={() => setItens((l) => l.map((x, k) => (k === n - 1 ? l[n]! : k === n ? l[n - 1]! : x)))} aria-label={`Subir o item ${n + 1}`} title="Subir" className="grid size-6 shrink-0 place-items-center rounded-sm text-ink-3 hover:text-ink disabled:opacity-25">
                  <ChevronUp size={13} strokeWidth={1.75} />
                </button>
                <button type="button" onClick={() => setItens((l) => (l.length > 1 ? l.filter((x) => x.id !== i.id) : [vazio()]))} aria-label={`Tirar o item ${n + 1}`} title="Tirar da lista" className="grid size-6 shrink-0 place-items-center rounded-sm text-ink-3 hover:text-ink">
                  <X size={12} strokeWidth={1.75} />
                </button>
              </div>
            )
          })}
        </div>
        <div className="flex">
          <Botaozinho disabled={itens.length >= MAX_ITENS} onClick={() => depoisDe(itens.length - 1)} title="Mais um item (Enter também)">
            <ListPlus size={12} strokeWidth={1.75} /> Mais um
          </Botaozinho>
        </div>
        <div className="grid grid-cols-2 items-center gap-4 border-t border-line pt-3">
          <Interruptor ligado={abertura} onChange={setAbertura} title="Na frase antes do primeiro item, o quadro aparece com todos apagados e o título">
            Abrir com todos apagados
          </Interruptor>
          <div className="flex items-center gap-2">
            <span className="shrink-0 text-[12px] text-ink-2">Som ao acender</span>
            <Segmentos<SomPronto | null>
              opcoes={[
                { valor: null, rotulo: 'Sem' },
                { valor: 'passagem', rotulo: 'Passagem' },
                { valor: 'impacto', rotulo: 'Impacto' },
              ]}
              ativo={(v) => v === som}
              onChange={setSom}
            />
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="flex-1 text-[12px] leading-snug text-ink-3">
            {cheios.length === 0
              ? 'Escreva o nome como você fala na narração: eu acho o ponto sozinho.'
              : semLugar.length > 0
                ? `Não achei ${semLugar.length === 1 ? `“${semLugar[0]!.nome}”` : `${semLugar.length} itens`} na sua fala: leve a agulha até lá e clique no lugar dele.`
                : 'Achei todos na sua narração.'}
          </span>
          <button type="button" onClick={fecharQuadro} className="lift rounded-sm border border-line bg-elevated px-3 py-1.5 text-[12px] text-ink-2 hover:text-ink">
            Cancelar
          </button>
          <button type="button" data-confirmar disabled={salvando || (cheios.length < 2 && guardado === null)} onClick={() => void salvar()} className="lift rounded-sm border border-accent bg-accent-dim px-3 py-1.5 text-[12px] font-medium text-ink disabled:opacity-40">
            {guardado ? 'Guardar' : 'Pôr no vídeo'}
          </button>
        </div>
      </div>
    </Janela>
  )
}

/** O painel do clipe do quadro: quem acende, quando, a foto e o som. */
export function QuadroEdit({ o }: { o: SobreposicaoSalva }) {
  const quadro = useProject((s) => s.quadro)
  const ajustar = useProject((s) => s.ajustarSobreposicao)
  const urls = useUrlsDoAnime((s) => s.urls)
  const [aviso, setAviso] = useState<string | null>(null)
  if (!quadro || !o.quadro) return null
  const item = quadro.itens.find((i) => i.id === o.quadro!.item) ?? null
  const n = item ? quadro.itens.indexOf(item) : -1
  const toca = o.usarSec ?? 2
  const foto = item?.imagem ? urls[item.imagem.placa] : undefined
  const acender = (i: ItemDoQuadro | null): void => ajustar(o.id, { quadro: { ...o.quadro!, item: i?.id ?? null }, fileName: i ? `Quadro: ${i.nome}` : 'Quadro: abertura' })
  return (
    <>
      <Coluna>
        <Grupo
          titulo={item ? `Item ${n + 1} de ${quadro.itens.length}` : 'Abertura do quadro'}
          acao={
            <Botaozinho onClick={abrirQuadro} title="Os nomes, a ordem e onde cada um acende">
              <Pencil size={11} strokeWidth={1.75} /> Mudar a lista
            </Botaozinho>
          }
        >
          <Linha label="Acende">
            <select value={item?.id ?? ''} onChange={(e) => acender(quadro.itens.find((i) => i.id === e.target.value) ?? null)} aria-label="Item que acende" className="h-7 min-w-0 flex-1 rounded-sm border border-line bg-elevated px-1.5 text-[12px] text-ink">
              <option value="">Ninguém (todos apagados)</option>
              {quadro.itens.map((i, k) => (
                <option key={i.id} value={i.id}>{`${k + 1}. ${i.nome}`}</option>
              ))}
            </select>
          </Linha>
          {item && (
            <Linha label="Quando" title="Quanto tempo depois de o quadro entrar o item acende">
              <Deslizante valor={o.quadro.em} min={0.2} max={Math.max(0.4, toca - 0.5)} step={0.02} padrao={0.6} texto={`${o.quadro.em.toFixed(2).replace('.', ',')}s`} onChange={(em) => ajustar(o.id, { quadro: { ...o.quadro!, em } })} />
            </Linha>
          )}
          <Linha label="Cor" title="A cor do número do item que está aceso, no vídeo todo">
            <SeletorDeCor cor={quadro.cor} onChange={(cor) => useProject.setState({ quadro: { ...quadro, cor }, projectDirty: true })} titulo="Cor do item aceso" className="size-6 rounded-full border border-line" style={{ background: quadro.cor }} />
          </Linha>
        </Grupo>
        {item && <SomDoTexto id={o.id} bate={o.quadro.em} />}
      </Coluna>
      {item && (
        <Coluna>
          <Grupo titulo="Foto do item">
            {foto && item.imagem ? (
              <button
                type="button"
                className="relative block w-full max-w-[300px] cursor-crosshair overflow-hidden rounded-sm border border-line hover:border-accent"
                style={{ aspectRatio: `${item.imagem.largura} / ${item.imagem.altura}` }}
                title="Clique no rosto do personagem: o painel fica em volta dele"
                onClick={(e) => {
                  const r = e.currentTarget.getBoundingClientRect()
                  mudarRosto(item.id, { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height })
                }}
              >
                <img src={foto} alt="" draggable={false} className="size-full object-cover" />
                <span className="pointer-events-none absolute size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1.5px_rgba(0,0,0,.6)]" style={{ left: `${item.imagem.rosto.x * 100}%`, top: `${item.imagem.rosto.y * 100}%` }} />
              </button>
            ) : (
              <p className="text-[11px] leading-snug text-ink-3">Sem foto ainda. Leve a agulha até uma cena dele.</p>
            )}
            <div className="flex flex-wrap gap-1">
              <Botaozinho onClick={() => void trocarFoto(item.id).then((ok) => setAviso(ok ? null : 'Não há cena de anime na agulha.'))} title="Congela a cena que está embaixo da agulha agora">
                <Clapperboard size={11} strokeWidth={1.75} /> Usar a cena da agulha
              </Botaozinho>
              {item.imagem && (
                <>
                  <Botaozinho onClick={() => void trocarFoto(item.id, -3 / VIDEO_FPS)} title="Três quadros antes, no mesmo clipe">
                    <ChevronLeft size={12} strokeWidth={1.75} />
                  </Botaozinho>
                  <Botaozinho onClick={() => void trocarFoto(item.id, 3 / VIDEO_FPS)} title="Três quadros depois, no mesmo clipe">
                    <ChevronRight size={12} strokeWidth={1.75} />
                  </Botaozinho>
                </>
              )}
            </div>
            <p className="text-[11px] leading-snug text-ink-3">{aviso ?? 'No fim, este painel cresce até virar a tela toda. Com a foto da cena seguinte, um vira o outro sem corte.'}</p>
          </Grupo>
        </Coluna>
      )}
    </>
  )
}

export const ListaNoPainel = ({ o }: { o: SobreposicaoSalva }) => (
  <Colunas>
    <QuadroEdit key={o.id} o={o} />
  </Colunas>
)
