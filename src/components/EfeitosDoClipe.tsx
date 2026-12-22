import { useRef } from 'react'
import { Crosshair, Eye, EyeOff, Plus, Trash2 } from 'lucide-react'
import { medidasDo } from '@shared/contract'
import {
  AREA_PADRAO,
  areaNoQuadro,
  DUR_PADRAO,
  EFEITOS_DE_CENSURA,
  EFEITOS_DE_DESTAQUE,
  ehDestaque,
  EM_PADRAO,
  NOME_DO_EFEITO,
  novoEfeito,
  type AreaDoEfeito,
  type EfeitoDoClipe,
  type TipoDeEfeito,
} from '@shared/efeitos'
import { useAreaAberta } from '@/store/motion'
import { useProject } from '@/store/project'
import { Botaozinho, Coluna, Deslizante, Grupo, Linha, Segmentos } from './painel'
import { SeletorDeCor } from './SeletorDeCor'

/**
 * EFEITOS DO CLIPE (27/11): "tem situacoes que preciso censurar alguma coisa e
 * nao consigo". Desfoque, mosaico e tarja, na tela toda ou so numa area -- a
 * area se arrasta no quadrinho (o canto de baixo a direita muda o tamanho) ou
 * pelos numeros.
 *
 * O mesmo grupo no bloco, no clipe da faixa de video e na camada de ajuste
 * (nessa, censura tudo o que esta embaixo). Ver shared/efeitos.ts.
 *
 * (17/12) Cada efeito e um cartao numa coluna, ao lado dos botoes: empilhados
 * num grupo so, o segundo efeito ja pedia rolar.
 */
export function EfeitosDoClipe({
  efeitos,
  onChange,
  dica,
  inicioSec,
  duracaoSec,
  empilhados = false,
}: {
  efeitos: readonly EfeitoDoClipe[] | undefined
  onChange: (efeitos: EfeitoDoClipe[]) => void
  dica?: string
  /** Onde o clipe comeca no video: o destaque novo entra na agulha, se ela estiver dentro dele. */
  inicioSec: number
  /** Quanto o clipe fica na tela: o destaque nunca nasce depois do fim. */
  duracaoSec: number
  /** Os botoes e os efeitos numa coluna so (o painel do bloco com os tres assuntos lado a lado). */
  empilhados?: boolean
}) {
  const lista = efeitos ?? []
  const mudar = (id: string, patch: Partial<EfeitoDoClipe>): void =>
    onChange(lista.map((e) => (e.id === id ? { ...e, ...patch } : e)))

  const novo = (tipo: TipoDeEfeito): void => {
    // Com a agulha ja dentro do clipe, o destaque entra nela; no comeco dele, um respiro depois.
    const naAgulha = useProject.getState().playhead - inicioSec
    const e = novoEfeito(tipo, naAgulha > EM_PADRAO && naAgulha < duracaoSec - 0.1 ? Math.round(naAgulha * 100) / 100 : EM_PADRAO)
    onChange([...lista, e])
    if (ehDestaque(tipo)) useAreaAberta.setState({ efeito: e.id })
  }
  const botao = (tipo: TipoDeEfeito): React.ReactNode => (
    <Botaozinho key={tipo} onClick={() => novo(tipo)} title={`Pôr ${NOME_DO_EFEITO[tipo].toLowerCase()}`}>
      <Plus size={11} strokeWidth={1.75} />
      {NOME_DO_EFEITO[tipo]}
    </Botaozinho>
  )

  const botoes = (
    <Grupo
      titulo={empilhados ? 'Efeitos' : 'Pôr um efeito'}
      dica={dica ?? 'Desfoque, mosaico ou tarja para censurar: na tela toda ou só numa área.'}
    >
      <Linha label="Apontar" title="Aparece desenhado, na hora que você escolher">
        <div className="flex flex-wrap gap-1">{EFEITOS_DE_DESTAQUE.map(botao)}</div>
      </Linha>
      <Linha label="Censurar">
        <div className="flex flex-wrap gap-1">{EFEITOS_DE_CENSURA.map(botao)}</div>
      </Linha>
      {lista.length === 0 && <p className="text-[11px] leading-snug text-ink-3">Nenhum efeito aqui ainda.</p>}
    </Grupo>
  )
  const cartoes = lista.map((e) => {
    const um = (
      <UmEfeito
        key={e.id}
        efeito={e}
        inicioSec={inicioSec}
        duracaoSec={duracaoSec}
        onChange={(patch) => mudar(e.id, patch)}
        onApagar={() => onChange(lista.filter((x) => x.id !== e.id))}
      />
    )
    return empilhados ? um : <Coluna key={e.id}>{um}</Coluna>
  })

  return empilhados ? (
    <Coluna>
      {botoes}
      {cartoes}
    </Coluna>
  ) : (
    <>
      <Coluna>{botoes}</Coluna>
      {cartoes}
    </>
  )
}

