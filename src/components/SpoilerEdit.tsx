import { MapPin } from 'lucide-react'
import { tocaDaSobreposicao, type SobreposicaoSalva } from '@shared/contract'
import type { MotionDoClipe } from '@shared/motion'
import { BATE_SEC, SOBE_E_DESCE, temSelo } from '@shared/spoiler'
import { useProject } from '@/store/project'
import { mudarSpoiler, selarSpoiler } from '@/store/spoiler'
import { Botaozinho, Coluna, Colunas, Deslizante, Grupo, Linha, Segmentos } from './painel'
import { SeletorDeCor } from './SeletorDeCor'
import { SomDoTexto } from './TextoEdit'

/** (2.32) O painel do alerta de spoiler: o que esta escrito, o selo no canto, a altura e o som. */

const campo = 'h-7 min-w-0 flex-1 rounded-sm border border-line bg-elevated px-2 text-[12px] text-ink outline-none placeholder:text-ink-3 focus:border-accent'

export function SpoilerEdit({ o, motion: m }: { o: SobreposicaoSalva; motion: MotionDoClipe }) {
  const ajustar = useProject((s) => s.ajustarSobreposicao)
  const toca = tocaDaSobreposicao(o)
  const selo = temSelo(toca)
  const y = Math.min(SOBE_E_DESCE.max, Math.max(SOBE_E_DESCE.min, o.y))
  return (
    <Colunas>
      <Coluna>
        <Grupo titulo="Alerta de spoiler" dica="O vídeo que estiver embaixo vira mangá enquanto o alerta está na tela.">
          <Linha label="Palavra">
            <input value={m.titulo} onChange={(e) => mudarSpoiler(o.id, { titulo: e.target.value.slice(0, 12) })} placeholder="SPOILER" aria-label="Palavra do alerta" className={campo} />
          </Linha>
          <Linha label="De onde">
            <input value={m.apoio} onChange={(e) => mudarSpoiler(o.id, { apoio: e.target.value.slice(0, 18) })} placeholder="DO MANGÁ" aria-label="De onde é o spoiler" className={campo} />
          </Linha>
          <Linha label="Capítulo" title="O capítulo que você cita por ali já vem escrito. Pode deixar vazio.">
            <input value={m.extra} onChange={(e) => mudarSpoiler(o.id, { extra: e.target.value.slice(0, 14) })} placeholder="Opcional, ex.: CAP. 104" aria-label="Capítulo" className={campo} />
          </Linha>
          <Linha label="Cor">
            <SeletorDeCor cor={m.corDeDestaque} onChange={(cor) => mudarSpoiler(o.id, { corDeDestaque: cor })} titulo="Cor do alerta" className="size-6 shrink-0 rounded-full border border-line" style={{ background: m.corDeDestaque }} />
          </Linha>
          <Linha label="Altura" title="Sobe ou desce a palavra, para não tampar o rosto de quem está na cena">
            <Deslizante valor={y} min={SOBE_E_DESCE.min} max={SOBE_E_DESCE.max} step={1} padrao={0} texto={`${y > 0 ? '+' : ''}${Math.round(y)}`} onChange={(v) => ajustar(o.id, { y: v })} />
          </Linha>
        </Grupo>
      </Coluna>
      <Coluna>
        <Grupo titulo="Depois do alerta" dica="O selo é um aviso pequeno no canto, com a legenda de volta. Puxe a ponta do clipe até onde o assunto do mangá acaba.">
          <Segmentos
            opcoes={[
              { valor: false, rotulo: 'Sai da tela' },
              { valor: true, rotulo: 'Fica um selo no canto' },
            ]}
            ativo={(v) => v === selo}
            onChange={(v) => selarSpoiler(o.id, v ? Infinity : null)}
          />
          {selo && (
            <Botaozinho onClick={() => selarSpoiler(o.id, useProject.getState().playhead)} title="O selo sai da tela onde a agulha está agora">
              <MapPin size={11} strokeWidth={1.75} /> O selo acaba na agulha
            </Botaozinho>
          )}
        </Grupo>
        <SomDoTexto id={o.id} bate={BATE_SEC} />
      </Coluna>
    </Colunas>
  )
}

/** A miniatura do botao: o quadrinho com a palavra batida. */
export function AmostraDoSpoiler() {
  return (
    <span className="relative grid size-full place-items-center bg-[#fbf8f1]" style={{ backgroundImage: 'radial-gradient(#0c0b0f 28%, transparent 30%)', backgroundSize: '4px 4px' }}>
      <span className="absolute inset-[2px] border border-[#0c0b0f]" />
      <span className="-rotate-6 bg-[#e8192c] px-1 text-[9px] font-black leading-[14px] tracking-tight text-white outline outline-1 outline-[#0c0b0f]">SPOILER</span>
    </span>
  )
}
