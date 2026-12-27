import { useCallback, useMemo, useState } from 'react'
import { Aviso } from '../componentes/Aviso.tsx'
import { Barra } from '../componentes/Barra.tsx'
import { CampoDeTexto } from '../componentes/Campos.tsx'
import { useRegistrar } from '../componentes/Envio.tsx'
import { EscolherLivros } from '../componentes/EscolherLivros.tsx'
import { Ligacao } from '../componentes/Ligacao.tsx'
import { useAcervo } from '../dados/acervo.ts'
import { alternarOpcao, CONSULTA_VAZIA } from '../dominio/filtros.ts'
import { valoresUsados } from '../dominio/formulario.ts'
import type { Livro } from '../dominio/livro.ts'
import { contarLivros } from '../dominio/rotulos.ts'
import { enderecoDoAcervo, ENDERECOS, voltar } from '../rota.ts'

export function Lugares() {
  const { porId } = useAcervo()
  const { lugares, sem } = useMemo(() => {
    const contagem = new Map<string, number>()
    let sem = 0
    for (const l of porId.values()) {
      if (l.local) contagem.set(l.local, (contagem.get(l.local) ?? 0) + 1)
      else sem++
    }
    return { lugares: [...contagem].sort(([a], [b]) => a.localeCompare(b, 'pt-BR', { numeric: true })), sem }
  }, [porId])
  return (
    <>
      <Barra titulo="Lugares na casa" />
      <main className="conteudo editor">
        <Aviso />
        {!lugares.length && (
          <p className="vazio">
            Dê um nome a cada lugar, como “Sala, prateleira 2”, e marque os livros que ficam nele. Depois, a tela do livro mostra onde ele está.
          </p>
        )}
        <ul className="ranking">
          {lugares.map(([nome, n]) => (
            <li key={nome}>
              <Ligacao para={enderecoDoAcervo({ ...alternarOpcao(CONSULTA_VAZIA, 'local', nome), ordem: 'titulo' })}>
                <span className="ranking-nome">
                  {nome}
                  <span className="quantidade">{contarLivros(n)}</span>
                </span>
              </Ligacao>
            </li>
          ))}
        </ul>
        {lugares.length > 0 && sem > 0 && <p className="nota">{contarLivros(sem)} ainda sem lugar.</p>}
      </main>
      <footer className="rodape">
        <Ligacao para={`${ENDERECOS.lugares}/guardar`} className="botao-principal">
          Guardar livros em um lugar
        </Ligacao>
      </footer>
    </>
  )
}

export function Guardar() {
  const { porId } = useAcervo()
  const [local, setLocal] = useState('')
  const [erro, setErro] = useState('')
  const [marcados, setMarcados] = useState<Set<string>>(() => new Set())
  const [todos, setTodos] = useState(false)
  const [salvando, setSalvando] = useState(false)
  const [registrar, falha] = useRegistrar()
  const usados = useMemo(() => valoresUsados(porId.values(), ['local']), [porId])
  const serve = useCallback((l: Livro) => todos || !l.local, [todos])
  return (
    <>
      <Barra titulo="Guardar livros" />
      <main className="conteudo editor">
        <div className="formulario">
          <CampoDeTexto
            nome="local"
            rotulo="Lugar"
            valor={local}
            erro={erro}
            sugestoes={usados}
            aoMudar={(v) => {
              setLocal(v)
              setErro('')
            }}
            ajuda={<p className="nota">Por exemplo: Sala, prateleira 2.</p>}
          />
          <label className="marcar">
            <input type="checkbox" checked={todos} onChange={(e) => setTodos(e.target.checked)} />
            Mostrar também os que já têm lugar
          </label>
        </div>
        <EscolherLivros marcados={marcados} aoMudar={setMarcados} serve={serve} detalhe={(l) => l.local} />
      </main>
      <footer className="rodape">
        {falha && (
          <p className="erro" role="alert">
            {falha}
          </p>
        )}
        <button
          type="button"
          className="botao-principal"
          disabled={!marcados.size || salvando}
          onClick={async () => {
            const nome = local.replace(/\s+/g, ' ').trim()
            if (!nome) {
              setErro('Diga onde estes livros ficam.')
              document.querySelector<HTMLElement>('[name="local"]')?.focus()
              return
            }
            setSalvando(true)
            const guardou = await registrar({
              tipo: 'varios',
              livroId: `varios:${crypto.randomUUID()}`,
              titulo: `${contarLivros(marcados.size)} em ${nome}`,
              livros: [...marcados],
              mudancas: { local: nome },
            })
            setSalvando(false)
            if (guardou) voltar()
          }}
        >
          {marcados.size ? `Guardar ${contarLivros(marcados.size)}` : 'Marque os livros'}
        </button>
      </footer>
    </>
  )
}
