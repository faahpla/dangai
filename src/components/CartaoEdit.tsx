import { CARTAO_PADRAO, ENTRADAS_DO_CARTAO, ESCALA_DO_CARTAO, type Cartao, type EntradaDoCartao } from '@shared/cartao'
import type { SobreposicaoSalva } from '@shared/contract'
import { useProject } from '@/store/project'
import { LegendaDoClipe, VerAnimacao } from './MotionEdit'
import { Botaozinho, Deslizante, Grupo, Linha, Segmentos } from './painel'

/**
 * (2.24) O CARTAO no painel do clipe: o print vira um objeto com cantos,
 * sombra e perspectiva. Ligar encolhe um pouco o clipe que enche a tela (a
 * borda precisa aparecer); desligar devolve o tamanho.
 */
const NOME_DA_ENTRADA: Record<EntradaDoCartao, { nome: string; dica: string }> = {
  subir: { nome: 'Subir', dica: 'Sobe deitado e se levanta' },
  girar: { nome: 'Girar', dica: 'Entra de lado, virando para a câmera' },
  aproximar: { nome: 'Aproximar', dica: 'Vem do fundo' },
  nenhuma: { nome: 'Nenhuma', dica: 'Já aparece no lugar' },
}

export function CartaoEdit({ o, alvos }: { o: SobreposicaoSalva; alvos: readonly string[] }) {
  const ajustar = useProject((s) => s.ajustarSobreposicao)
  const c = o.cartao
  const paraCada = (f: (x: SobreposicaoSalva) => Parameters<typeof ajustar>[1]): void => {
    const todos = useProject.getState().sobreposicoes
    for (const id of alvos.length > 0 ? alvos : [o.id]) {
      const x = todos.find((y) => y.id === id)
      if (x && (x.tipo === 'image' || x.tipo === 'video')) ajustar(id, f(x))
    }
  }
  const mudar = (patch: Partial<Cartao>): void => paraCada((x) => ({ cartao: { ...CARTAO_PADRAO, ...x.cartao, ...patch } }))
  const alternar = (): void =>
    paraCada((x) =>
      c
        ? { cartao: undefined, semLegenda: undefined, ...(x.escala === ESCALA_DO_CARTAO && !x.chaves ? { escala: 1 } : {}) }
        : { cartao: x.cartao ?? CARTAO_PADRAO, semLegenda: true, ...(x.escala === 1 && !x.chaves ? { escala: ESCALA_DO_CARTAO } : {}) },
    )

  return (
    <Grupo
      titulo="Cartão"
      dica="Para prints, posts, capas e fotos: cantos redondos, sombra, perspectiva e um balanço lento. O marca-texto e o círculo (em Efeitos) inclinam junto."
      acao={c ? <VerAnimacao o={o} /> : undefined}
    >
      <Linha label="Cartão">
        <Botaozinho active={!!c} onClick={alternar} title="Deixa de ser uma imagem colada e vira um objeto na cena">
          {c ? 'Ligado' : 'Transformar em cartão'}
        </Botaozinho>
      </Linha>
      {c && (
        <>
          <Linha label="Entrada">
            <Segmentos
              opcoes={ENTRADAS_DO_CARTAO.map((e) => ({ valor: e, rotulo: NOME_DA_ENTRADA[e].nome, title: NOME_DA_ENTRADA[e].dica }))}
              ativo={(e) => c.entrada === e}
              onChange={(entrada) => mudar({ entrada })}
            />
          </Linha>
          <Linha label="Saída">
            <Botaozinho active={c.sair} onClick={() => mudar({ sair: !c.sair })} title="Desligado, o cartão some no corte">
              {c.sair ? 'Sai animado' : 'Some no corte'}
            </Botaozinho>
          </Linha>
          <Linha label="Legenda">
            <LegendaDoClipe valor={o.semLegenda ?? false} onChange={(semLegenda) => paraCada(() => ({ semLegenda }))} />
          </Linha>
          <Linha label="De lado" title="A perspectiva para a esquerda ou para a direita">
            <Deslizante valor={c.inclinar} min={-35} max={35} step={1} padrao={CARTAO_PADRAO.inclinar} texto={`${Math.round(c.inclinar)}°`} onChange={(inclinar) => mudar({ inclinar })} />
          </Linha>
          <Linha label="Para trás" title="O quanto o cartão deita">
            <Deslizante valor={c.tombar} min={-35} max={35} step={1} padrao={CARTAO_PADRAO.tombar} texto={`${Math.round(c.tombar)}°`} onChange={(tombar) => mudar({ tombar })} />
          </Linha>
          <Linha label="Balanço" title="O movimento lento enquanto ele está na tela">
            <Deslizante valor={c.flutuar} min={0} max={1} step={0.01} padrao={CARTAO_PADRAO.flutuar} texto={`${Math.round(c.flutuar * 100)}%`} onChange={(flutuar) => mudar({ flutuar })} />
          </Linha>
          <Linha label="Fundo" title="Desfoca e escurece o vídeo atrás do cartão">
            <Deslizante valor={c.fundo} min={0} max={1} step={0.01} padrao={CARTAO_PADRAO.fundo} texto={c.fundo > 0 ? `${Math.round(c.fundo * 100)}%` : 'sem'} onChange={(fundo) => mudar({ fundo })} />
          </Linha>
          <Linha label="Cantos">
            <Deslizante valor={c.cantos} min={0} max={120} step={1} padrao={CARTAO_PADRAO.cantos} texto={`${Math.round(c.cantos)}`} onChange={(cantos) => mudar({ cantos })} />
          </Linha>
          <Linha label="Sombra">
            <Deslizante valor={c.sombra} min={0} max={1} step={0.01} padrao={CARTAO_PADRAO.sombra} texto={`${Math.round(c.sombra * 100)}%`} onChange={(sombra) => mudar({ sombra })} />
          </Linha>
        </>
      )}
    </Grupo>
  )
}
