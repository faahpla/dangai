import { Loader2 } from 'lucide-react'
import { usePreparo } from '@/store/preparo'

/** O que o Dangai esta preparando por tras, enquanto ele trabalha (ver store/preparo e store/rosto-por-tras). */
export function PreparoPorTras({ onde }: { onde: 'barra' | 'roteiro' | 'cenas' }) {
  const andando = usePreparo((s) => s.andando)
  const item = Object.values(andando)[0]
  if (!item) return null
  return (
    <span
      data-preparo
      className={`flex shrink-0 items-center gap-2 text-ink-3 ${onde === 'roteiro' ? 'justify-center text-[12px]' : 'text-[11px]'}`}
      title={`Preparando "${item.nome}" para o vídeo final. Pode trabalhar à vontade; se precisar dele antes, o Dangai espera terminar.`}
    >
      <Loader2 size={12} strokeWidth={1.5} className="animate-spin text-accent" />
      <span>
        {item.nome.startsWith('o ') ? `Cortando ${item.nome}` : 'Preparando o vídeo'} por trás · <span className="tnum">{Math.floor(item.fracao * 100)}%</span>
        {onde === 'barra' ? ' · já dá para editar' : onde === 'cenas' ? '' : ' · pode seguir com o roteiro'}
      </span>
    </span>
  )
}
