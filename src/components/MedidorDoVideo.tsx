import type { TipoDoMedidor, Trecho } from '@shared/medidor'
import { relogio } from '@shared/quadro'
import { useMedidor } from '@/store/medidor'
import { useProject } from '@/store/project'
import { Grupo } from './painel'

/**
 * (2.31) O EQUILIBRIO do video: o video inteiro em tres linhas (a arte, o som, a
 * calma), e so o que passou do ponto escrito embaixo. Clicar leva a agulha.
 */
const LINHAS: readonly { nome: string; dica: string; avisos: readonly TipoDoMedidor[] }[] = [
  { nome: 'Arte', dica: 'Textos, quadros e páginas em cima do anime', avisos: ['arte'] },
  { nome: 'Som', dica: 'Cada efeito sonoro (a música não conta)', avisos: ['som'] },
  { nome: 'Calma', dica: 'Onde a voz ou a música param, ou uma cena fica na tela', avisos: ['parado', 'respiro'] },
]
const A_VISTA = 3

export function MedidorDoVideo() {
  const m = useMedidor()
  const duracao = useProject((s) => s.audio?.durationSec ?? 0)
  const setPlayhead = useProject((s) => s.setPlayhead)
  if (!m) return null
  const p = (t: number): string => `${Math.min(100, Math.max(0, (t / Math.max(duracao, 0.1)) * 100))}%`
  const trechos: readonly (readonly Trecho[])[] = [m.artes, m.sons.map((s) => ({ de: s, ate: s })), m.calmas]
  const conta = (n: number, um: string, varios: string): string => (n === 0 ? `nenhum ${um}` : `${n} ${n === 1 ? um : varios}`)
  const sobram = m.avisos.length - A_VISTA
  return (
    <Grupo titulo="Equilíbrio" dica="Simples quando conta, editado quando explica, silêncio quando pesa. As linhas são o vídeo inteiro; em amarelo, onde passou do ponto.">
      <div className="grid grid-cols-[auto_1fr] items-center gap-x-2.5 gap-y-1.5" data-equilibrio={m.avisos.length}>
        {LINHAS.map((l, i) => (
          <div key={l.nome} className="contents">
            <span className="text-[11px] text-ink-3" title={l.dica}>{l.nome}</span>
            <div
              className="relative h-2.5 cursor-pointer overflow-hidden rounded-[3px] bg-elevated"
              title={`${l.dica}. Clique para levar a agulha.`}
              onClick={(e) => {
                const r = e.currentTarget.getBoundingClientRect()
                setPlayhead(((e.clientX - r.left) / r.width) * duracao)
              }}
            >
              {m.avisos.filter((a) => l.avisos.includes(a.tipo)).map((a) => (
                <span key={`${a.tipo}${a.de}`} className="absolute inset-y-0 bg-[#e8b65c]/35" style={{ left: p(a.de), width: p(a.ate - a.de) }} />
              ))}
              {trechos[i]!.map((t, n) => (
                <span key={n} className={`absolute inset-y-[2px] rounded-[1px] ${i === 2 ? 'bg-ink-2' : 'bg-accent'}`} style={{ left: p(t.de), width: `max(2px, ${p(t.ate - t.de)})` }} />
              ))}
              <Agulha duracao={duracao} />
            </div>
          </div>
        ))}
      </div>
      {m.avisos.length === 0 ? (
        <p className="text-[11px] leading-snug text-ink-3">
          Equilibrado: {conta(m.artes.length, 'texto ou arte', 'textos e artes')}, {conta(m.sons.length, 'som', 'sons')}, {conta(m.calmas.length, 'respiro', 'respiros')}.
        </p>
      ) : (
        <ul className="-mx-1 flex flex-col">
          {m.avisos.slice(0, A_VISTA).map((a) => (
            <li key={`${a.tipo}${a.de}`}>
              <button type="button" data-aviso={a.tipo} onClick={() => setPlayhead(a.de + 0.02)} title="Levar a agulha até lá" className="flex w-full items-baseline gap-2 rounded-sm px-1 py-0.5 text-left text-[11px] leading-snug text-ink-2 hover:bg-white/[0.04] hover:text-ink">
                <span className="tnum shrink-0 text-[#e8b65c]">{relogio(a.de)}</span>
                <span>{a.texto}</span>
              </button>
            </li>
          ))}
          {sobram > 0 && <li className="px-1 text-[11px] text-ink-3">e mais {sobram} (em amarelo nas linhas)</li>}
        </ul>
      )}
    </Grupo>
  )
}

/** So ela se redesenha enquanto o video toca. */
function Agulha({ duracao }: { duracao: number }) {
  const t = useProject((s) => s.playhead)
  return <span className="pointer-events-none absolute inset-y-0 w-px bg-ink" style={{ left: `${Math.min(100, (t / Math.max(duracao, 0.1)) * 100)}%` }} />
}
