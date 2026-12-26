import type { Livro } from '../src/dominio/livro.ts'

// Livros fictícios. Nunca use dados do acervo real neste repositório.
export const LIVROS: Livro[] = [
  {
    id: '1',
    titulo: 'O Farol Imaginário',
    subtitulo: 'Crônicas do litoral',
    autores: ['Ângela Exemplo'],
    tradutores: ['Túlio Modelo'],
    editora: 'Editora Coração',
    ano: 1998,
    paginas: 210,
    idiomas: ['pt'],
    idiomaOriginal: 'fr',
    tituloOriginal: 'Le Phare rêvé',
    isbn: '9780000000002',
    genero: 'Crônica',
    assuntos: ['Mar', 'Viagem'],
    categorias: ['Fiction'],
    etiquetas: ['emprestar'],
    status: 'lido',
    nota: 4.5,
    formato: 'brochura',
    descricao: 'Um naufrágio inesperado.',
    adicionadoEm: '2024-01-10',
    capa: 'capas/1.jpg',
  },
  {
    id: '2',
    titulo: 'Água de Outono',
    autores: ['Beto Farol'],
    editora: 'Modelo',
    ano: 2010,
    paginas: 90,
    idiomas: ['pt', 'grc'],
    genero: 'Romance',
    assuntos: ['Mar'],
    status: 'nao-lido',
    adicionadoEm: '2025-03-02',
    revisar: ['Autor a confirmar'],
  },
  { id: '3', titulo: 'Zebra', autores: ['Ângela Exemplo'], serie: 'Farol', genero: 'Romance', status: 'lendo' },
  { id: '4', titulo: 'zangão', status: 'nao-lido', ano: 1950, paginas: 700, idiomas: ['en'] },
]

/** Base grande e repetível, para medir tempo. */
export function gerarLivros(quantidade: number): Livro[] {
  const palavras = ['Farol', 'Coração', 'Outono', 'Memória', 'Sertão', 'Cidade', 'Relógio', 'Jardim', 'Silêncio', 'Ponte']
  return Array.from({ length: quantidade }, (_, i) => ({
    id: String(i),
    titulo: `${palavras[i % 10]} de ${palavras[(i * 7 + 3) % 10]} ${i}`,
    autores: [`Pessoa ${palavras[(i * 3) % 10]} ${i % 700}`],
    editora: `Editora ${i % 90}`,
    ano: 1930 + (i % 95),
    paginas: 60 + ((i * 37) % 900),
    idiomas: [i % 9 ? 'pt' : 'en'],
    genero: `Gênero ${i % 12}`,
    assuntos: [`Assunto ${i % 60}`, `Assunto ${(i * 5) % 60}`],
    status: i % 4 ? ('nao-lido' as const) : ('lido' as const),
    descricao: 'Descrição fictícia com várias palavras sobre a história. '.repeat(20),
  }))
}
