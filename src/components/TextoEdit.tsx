import { useEffect, useRef } from 'react'
import { AlignCenter, AlignLeft, AlignRight, Bold, CaseUpper, Highlighter, Quote, Volume2, VolumeX } from 'lucide-react'
import { TEXTO_PADRAO, tocaDaSobreposicao, type SobreposicaoSalva, type TextoDoClipe } from '@shared/contract'
import { JEITOS_DO_TEXTO } from '@shared/texto'
import { alternarMusicaNoTexto, musicaParadaNoTexto } from '@/store/musica'
import { useProject } from '@/store/project'
import { resolverFonte } from '@/store/projeto/estilo'
import { lembrarSom, porSomNoTexto, tirarSomDoTexto } from '@/store/texto-na-palavra'
import { AMOSTRA_DO_JEITO } from './BotoesDaMescla'
import { Botaozinho, Coluna, Deslizante, Grupo, Linha, Segmentos } from './painel'
import { EscolherFonte } from './EscolherFonte'
import { SeletorDeCor } from './SeletorDeCor'

/**
 * (2.21) O PAINEL DO TEXTO LIVRE: o que esta escrito, a letra, a cor, o
 * contorno, a tarja de fundo e como ele aparece. A posicao, o tamanho, o giro,
 * os fades e as transicoes sao os do clipe (as outras colunas do inspetor).
 *
 * Os ESTILOS PRONTOS sao os que mais aparecem em recap: branco com contorno,
 * amarelo de destaque, tarja preta, tarja branca, vermelho de alerta.
 */
/** O estilo pronto e o texto de sempre: sai da gigante, do brilho e da tela apagada. */
const COMUM: Partial<TextoDoClipe> = { letra: 'fonte', brilho: 0, tela: 0 }
const ESTILOS: { nome: string; patch: Partial<TextoDoClipe>; amostra: { cor: string; fundo?: string; contorno?: string } }[] = [
  {
    nome: 'Clássico',
    patch: { cor: '#ffffff', contorno: 8, corDoContorno: '#000000', sombra: 0.5, fundo: false, ...COMUM },
    amostra: { cor: '#ffffff', contorno: '#000000' },
  },
  {
    nome: 'Destaque',
    patch: { cor: '#ffd400', contorno: 8, corDoContorno: '#000000', sombra: 0.5, fundo: false, ...COMUM },
    amostra: { cor: '#ffd400', contorno: '#000000' },
  },
  {
    nome: 'Tarja preta',
    patch: { cor: '#ffffff', contorno: 0, sombra: 0, fundo: true, corDoFundo: '#000000', opacidadeDoFundo: 0.78, ...COMUM },
    amostra: { cor: '#ffffff', fundo: '#000000' },
  },
  {
    nome: 'Tarja branca',
    patch: { cor: '#111111', contorno: 0, sombra: 0, fundo: true, corDoFundo: '#ffffff', opacidadeDoFundo: 0.95, ...COMUM },
    amostra: { cor: '#111111', fundo: '#ffffff' },
  },
  {
    nome: 'Alerta',
    patch: { cor: '#ff2d3a', contorno: 8, corDoContorno: '#ffffff', sombra: 0.6, fundo: false, ...COMUM },
    amostra: { cor: '#ff2d3a', contorno: '#ffffff' },
  },
]

