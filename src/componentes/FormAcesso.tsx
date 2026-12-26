import { useState, type FormEvent } from 'react'
import { conectar, useAcervo } from '../dados/acervo.ts'
import { donoValido, ErroDeAcesso, REPOSITORIO } from '../dados/github.ts'

export function FormAcesso({ botao, aoConectar }: { botao: string; aoConectar?: () => void }) {
  const { dono: donoAtual } = useAcervo()
  const [dono, setDono] = useState(donoAtual)
  const [chave, setChave] = useState('')
  const [visivel, setVisivel] = useState(false)
  const [erro, setErro] = useState('')
  const [enviando, setEnviando] = useState(false)

  async function enviar(evento: FormEvent) {
    evento.preventDefault()
    const usuario = dono.trim().replace(/^@/, '')
    const segredo = chave.trim()
    if (!donoValido(usuario)) return setErro('Digite só o nome de usuário do GitHub, sem espaços nem endereço.')
    // Outros caracteres não cabem em um cabeçalho e fariam o pedido falhar sem explicação.
    if (!/^[\w-]+$/.test(segredo)) return setErro('Cole a chave de acesso inteira. Ela começa com github_pat_.')
    setErro('')
    setEnviando(true)
    try {
      await conectar({ dono: usuario, chave: segredo })
      setChave('')
      aoConectar?.()
    } catch (e) {
      setErro(e instanceof ErroDeAcesso ? e.message : 'Não foi possível conectar. Tente de novo.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form className="formulario" onSubmit={enviar} noValidate>
      <label>
        Usuário do GitHub
        <input
          value={dono}
          onChange={(e) => setDono(e.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
        />
      </label>
      <label>
        Chave de acesso
        <input
          type={visivel ? 'text' : 'password'}
          value={chave}
          onChange={(e) => setChave(e.target.value)}
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="off"
          spellCheck={false}
        />
      </label>
      <label className="marcar">
        <input type="checkbox" checked={visivel} onChange={(e) => setVisivel(e.target.checked)} />
        Mostrar a chave
      </label>
      {erro && (
        <p className="erro" role="alert">
          {erro}
        </p>
      )}
      <button type="submit" className="botao-principal" disabled={enviando}>
        {enviando ? 'Baixando os livros…' : botao}
      </button>
    </form>
  )
}

export function ComoCriarChave() {
  return (
    <details className="ajuda">
      <summary>Como criar a chave de acesso</summary>
      <ol>
        <li>
          Abra{' '}
          <a href="https://github.com/settings/personal-access-tokens/new" target="_blank" rel="noopener noreferrer">
            a página de nova chave no GitHub
          </a>
          . Pelo menu: foto do perfil, Settings, Developer settings, Personal access tokens, Fine-grained tokens,
          Generate new token.
        </li>
        <li>Em Token name, escreva Biblioteca Pessoal. Em Expiration, escolha a validade.</li>
        <li>
          Em Repository access, marque Only select repositories e escolha só <strong>{REPOSITORIO}</strong>.
        </li>
        <li>
          Em Permissions, adicione <strong>Contents</strong> e <strong>Issues</strong>, as duas com Read and write.
        </li>
        <li>Toque em Generate token, copie a chave e cole aqui. O GitHub só a mostra uma vez.</li>
      </ol>
    </details>
  )
}
