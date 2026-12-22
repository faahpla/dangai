import { Check } from 'lucide-react'
import { NOME_DO_MODO } from '@shared/marca-dagua'
import { useProject } from '@/store/project'
import { escolherMarca, useMarcas } from '@/store/marca-dagua'
import { Botaozinho, Grupo } from './painel'

/**
 * A MARCA D'AGUA DESTE VIDEO, no painel do video: escolher aqui vale para o video
 * aberto e vira a do proximo. Os canais se cadastram nas Configuracoes (a pagina
 * "Marca d'agua").
 */
export function MarcaDoVideo() {
  const marcaDagua = useProject((s) => s.marcaDagua)
  const openSettings = useProject((s) => s.openSettings)
  const lista = useMarcas((s) => s.lista)
  const atual = lista.find((m) => m.id === marcaDagua) ?? null

  return (
    <Grupo
      titulo="Marca d'água"
      acao={
        <Botaozinho onClick={() => openSettings(true, 'marca-dagua')} title="Cadastrar ou mudar os canais, nas Configurações">
          {lista.length === 0 ? 'Cadastrar canal' : 'Canais'}
        </Botaozinho>
      }
    >
      <div className="-mx-1 flex max-h-[150px] flex-col gap-0.5 overflow-y-auto" data-marca="menu">
        <Opcao ativa={!atual} onClick={() => escolherMarca('')}>
          Nenhuma
        </Opcao>
        {lista.map((m) => (
          <Opcao key={m.id} ativa={atual?.id === m.id} onClick={() => escolherMarca(m.id)} detalhe={NOME_DO_MODO[m.modo]}>
            {m.nome}
          </Opcao>
        ))}
      </div>
    </Grupo>
  )
}

function Opcao({
  ativa,
  onClick,
  detalhe,
  children,
}: {
  ativa: boolean
  onClick: () => void
  detalhe?: string
  children: React.ReactNode
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={ativa}
      className={[
        'flex items-center gap-2 rounded-sm px-2 py-1.5 text-left text-[12px]',
        ativa ? 'bg-accent-dim text-ink' : 'text-ink-2 hover:bg-elevated hover:text-ink',
      ].join(' ')}
    >
      <span className="grid size-3 shrink-0 place-items-center">{ativa && <Check size={11} strokeWidth={2.25} />}</span>
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {detalhe && <span className="shrink-0 text-[10px] text-ink-3">{detalhe}</span>}
    </button>
  )
}
