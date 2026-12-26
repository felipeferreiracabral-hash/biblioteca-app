const comHora = new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
const soDia = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long', timeZone: 'UTC' })

export const momento = (instante: number) => comHora.format(instante).replace(', ', ' às ')

export function dia(iso: string): string {
  const data = new Date(iso.slice(0, 10))
  return Number.isNaN(data.getTime()) ? iso : soDia.format(data)
}
