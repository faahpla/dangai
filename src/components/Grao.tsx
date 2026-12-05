import { useState } from 'react'
import { Film } from 'lucide-react'
import { GRAO_PADRAO, NOME_DO_TAMANHO, TAMANHOS_DO_GRAO, type Grao } from '@shared/grao'
import { useProject } from '@/store/project'
import { escolherGrao } from '@/store/grao'
import { botaoDaBarra } from './barra'
import { Botaozinho, Deslizante, Linha, Segmentos } from './painel'

/**
 * (2.22) O GRAO DE FILME do video inteiro: ligar, quanto aparece e o tamanho
 * do grao. Vale para o video todo (preview e MP4 iguais) e vira o padrao dos
 * proximos projetos. Ver shared/grao.ts.
 */

const ESTILOS: { nome: string; grao: Grao; dica: string }[] = [
  { nome: 'Sutil', grao: { intensidade: 0.2, tamanho: 'fino' }, dica: 'Quase não se vê: só tira o liso do digital' },
  { nome: 'Filme', grao: { intensidade: 0.35, tamanho: 'medio' }, dica: 'O grão de cinema, o equilíbrio' },
  { nome: 'Forte', grao: { intensidade: 0.6, tamanho: 'grosso' }, dica: 'Granulado aparente, clima de filme antigo' },
]

/** Os controles, iguais no balao da barra e no painel do video. */
export function ControlesDoGrao() {
  const grao = useProject((s) => s.grao)
  const atual = grao ?? GRAO_PADRAO
  const mudar = (patch: Partial<Grao>): void => escolherGrao({ ...atual, ...patch })

  return (
    <div className="flex flex-col gap-2">
      <Linha label="Grão">
        <Botaozinho active={grao !== null} onClick={() => escolherGrao(grao ? null : atual)} title="Ligar ou desligar o grão no vídeo">
          {grao ? 'Ligado' : 'Desligado'}
        </Botaozinho>
      </Linha>
      <Linha label="Estilo">
        <Segmentos
          opcoes={ESTILOS.map((e) => ({ valor: e.nome, rotulo: e.nome, title: e.dica }))}
          ativo={(nome) => {
            const e = ESTILOS.find((x) => x.nome === nome)
            return !!grao && !!e && Math.abs(e.grao.intensidade - grao.intensidade) < 0.005 && e.grao.tamanho === grao.tamanho
          }}
          onChange={(nome) => {
            const e = ESTILOS.find((x) => x.nome === nome)
            if (e) escolherGrao(e.grao)
          }}
        />
      </Linha>
      <Linha label="Intensidade">
        <Deslizante
          valor={atual.intensidade}
          min={0.05}
          max={1}
          step={0.01}
          padrao={GRAO_PADRAO.intensidade}
          texto={`${Math.round(atual.intensidade * 100)}%`}
          dica="Quanto o grão aparece"
          onChange={(v) => mudar({ intensidade: v })}
          digitar={{
            numero: Math.round(atual.intensidade * 100),
            aplicar: (n) => mudar({ intensidade: Math.min(1, Math.max(0.01, n / 100)) }),
          }}
        />
      </Linha>
      <Linha label="Tamanho">
        <Segmentos
          opcoes={TAMANHOS_DO_GRAO.map((t) => ({ valor: t, rotulo: NOME_DO_TAMANHO[t] }))}
          ativo={(t) => atual.tamanho === t}
          onChange={(tamanho) => mudar({ tamanho })}
        />
      </Linha>
      <p className="text-[10px] leading-snug text-ink-3">
        Vale para o vídeo todo, por baixo da legenda e da marca. O próximo projeto já nasce com este grão. Na prévia
        pequena o grão quase some: confira em tela cheia (F) ou com o zoom da prévia.
      </p>
    </div>
  )
}

/** O botao "Grao" da barra de cima, com o balao dos controles. */
export function BotaoDoGrao() {
  const grao = useProject((s) => s.grao)
  const [aberto, setAberto] = useState(false)
  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setAberto((v) => !v)}
        title="Grão de filme no vídeo inteiro"
        aria-label="Grão"
        aria-pressed={aberto}
        className={botaoDaBarra(aberto ? 'aberto' : grao ? 'ligado' : 'normal')}
      >
        <Film size={14} strokeWidth={1.5} />
        <span className="group-data-[compacto]/barra:hidden">
          Grão{grao ? ` ${Math.round(grao.intensidade * 100)}%` : ''}
        </span>
      </button>
      {aberto && (
        <>
          <div className="fixed inset-0 z-40" onPointerDown={() => setAberto(false)} />
          <div className="glass enter absolute top-[calc(100%+6px)] left-0 z-50 flex w-[300px] flex-col gap-2 rounded-md p-3" data-grao="menu">
            <span className="text-[10px] uppercase tracking-wide text-ink-3">Grão de filme</span>
            <ControlesDoGrao />
          </div>
        </>
      )}
    </div>
  )
}
