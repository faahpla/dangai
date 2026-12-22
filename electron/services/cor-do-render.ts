/**
 * A COR DO ARQUIVO PRONTO (22/12).
 *
 * O render manda cada quadro em JPEG para o ffmpeg, e JPEG guarda a cor na conta
 * antiga (BT.601). O Remotion diz ao zscale que ela chega na nova (`matrixin=709`),
 * entao nada era convertido: o arquivo saia com os numeros da antiga e a etiqueta
 * da nova. Medido num ceu vermelho: 141,26,53 na previa e 150,37,51 no MP4 -- o
 * vermelho e o rosa puxavam para o laranja em todo video, desde a v0.2.
 *
 * Aqui a entrada passa a ser declarada como ela e. O resto do comando nao muda.
 */
export const FILTRO_DO_REMOTION = 'zscale=matrix=709:matrixin=709:range=limited'
export const FILTRO_CERTO = 'zscale=matrix=709:matrixin=470bg:range=limited'

/** `ffmpegOverride` do Remotion: vale para o quadro a quadro e para a montagem dos trechos. */
export function corCerta({ args }: { args: string[] }): string[] {
  return args.map((a) => (a === FILTRO_DO_REMOTION ? FILTRO_CERTO : a))
}
