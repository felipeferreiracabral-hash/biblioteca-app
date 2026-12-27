const DESENHOS = {
  busca: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Zm4.7 11.2L20 20',
  fechar: 'M6 6l12 12M18 6 6 18',
  voltar: 'M14.5 5 8 12l6.5 7',
  mais: 'M12 5v14M5 12h14',
  codigo: 'M4 6v12M7.5 6v12M10 6v12M14 6v12M16.5 6v12M20 6v12',
  diario: 'M12 6.5C10 5 7 4.5 3.5 4.5v13.5c3.5 0 6.5.5 8.5 2 2-1.5 5-2 8.5-2V4.5C17 4.5 14 5 12 6.5Zm0 0V20',
  filtros: 'M4 7h9m5 0h2M4 17h2m5 0h9M15.5 4.5v5M8.5 14.5v5',
  ajustes: 'M10.3 5.6L10.4 3.1L13.6 3.1L13.7 5.6L15.3 6.3L17.2 4.6L19.4 6.8L17.7 8.7L18.4 10.3L20.9 10.4L20.9 13.6L18.4 13.7L17.7 15.3L19.4 17.2L17.2 19.4L15.3 17.7L13.7 18.4L13.6 20.9L10.4 20.9L10.3 18.4L8.7 17.7L6.8 19.4L4.6 17.2L6.3 15.3L5.6 13.7L3.1 13.6L3.1 10.4L5.6 10.3L6.3 8.7L4.6 6.8L6.8 4.6L8.7 6.3ZM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
  atencao: 'M12 4 3 19.5h18L12 4Zm0 6v4.5m0 2.2v.3',
}

export function Icone({ nome }: { nome: keyof typeof DESENHOS }) {
  return (
    <svg className="icone" viewBox="0 0 24 24" aria-hidden="true">
      <path d={DESENHOS[nome]} />
    </svg>
  )
}
