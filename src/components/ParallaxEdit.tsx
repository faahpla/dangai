import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Layers, Loader2, ZoomIn, ZoomOut } from 'lucide-react'
import type { DirecaoDoParallax } from '@shared/parallax'
import { mudarParallax, situacaoDoParallax, useCamadas } from '@/store/parallax'
import { useProject } from '@/store/project'
import { Botaozinho, Deslizante, Linha, Segmentos, type Segmento } from './painel'

const DIRECOES: readonly Segmento<DirecaoDoParallax>[] = [
  { valor: 'aproximar', rotulo: <ZoomIn size={12} strokeWidth={1.5} />, title: 'Aproximar: ele vem para perto e o fundo fica' },
  { valor: 'afastar', rotulo: <ZoomOut size={12} strokeWidth={1.5} />, title: 'Afastar' },
  { valor: 'esquerda', rotulo: <ArrowLeft size={12} strokeWidth={1.5} />, title: 'Ele vai para a esquerda' },
  { valor: 'direita', rotulo: <ArrowRight size={12} strokeWidth={1.5} />, title: 'Ele vai para a direita' },
  { valor: 'cima', rotulo: <ArrowUp size={12} strokeWidth={1.5} />, title: 'Ele sobe' },
  { valor: 'baixo', rotulo: <ArrowDown size={12} strokeWidth={1.5} />, title: 'Ele desce' },
]

/**
 * (2.33) O PARALLAX do bloco (ou de uma metade): ligar, direcao e forca. Ligado,
 * ele manda no lugar do efeito; o enquadramento continua sendo o do Quadro.
 */
export function ParallaxEdit({ indice, metade, alvos }: { indice: number; metade: 'cima' | 'baixo'; alvos: readonly number[] }) {
  const p = useProject((s) => (metade === 'cima' ? s.plan?.scenes[indice]?.parallax : s.plan?.scenes[indice]?.parallaxB) ?? null)
  const video = useProject((s) => {
    const c = s.plan?.scenes[indice]
    return s.images[(metade === 'cima' ? c?.imageIndex : c?.imageIndexB) ?? -1]?.kind === 'video'
  })
  const camadas = useCamadas()
  const situacao = useProject((s) => situacaoDoParallax(s, indice, metade, camadas))
  const mudar = (patch: Parameters<typeof mudarParallax>[2]): void => mudarParallax(alvos.length > 1 && alvos.includes(indice) ? alvos : [indice], metade, patch)
  return (
    <>
      <Linha
        label="Parallax"
        title={`O personagem e o fundo andam em ritmos diferentes, como se a imagem tivesse profundidade.${video ? ' O clipe fica congelado no ponto de entrada.' : ''}`}
      >
        {situacao === 'preparando' && (
          <span className="flex items-center gap-1 text-[10px] text-ink-3">
            <Loader2 size={10} className="animate-spin" />
            recortando
          </span>
        )}
        {situacao === 'sem' && (
          <span className="text-[10px] text-ink-3" title="Não deu para separar um personagem nesta imagem (ou o recorte ainda não foi baixado, em Motion > Personagem). Enquanto isso ela usa o movimento comum.">
            sem recorte: movimento comum
          </span>
        )}
        {situacao === 'corte' && (
          <span className="text-[10px] text-ink-3" title="Neste enquadramento apareceria o lado em que a imagem corta o personagem. Mude o enquadramento, a direção ou diminua a força. Enquanto isso ela usa o movimento comum.">
            cortaria ele: movimento comum
          </span>
        )}
        <Botaozinho active={p !== null} onClick={() => mudar(p === null ? {} : null)} title={p === null ? 'Ligar o parallax' : 'Desligar: volta o efeito de antes'}>
          <Layers size={11} strokeWidth={1.5} />
          {p === null ? 'Ligar' : 'Ligado'}
        </Botaozinho>
      </Linha>
      {p !== null && (
        <>
          <Linha label="Direção">
            <Segmentos opcoes={DIRECOES} ativo={(d) => p.direcao === d} onChange={(direcao) => mudar({ direcao })} />
          </Linha>
          <Linha label="Força" title="Quanto ele se descola do fundo. Duplo clique volta para 50%.">
            <Deslizante valor={p.forca} min={0.1} max={1} step={0.05} padrao={0.5} texto={`${Math.round(p.forca * 100)}%`} onChange={(forca) => mudar({ forca })} />
          </Linha>
        </>
      )}
    </>
  )
}