function UmEfeito({
  efeito: e,
  inicioSec,
  duracaoSec,
  onChange,
  onApagar,
}: {
  efeito: EfeitoDoClipe
  inicioSec: number
  duracaoSec: number
  onChange: (patch: Partial<EfeitoDoClipe>) => void
  onApagar: () => void
}) {
  const ligado = e.ligado !== false
  const area = e.area
  const destaque = ehDestaque(e.tipo)
  const ajustando = useAreaAberta((s) => s.efeito === e.id)
  return (
    <div data-efeito={e.tipo} className={['flex flex-col gap-2 rounded-lg bg-surface p-3', ligado ? '' : 'opacity-50'].join(' ')}>
      <div className="flex items-center gap-1.5">
        <span className="flex-1 text-[12px] font-medium text-ink">{NOME_DO_EFEITO[e.tipo]}</span>
        <button
          type="button"
          onClick={() => onChange({ ligado: !ligado })}
          title={ligado ? 'Desligar (sem apagar), para comparar' : 'Ligar de novo'}
          aria-label={ligado ? 'Desligar efeito' : 'Ligar efeito'}
          className="grid size-6 place-items-center rounded-sm text-ink-3 hover:bg-elevated hover:text-ink"
        >
          {ligado ? <Eye size={12} strokeWidth={1.6} /> : <EyeOff size={12} strokeWidth={1.6} />}
        </button>
        <button
          type="button"
          onClick={onApagar}
          title="Tirar o efeito"
          aria-label="Tirar o efeito"
          className="grid size-6 place-items-center rounded-sm text-ink-3 hover:bg-elevated hover:text-danger"
        >
          <Trash2 size={12} strokeWidth={1.6} />
        </button>
      </div>

      {e.tipo === 'tarja' ? (
        <Linha label="Cor">
          <input
            type="color"
            value={e.cor ?? '#000000'}
            onChange={(ev) => onChange({ cor: ev.target.value })}
            aria-label="Cor da tarja"
            className="h-6 w-10 cursor-pointer rounded-sm border border-line bg-elevated"
          />
          <span className="text-[11px] text-ink-3">{(e.cor ?? '#000000').toUpperCase()}</span>
        </Linha>
      ) : (
        <Linha
          label={
            e.tipo === 'mosaico'
              ? 'Quadrados'
              : e.tipo === 'circulo' || e.tipo === 'sublinhado'
                ? 'Espessura'
                : e.tipo === 'holofote'
                  ? 'Escurecer'
                  : 'Força'
          }
        >
          {destaque && e.tipo !== 'holofote' && (
            <SeletorDeCor
              cor={e.cor ?? '#ffe14d'}
              onChange={(cor) => onChange({ cor })}
              titulo="Cor do traço"
              className="size-6 shrink-0 rounded-full border border-line-strong"
              style={{ background: e.cor ?? '#ffe14d' }}
            />
          )}
          <Deslizante
            valor={e.forca}
            min={0}
            max={1}
            step={0.01}
            padrao={0.5}
            texto={`${Math.round(e.forca * 100)}%`}
            onChange={(v) => onChange({ forca: v })}
          />
        </Linha>
      )}

      {destaque && (
        <>
          <Linha label="Aparece" title="Quantos segundos depois do começo do clipe">
            <Deslizante
              valor={e.em ?? EM_PADRAO}
              min={0}
              max={Math.max(duracaoSec, 0.5)}
              step={0.05}
              padrao={EM_PADRAO}
              texto={`${(e.em ?? EM_PADRAO).toFixed(2).replace('.', ',')}s`}
              onChange={(em) => onChange({ em })}
            />
            <Botaozinho
              onClick={() => onChange({ em: Math.round(Math.min(Math.max(0, useProject.getState().playhead - inicioSec), Math.max(0, duracaoSec - 0.1)) * 100) / 100 })}
              title="Começa a desenhar onde a agulha está"
            >
              Na agulha
            </Botaozinho>
          </Linha>
          <Linha label="Leva" title="Quanto tempo o traço demora para se desenhar">
            <Deslizante
              valor={e.dur ?? DUR_PADRAO}
              min={0.1}
              max={4}
              step={0.05}
              padrao={DUR_PADRAO}
              texto={`${(e.dur ?? DUR_PADRAO).toFixed(2).replace('.', ',')}s`}
              onChange={(dur) => onChange({ dur })}
            />
          </Linha>
        </>
      )}
      {e.tipo === 'marca-texto' && (
        <>
          <Linha label="Linhas" title="Quantas linhas de texto a área cobre: a caneta corre uma de cada vez">
            <Segmentos
              opcoes={[1, 2, 3, 4, 5, 6].map((n) => ({ valor: n, rotulo: String(n) }))}
              ativo={(n) => (e.linhas ?? 1) === n}
              onChange={(linhas) => onChange({ linhas })}
            />
          </Linha>
          <Linha label="Print" title="Num print de tema escuro a tinta precisa clarear em vez de tingir">
            <Segmentos
              opcoes={[
                { valor: false, rotulo: 'Fundo claro' },
                { valor: true, rotulo: 'Fundo escuro' },
              ]}
              ativo={(v) => (e.escuro ?? false) === v}
              onChange={(escuro) => onChange({ escuro })}
            />
          </Linha>
        </>
      )}

      {!destaque && <Linha label="Onde">
        <Segmentos
          opcoes={[
            { valor: 'tudo' as const, rotulo: 'Tela toda' },
            { valor: 'area' as const, rotulo: 'Uma área' },
          ]}
          ativo={(v) => (v === 'area') === (area !== null)}
          onChange={(v) => onChange({ area: v === 'area' ? (area ?? AREA_PADRAO) : null })}
        />
      </Linha>}

      {area && (
        <>
          <Linha label="Área">
            <Botaozinho
              active={ajustando}
              onClick={() => useAreaAberta.setState({ efeito: ajustando ? null : e.id })}
              title="Mostra a área em cima do vídeo: arraste para mover, puxe os cantos para mudar o tamanho"
            >
              <Crosshair size={11} strokeWidth={1.75} />
              {ajustando ? 'Ajustando no vídeo' : 'Ajustar no vídeo'}
            </Botaozinho>
          </Linha>
          <div className="flex items-center gap-3">
          <AreaArrastavel area={area} onChange={(a) => onChange({ area: a })} tipo={e.tipo} />
          <div className="flex min-w-0 flex-1 flex-col gap-2">
          {(
            [
              ['x', 'Esquerda'],
              ['y', 'Topo'],
              ['w', 'Largura'],
              ['h', 'Altura'],
            ] as const
          ).map(([k, rotulo]) => (
            <Linha key={k} label={rotulo}>
              <Deslizante
                valor={area[k]}
                min={k === 'w' || k === 'h' ? 0.02 : 0}
                max={1}
                step={0.005}
                texto={`${Math.round(area[k] * 100)}%`}
                onChange={(v) => onChange({ area: areaNoQuadro({ ...area, [k]: v }) })}
              />
            </Linha>
          ))}
          </div>
          </div>
        </>
      )}
    </div>
  )
}

