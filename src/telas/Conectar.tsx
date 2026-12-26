import { ComoCriarChave, FormAcesso } from '../componentes/FormAcesso.tsx'

export function Conectar() {
  return (
    <>
      <header className="abertura">
        <h1>Biblioteca Pessoal</h1>
        <p>Conecte este aparelho ao repositório privado onde estão os seus livros.</p>
      </header>
      <main className="conteudo">
        <FormAcesso botao="Conectar" />
        <ComoCriarChave />
        <p className="nota">A chave fica só neste aparelho e é enviada apenas ao GitHub.</p>
      </main>
    </>
  )
}
