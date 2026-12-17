import { useProject } from '@/store/project'
import { LUGARES_DO_ROSTO, NOMES_DOS_LUGARES, type LugarDoRosto } from '@shared/rosto'

/**
 * O DESENHO de cada jeito de tela: o quadro no formato do video, o anime
 * hachurado e ele (cabeca e ombros) onde fica. Um desenho diz em um olhar o que
 * "eu embaixo" diz em duas palavras.
 */
export function DesenhoDoLugar({ lugar, deitado, className = '' }: { lugar: LugarDoRosto; deitado: boolean; className?: string }) {
  const W = deitado ? 32 : 18
  const H = deitado ? 18 : 32
  const caixa: [number, number, number, number] | null =
    lugar === 'cheio'
      ? [0, 0, W, H]
      : lugar === 'cima'
        ? [0, 0, W, H / 2]
        : lugar === 'baixo'
          ? [0, H / 2, W, H / 2]
          : lugar === 'esquerda'
            ? [0, 0, W / 2, H]
            : lugar === 'direita'
              ? [W / 2, 0, W / 2, H]
              : lugar === 'janela'
                ? deitado
                  ? [W - 9.5, H - 9, 8, 7.5]
                  : [W - 8.5, H - 15, 7, 9]
                : null
  const r = caixa ? Math.min(caixa[2], caixa[3]) : 0
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width={W} height={H} className={className} aria-hidden>
      <rect x="0" y="0" width={W} height={H} rx="2" className="fill-current" opacity={0.14} />
      {lugar !== 'cheio' && (
        // O anime: um brilho de quatro pontas no espaco que sobra.
        <path
          transform={`translate(${lugar === 'esquerda' ? W * 0.75 : lugar === 'direita' ? W / 4 : W / 2} ${lugar === 'cima' ? H * 0.75 : lugar === 'baixo' ? H / 4 : lugar === 'janela' && !deitado ? H * 0.3 : H / 2})`}
          d="M0 -4 L1.1 -1.1 L4 0 L1.1 1.1 L0 4 L-1.1 1.1 L-4 0 L-1.1 -1.1 Z"
          className="fill-current"
          opacity={0.75}
        />
      )}
      {caixa && (
        <g className="text-accent">
          <rect x={caixa[0]} y={caixa[1]} width={caixa[2]} height={caixa[3]} rx="1.5" className="fill-current" opacity={0.28} />
          <circle cx={caixa[0] + caixa[2] / 2} cy={caixa[1] + caixa[3] * 0.4} r={r * 0.17} className="fill-current" />
          <path
            d={`M${caixa[0] + caixa[2] / 2 - r * 0.32} ${caixa[1] + caixa[3]} v${-caixa[3] * 0.12} a${r * 0.32} ${r * 0.26} 0 0 1 ${r * 0.64} 0 v${caixa[3] * 0.12} Z`}
            className="fill-current"
          />
        </g>
      )}
    </svg>
  )
}

/** Os jeitos lado a lado. `valor` null = misturado (varios blocos) ou nenhum escolhido ainda. */
export function EscolhaDoLugar({
  valor,
  onEscolher,
  compacta = false,
  desligados,
}: {
  valor: LugarDoRosto | null
  onEscolher: (lugar: LugarDoRosto) => void
  compacta?: boolean
  desligados?: readonly LugarDoRosto[]
}) {
  const deitado = useProject((s) => s.formato) === 'long'
  return (
    <div role="radiogroup" aria-label="Onde você aparece" className={compacta ? 'flex flex-wrap gap-1' : 'grid grid-cols-4 gap-1'}>
      {LUGARES_DO_ROSTO.map((l) => (
        <button
          key={l}
          type="button"
          role="radio"
          aria-checked={valor === l}
          data-lugar={l}
          disabled={desligados?.includes(l)}
          onClick={(e) => {
            e.stopPropagation()
            onEscolher(l)
          }}
          title={`${NOMES_DOS_LUGARES[l].nome}: ${NOMES_DOS_LUGARES[l].dica}`}
          className={[
            'flex flex-col items-center justify-center gap-1 rounded-sm border transition-colors duration-150 disabled:opacity-30',
            compacta ? 'p-1' : 'min-w-0 px-0.5 py-1.5',
            valor === l ? 'border-accent bg-accent-dim text-ink' : 'border-line bg-elevated text-ink-3 hover:border-line-strong hover:text-ink',
          ].join(' ')}
        >
          <DesenhoDoLugar lugar={l} deitado={deitado} />
          {!compacta && <span className="text-[10px] leading-none">{NOMES_DOS_LUGARES[l].nome}</span>}
        </button>
      ))}
    </div>
  )
}