/**
 * O QUADRO EM MINIATURA com a area: arrastar o retangulo move, o canto de
 * baixo a direita muda o tamanho.
 */
function AreaArrastavel({
  area,
  onChange,
  tipo,
}: {
  area: AreaDoEfeito
  onChange: (a: AreaDoEfeito) => void
  tipo: EfeitoDoClipe['tipo']
}) {
  const formato = useProject((s) => s.formato)
  const { width, height } = medidasDo(formato)
  const quadro = useRef<HTMLDivElement | null>(null)
  const largura = width >= height ? 130 : 84
  const altura = (largura * height) / width

  const arrastar = (ev: React.PointerEvent, modo: 'mover' | 'tamanho'): void => {
    ev.preventDefault()
    ev.stopPropagation()
    const caixa = quadro.current?.getBoundingClientRect()
    if (!caixa) return
    const inicio = { x: ev.clientX, y: ev.clientY, area }
    const mexer = (m: PointerEvent): void => {
      const dx = (m.clientX - inicio.x) / caixa.width
      const dy = (m.clientY - inicio.y) / caixa.height
      const a = inicio.area
      onChange(
        areaNoQuadro(
          modo === 'mover'
            ? { ...a, x: a.x + dx, y: a.y + dy }
            : { ...a, w: Math.min(Math.max(a.w + dx, 0.02), 1 - a.x), h: Math.min(Math.max(a.h + dy, 0.02), 1 - a.y) },
        ),
      )
    }
    const soltar = (): void => {
      window.removeEventListener('pointermove', mexer)
      window.removeEventListener('pointerup', soltar)
    }
    window.addEventListener('pointermove', mexer)
    window.addEventListener('pointerup', soltar)
  }

  return (
    <div className="flex shrink-0 justify-center">
      <div
        ref={quadro}
        className="relative rounded-sm border border-line-strong bg-bg"
        style={{ width: largura, height: altura }}
        title="Arraste a área; o canto de baixo muda o tamanho"
      >
        <div
          onPointerDown={(ev) => arrastar(ev, 'mover')}
          className={[
            'absolute cursor-move rounded-[2px] border border-accent',
            tipo === 'tarja' ? 'bg-accent/40' : 'bg-accent/20',
          ].join(' ')}
          style={{
            left: `${area.x * 100}%`,
            top: `${area.y * 100}%`,
            width: `${area.w * 100}%`,
            height: `${area.h * 100}%`,
          }}
        >
          <span
            onPointerDown={(ev) => arrastar(ev, 'tamanho')}
            className="absolute -right-1 -bottom-1 size-2.5 cursor-nwse-resize rounded-[2px] bg-accent"
          />
        </div>
      </div>
    </div>
  )
}
