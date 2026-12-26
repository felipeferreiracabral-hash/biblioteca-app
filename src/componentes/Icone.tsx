const DESENHOS = {
  busca: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13Zm4.7 11.2L20 20',
  fechar: 'M6 6l12 12M18 6 6 18',
  voltar: 'M14.5 5 8 12l6.5 7',
  filtros: 'M4 7h9m5 0h2M4 17h2m5 0h9M15.5 4.5v5M8.5 14.5v5',
  ajustes: 'M5 4v7m0 4v5M3 15h4M12 4v3m0 4v9M10 7h4M19 4v9m0 4v3M17 17h4',
  atencao: 'M12 4 3 19.5h18L12 4Zm0 6v4.5m0 2.2v.3',
}

export function Icone({ nome }: { nome: keyof typeof DESENHOS }) {
  return (
    <svg className="icone" viewBox="0 0 24 24" aria-hidden="true">
      <path d={DESENHOS[nome]} />
    </svg>
  )
}
