import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown } from 'lucide-react'
import { botaoDaBarra } from './barra'

export interface ItemDoMenu {
  id: string
  nome: string
  dica: string
  amostra: React.ReactNode
  atalho?: string
  fazer: () => void
}

/**
 * (2.31) UM BOTAO DA BARRA COM ESCOLHAS: abre uma lista curta ali mesmo, com o
 * desenho de cada opcao. Fecha ao escolher, no Esc ou clicando fora.
 */
export function MenuDaBarra({ id, nome, dica, icone, itens, disabled = false }: { id: string; nome: string; dica: string; icone: React.ReactNode; itens: readonly ItemDoMenu[]; disabled?: boolean }) {
  const [aberto, setAberto] = useState(false)
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null)
  const botao = useRef<HTMLButtonElement | null>(null)
  const lista = useRef<HTMLDivElement | null>(null)

  // Para cima ou para baixo, onde couber: a barra fica no meio da janela.
  useLayoutEffect(() => {
    if (!aberto || !botao.current || !lista.current) return
    const b = botao.current.getBoundingClientRect()
    const l = lista.current.getBoundingClientRect()
    const top = b.bottom + 6 + l.height <= window.innerHeight - 8 ? b.bottom + 6 : Math.max(8, b.top - 6 - l.height)
    setPos({ left: Math.max(8, Math.min(b.left, window.innerWidth - l.width - 8)), top })
  }, [aberto])

  useEffect(() => {
    if (!aberto) return
    const fora = (e: PointerEvent): void => {
      const alvo = e.target as Node
      if (!lista.current?.contains(alvo) && !botao.current?.contains(alvo)) setAberto(false)
    }
    const tecla = (e: KeyboardEvent): void => {
      if (e.key !== 'Escape') return
      e.stopPropagation()
      setAberto(false)
    }
    window.addEventListener('pointerdown', fora, true)
    window.addEventListener('keydown', tecla, true)
    return () => {
      window.removeEventListener('pointerdown', fora, true)
      window.removeEventListener('keydown', tecla, true)
    }
  }, [aberto])

  return (
    <>
      <button ref={botao} type="button" data-menu={id} disabled={disabled} aria-haspopup="menu" aria-expanded={aberto} aria-label={nome} title={dica} onClick={() => setAberto((v) => !v)} className={botaoDaBarra(aberto ? 'aberto' : 'normal')}>
        {icone}
        <span className="nome-do-botao">{nome}</span>
        <ChevronDown size={11} strokeWidth={1.75} className="-ml-0.5 text-ink-3" />
      </button>
      {aberto &&
        createPortal(
          <div ref={lista} role="menu" aria-label={nome} className="glass enter fixed z-[70] flex w-[300px] flex-col gap-0.5 rounded-md p-1.5" style={pos ? { left: pos.left, top: pos.top } : { left: 0, top: 0, visibility: 'hidden' }}>
            {itens.map((i) => (
              <button
                key={i.id}
                type="button"
                role="menuitem"
                data-item={i.id}
                onClick={() => {
                  setAberto(false)
                  i.fazer()
                }}
                className="flex items-center gap-2.5 rounded-sm px-1.5 py-1.5 text-left hover:bg-white/[0.07] focus-visible:bg-white/[0.07] focus-visible:outline-none"
              >
                <span className="grid h-9 w-14 shrink-0 place-items-center overflow-hidden rounded-[5px] border border-line bg-[#26262b]">{i.amostra}</span>
                <span className="min-w-0 flex-1 leading-tight">
                  <span className="block text-[12px] font-medium text-ink">{i.nome}</span>
                  <span className="block text-[11px] text-ink-3">{i.dica}</span>
                </span>
                {i.atalho && <span className="shrink-0 rounded-[4px] border border-line px-1 text-[10px] text-ink-3">{i.atalho}</span>}
              </button>
            ))}
          </div>,
          document.body,
        )}
    </>
  )
}