export function TextoEdit({ o, alvos, parte }: { o: SobreposicaoSalva; alvos: readonly string[]; parte: 'quadro' | 'estilo' }) {
  const ajustarUm = useProject((s) => s.ajustarSobreposicao)
  const fontes = useProject((s) => s.fontes)
  const fontesDoPc = useProject((s) => s.fontesDoPc)
  const t = o.texto ?? TEXTO_PADRAO
  const campo = useRef<HTMLTextAreaElement | null>(null)

  /*
   * TEXTO NOVO JA PEDE A ESCRITA: o "Texto" que ele nasce com fica todo
   * escolhido no campo, entao e so digitar por cima.
   */
  useEffect(() => {
    const el = campo.current
    if (!el || t.conteudo !== TEXTO_PADRAO.conteudo) return
    el.focus()
    el.select()
    // So quando troca de clipe: escrever nao pode roubar a selecao do campo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [o.id])

  /** A mudanca vale para todos os TEXTOS escolhidos (os outros clipes ficam de fora). */
  const mudar = (patch: Partial<TextoDoClipe>): void => {
    const todos = useProject.getState().sobreposicoes
    const ids = alvos.length > 0 ? alvos : [o.id]
    for (const id of ids) {
      const x = todos.find((y) => y.id === id)
      if (!x || x.tipo !== 'texto') continue
      // O conteudo e de cada um: so o principal muda o que esta escrito.
      if (patch.conteudo !== undefined && id !== o.id) continue
      const novo = { ...(x.texto ?? TEXTO_PADRAO), ...patch }
      ajustarUm(id, {
        texto: novo,
        ...(patch.conteudo !== undefined
          ? { fileName: novo.conteudo.split(/\r?\n/)[0]?.slice(0, 40) || 'Texto' }
          : {}),
      })
    }
  }

  /** O que ele diz enquanto o texto esta na tela. */
  const daFala = (): void => {
    const s = useProject.getState()
    const fim = o.at + tocaDaSobreposicao(o)
    const ditas = (s.transcript?.words ?? []).filter((p) => p.start >= o.at - 0.1 && p.start < fim - 0.08)
    if (ditas.length > 0) mudar({ conteudo: ditas.map((p) => p.text).join(' ').replace(/[.,;:]$/, '') })
  }

  /** Poe (ou tira) os asteriscos na palavra escolhida no campo; sem escolha, na que tem o cursor. */
  const destacar = (): void => {
    const el = campo.current
    if (!el) return
    let [a, b] = [el.selectionStart, el.selectionEnd]
    if (a === b) {
      while (a > 0 && !/\s/.test(t.conteudo[a - 1]!)) a--
      while (b < t.conteudo.length && !/\s/.test(t.conteudo[b]!)) b++
    }
    const pedaco = t.conteudo.slice(a, b)
    if (!pedaco.trim()) return
    const novo = pedaco.includes('*') ? pedaco.replace(/\*/g, '') : `*${pedaco}*`
    mudar({ conteudo: t.conteudo.slice(0, a) + novo + t.conteudo.slice(b), corDoDestaque: t.corDoDestaque ?? '#ffd400' })
  }

  const fonte = t.fonte ? resolverFonte(t.fonte, fontes, fontesDoPc) : null
  const bolinha = 'size-6 shrink-0 rounded-full border border-line-strong'

  if (parte === 'quadro') return (
    <>
      <Coluna>
        <Grupo titulo="Texto">
          <textarea
            ref={campo}
            value={t.conteudo}
            onChange={(e) => mudar({ conteudo: e.target.value })}
            onKeyDown={(e) => {
              // Esc sai do campo (e o proximo Esc solta o clipe, como sempre).
              if (e.key === 'Escape') e.currentTarget.blur()
            }}
            rows={2}
            spellCheck={false}
            placeholder="Escreva o texto"
            aria-label="O texto"
            className="w-full resize-y rounded-sm border border-line bg-elevated px-2 py-1.5 text-[13px] leading-snug text-ink placeholder:text-ink-3 focus:border-accent focus:outline-none"
          />
          <div className="flex gap-1">
            <Botaozinho onClick={daFala} title="Escreve aqui o que você está dizendo enquanto este texto aparece">
              <Quote size={11} strokeWidth={1.75} />
              Usar a fala
            </Botaozinho>
            <Botaozinho onClick={destacar} title="Pinta a palavra do cursor (ou o que estiver selecionado) na cor de destaque. No texto ela fica entre *asteriscos*.">
              <Highlighter size={11} strokeWidth={1.75} />
              Destacar palavra
            </Botaozinho>
          </div>
          <Linha label="Letra">
            <Segmentos
              opcoes={[
                { valor: 'fonte' as const, rotulo: 'Da lista', title: 'Uma das fontes do seu PC' },
                { valor: 'limpa' as const, rotulo: 'Limpa', title: 'A letra lisa que vem no app' },
                { valor: 'alta' as const, rotulo: 'Gigante', title: 'A letra que estica até encher a tela' },
              ]}
              ativo={(v) => t.letra === v}
              onChange={(letra) => mudar({ letra })}
            />
            {t.letra === 'limpa' && (
              <Botaozinho active={t.negrito} onClick={() => mudar({ negrito: !t.negrito })} title="Negrito">
                <Bold size={12} strokeWidth={2} />
              </Botaozinho>
            )}
          </Linha>
          {t.letra === 'fonte' && <EscolherFonte
            de={{
              fonte,
              estilo: { negrito: t.negrito, italico: t.italico, forcarNegrito: false },
              escolher: (nome) => mudar({ fonte: nome ?? '' }),
              mudarEstilo: (p) =>
                mudar({ ...(p.negrito !== undefined ? { negrito: p.negrito } : {}), ...(p.italico !== undefined ? { italico: p.italico } : {}) }),
              semForcar: true,
            }}
          />}
          {t.letra === 'alta' ? (
          <Linha label="Altura" title="Até onde o texto estica, em % da altura do vídeo">
            <Deslizante
              valor={t.altura}
              min={0.15}
              max={1}
              step={0.01}
              padrao={TEXTO_PADRAO.altura}
              texto={`${Math.round(t.altura * 100)}%`}
              onChange={(v) => mudar({ altura: v })}
            />
          </Linha>
          ) : (
          <Linha label="Tamanho">
            <Deslizante
              valor={t.tamanho}
              min={20}
              max={320}
              step={1}
              padrao={TEXTO_PADRAO.tamanho}
              texto={`${Math.round(t.tamanho)}`}
              onChange={(v) => mudar({ tamanho: v })}
              digitar={{ numero: Math.round(t.tamanho), aplicar: (n) => mudar({ tamanho: Math.min(600, Math.max(8, n)) }) }}
            />
          </Linha>
          )}
          <Linha label="Cor">
            <SeletorDeCor cor={t.cor} onChange={(cor) => mudar({ cor })} titulo="Cor do texto" className={bolinha} style={{ background: t.cor }} />
            {t.corDoDestaque && (
              <SeletorDeCor
                cor={t.corDoDestaque}
                onChange={(corDoDestaque) => mudar({ corDoDestaque })}
                titulo="Cor da palavra destacada"
                className={bolinha}
                style={{ background: t.corDoDestaque }}
              />
            )}
            {t.letra !== 'alta' && <div className="flex flex-1 justify-end gap-1">
              <Segmentos
                opcoes={[
                  { valor: 'esquerda' as const, rotulo: <AlignLeft size={12} strokeWidth={1.75} />, title: 'Alinhar à esquerda' },
                  { valor: 'centro' as const, rotulo: <AlignCenter size={12} strokeWidth={1.75} />, title: 'Centralizar' },
                  { valor: 'direita' as const, rotulo: <AlignRight size={12} strokeWidth={1.75} />, title: 'Alinhar à direita' },
                ]}
                ativo={(v) => t.alinhar === v}
                onChange={(alinhar) => mudar({ alinhar })}
              />
              <Botaozinho active={t.maiusculas} onClick={() => mudar({ maiusculas: !t.maiusculas })} title="Tudo em maiúsculas">
                <CaseUpper size={13} strokeWidth={1.5} />
              </Botaozinho>
            </div>}
          </Linha>
          <Linha label="Largura" title="Até onde a linha vai antes de quebrar, em % da largura do vídeo">
            <Deslizante
              valor={t.largura}
              min={0.2}
              max={1}
              step={0.01}
              padrao={TEXTO_PADRAO.largura}
              texto={`${Math.round(t.largura * 100)}%`}
              onChange={(v) => mudar({ largura: v })}
            />
          </Linha>
          {t.letra !== 'alta' && <Linha label="Entrelinha">
            <Deslizante
              valor={t.entrelinha}
              min={0.8}
              max={1.8}
              step={0.05}
              padrao={TEXTO_PADRAO.entrelinha}
              texto={t.entrelinha.toFixed(2)}
              onChange={(v) => mudar({ entrelinha: v })}
            />
          </Linha>}
        </Grupo>
      </Coluna>

      <Coluna>
        <Grupo titulo="Na palavra">
          <div className="grid grid-cols-4 gap-1.5">
            {JEITOS_DO_TEXTO.map((j) => (
              <button
                key={j.id}
                type="button"
                data-jeito={j.id}
                onClick={() => {
                  mudar(j.patch)
                  for (const id of alvos.length > 0 ? alvos : [o.id]) ajustarUm(id, { semLegenda: true })
                }}
                title={j.dica}
                className="flex h-14 flex-col items-center justify-center gap-1 overflow-hidden rounded-sm border border-line bg-[#2a2a2e] hover:border-line-strong"
              >
                <span className="grid h-7 w-full place-items-center overflow-hidden">{AMOSTRA_DO_JEITO[j.id]}</span>
                <span className="text-[9px] leading-none text-ink-3">{j.nome}</span>
              </button>
            ))}
          </div>
        </Grupo>
        <Grupo titulo="Estilos prontos">
          <div className="grid grid-cols-5 gap-1.5">
            {ESTILOS.map((e) => (
              <button
                key={e.nome}
                type="button"
                onClick={() => mudar(e.patch)}
                title={`Estilo ${e.nome}`}
                className="flex h-12 flex-col items-center justify-center gap-0.5 rounded-sm border border-line bg-[#2a2a2e] hover:border-line-strong"
              >
                <span
                  className="rounded-[3px] px-1.5 text-[15px] font-black leading-tight"
                  style={{
                    color: e.amostra.cor,
                    background: e.amostra.fundo,
                    WebkitTextStroke: e.amostra.contorno ? `3px ${e.amostra.contorno}` : undefined,
                    paintOrder: 'stroke fill',
                  }}
                >
                  Aa
                </span>
                <span className="text-[9px] text-ink-3">{e.nome}</span>
              </button>
            ))}
          </div>
        </Grupo>
        <SomDoTexto id={o.id} />
      </Coluna>
    </>
  )

  // A APARENCIA, na aba dela: junto com o resto o painel passava da altura (e ele nao quer rolar).
  return (
    <>
      <Coluna>
        <Grupo titulo="Contorno, sombra e brilho">
          <Linha label="Contorno">
            <SeletorDeCor
              cor={t.corDoContorno}
              onChange={(corDoContorno) => mudar({ corDoContorno })}
              titulo="Cor do contorno"
              className={bolinha}
              style={{ background: t.corDoContorno }}
            />
            <Deslizante
              valor={t.contorno}
              min={0}
              max={24}
              step={0.5}
              padrao={TEXTO_PADRAO.contorno}
              texto={t.contorno > 0 ? `${t.contorno}` : 'sem'}
              onChange={(v) => mudar({ contorno: v })}
            />
          </Linha>
          <Linha label="Sombra">
            <Deslizante
              valor={t.sombra}
              min={0}
              max={1}
              step={0.05}
              padrao={TEXTO_PADRAO.sombra}
              texto={t.sombra > 0 ? `${Math.round(t.sombra * 100)}%` : 'sem'}
              onChange={(v) => mudar({ sombra: v })}
            />
          </Linha>
          <Linha label="Brilho" title="A luz em volta da letra, na cor dela">
            <Deslizante
              valor={t.brilho}
              min={0}
              max={1}
              step={0.05}
              padrao={TEXTO_PADRAO.brilho}
              texto={t.brilho > 0 ? `${Math.round(t.brilho * 100)}%` : 'sem'}
              onChange={(v) => mudar({ brilho: v })}
            />
          </Linha>
        </Grupo>
      </Coluna>
      <Coluna>
        <Grupo titulo="Fundo">
          <Linha label="Apagar cena" title="Quanto a cena escurece atrás do texto. Em 100% a tela fica preta.">
            <Deslizante
              valor={t.tela}
              min={0}
              max={1}
              step={0.05}
              padrao={TEXTO_PADRAO.tela}
              texto={t.tela >= 1 ? 'preta' : t.tela > 0 ? `${Math.round(t.tela * 100)}%` : 'não'}
              onChange={(v) => mudar({ tela: v })}
            />
          </Linha>
          <Linha label="Tarja" title="Uma faixa atrás de cada linha do texto">
            <Botaozinho active={t.fundo} onClick={() => mudar({ fundo: !t.fundo })}>
              {t.fundo ? 'Com tarja' : 'Sem tarja'}
            </Botaozinho>
            {t.fundo && (
              <SeletorDeCor
                cor={t.corDoFundo}
                onChange={(corDoFundo) => mudar({ corDoFundo })}
                titulo="Cor da tarja"
                className={bolinha}
                style={{ background: t.corDoFundo }}
              />
            )}
          </Linha>
          {t.fundo && (
            <Linha label="Opacidade">
              <Deslizante
                valor={t.opacidadeDoFundo}
                min={0.1}
                max={1}
                step={0.05}
                padrao={TEXTO_PADRAO.opacidadeDoFundo}
                texto={`${Math.round(t.opacidadeDoFundo * 100)}%`}
                onChange={(v) => mudar({ opacidadeDoFundo: v })}
              />
            </Linha>
          )}
        </Grupo>
        <Grupo titulo="Animação do texto">
          <Segmentos
            opcoes={[
              { valor: 'nenhuma' as const, rotulo: 'Nenhuma', title: 'Aparece de uma vez' },
              { valor: 'digitar' as const, rotulo: 'Digitando', title: 'Letra a letra, como se alguém digitasse' },
              { valor: 'palavras' as const, rotulo: 'Palavras', title: 'Uma palavra de cada vez' },
              { valor: 'pop' as const, rotulo: 'Pop', title: 'Cresce com um pulinho' },
              { valor: 'fala' as const, rotulo: 'Na voz', title: 'Cada palavra aparece na hora em que você diz' },
              { valor: 'uma' as const, rotulo: 'Uma por vez', title: 'Só a palavra que está sendo dita fica na tela' },
              { valor: 'batida' as const, rotulo: 'Batida', title: 'Entra grande e assenta, como um golpe' },
            ]}
            ativo={(v) => t.animacao === v}
            onChange={(animacao) => mudar({ animacao })}
          />
        </Grupo>
      </Coluna>
    </>
  )
}

/** (2.31) O som que entra com o texto, e a musica que para enquanto ele esta na tela. */
export function SomDoTexto({ id, bate = 0 }: { id: string; bate?: number }) {
  const nome = useProject((s) => s.trilhas.find((t) => t.presoA?.id === id)?.fileName ?? null)
  const parada = useProject((s) => musicaParadaNoTexto(s, id))
  const escolher = async (): Promise<void> => {
    const r = await window.dangai.pickFiles()
    const som = r.ok ? r.value.find((c) => /\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(c)) : undefined
    if (som && (await porSomNoTexto(id, { path: som }, bate))) lembrarSom(som)
  }
  return (
    <Grupo titulo="Som">
      <div className="flex flex-wrap gap-1" data-som-do-texto>
        <Botaozinho active={nome === null} onClick={() => tirarSomDoTexto(id)} title="Este texto entra sem som">
          Sem som
        </Botaozinho>
        <Botaozinho active={nome === 'impact.mp3'} onClick={() => { lembrarSom(null); void porSomNoTexto(id, 'impacto', bate) }} title="Um golpe seco, na hora em que o texto aparece">
          Impacto
        </Botaozinho>
        <Botaozinho active={nome === 'whoosh.mp3'} onClick={() => void porSomNoTexto(id, 'passagem', bate)} title="Um vento passando">
          Passagem
        </Botaozinho>
        <Botaozinho active={nome !== null && nome !== 'impact.mp3' && nome !== 'whoosh.mp3'} onClick={() => void escolher()} title={nome ? `Tocando: ${nome}. Clique para trocar.` : 'Um som seu. Ele fica lembrado para os próximos textos.'}>
          <span className="max-w-[110px] truncate">{nome !== null && nome !== 'impact.mp3' && nome !== 'whoosh.mp3' ? nome : 'Escolher...'}</span>
        </Botaozinho>
      </div>
      <Botaozinho active={parada} onClick={() => alternarMusicaNoTexto(id)} title="A música faz silêncio enquanto o texto está na tela e volta no ponto certo">
        {parada ? <Volume2 size={11} strokeWidth={1.75} /> : <VolumeX size={11} strokeWidth={1.75} />}
        {parada ? 'Voltar a música' : bate > 0 ? 'Parar a música neste quadro' : 'Parar a música neste texto'}
      </Botaozinho>
    </Grupo>
  )
}
