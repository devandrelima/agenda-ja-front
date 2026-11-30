import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { PaginaEstabelecimentoPublico, ProximaEtapaPublica } from '../src/features/booking/PublicEstablishment'
import * as api from '../src/data/publicEstablishment'
import * as reviews from '../src/data/reviews'

vi.mock('../src/data/publicEstablishment', async (original) => ({ ...await original<typeof import('../src/data/publicEstablishment')>(), buscarEstabelecimentoPublico: vi.fn(), listarServicosPublicos: vi.fn() }))
vi.mock('../src/data/reviews')
const id = 'f8eb95f4-692a-4a9e-8873-fd0cd2b95311'
const negocio = { id: 4, publicId: id, nome: 'Salão Bela', categoria: 'Salão', localizacao: 'Centro', imagemUrl: null, logoUrl: null, horariosFuncionamento: Array.from({ length: 7 }, (_, i) => ({ turnos: i === 0 ? [{ inicio: '08:00', fim: '18:00' }] : [] })) }
const servico = { id: 2, nome: 'Corte', duracaoMinutos: 30, valor: 20, estabelecimentoId: 4 }
function abrir(etapa: 'servicos' | 'agendar', path = `/estabelecimento/${id}/${etapa}`) {
  render(<MemoryRouter initialEntries={[path]}><Routes><Route path="/estabelecimento/:estabelecimentoId/:etapa" element={<ProximaEtapaPublica etapa={etapa} />} /><Route path="/estabelecimento/:estabelecimentoId/agendar/profissional" element={<p>Escolha profissional</p>} /></Routes></MemoryRouter>)
}
beforeEach(() => { vi.resetAllMocks(); vi.mocked(api.buscarEstabelecimentoPublico).mockResolvedValue(negocio); vi.mocked(api.listarServicosPublicos).mockResolvedValue([servico]) })
afterEach(cleanup)

it('exibe horários e serviços públicos do estabelecimento', async () => {
  abrir('servicos')
  expect(await screen.findByRole('heading', { name: 'Horários de funcionamento' })).toBeInTheDocument()
  expect(screen.getByText('08:00 às 18:00')).toBeInTheDocument()
  expect(screen.getByRole('heading', { name: 'Corte' })).toBeInTheDocument()
  expect(screen.getByText(/R\$\s?20,00/)).toBeInTheDocument()
})

it('permite escolher serviço para agendar', async () => {
  const user = userEvent.setup()
  abrir('agendar')
  await user.click(await screen.findByRole('button', { name: /Corte/ }))
  expect(await screen.findByText('Escolha profissional')).toBeInTheDocument()
})

it('trata ausência de serviços e erros de carregamento', async () => {
  vi.mocked(api.listarServicosPublicos).mockResolvedValue([])
  abrir('servicos')
  expect(await screen.findByText('Nenhum serviço disponível no momento.')).toBeInTheDocument()
  cleanup()
  vi.mocked(api.buscarEstabelecimentoPublico).mockRejectedValue(new Error('Falha'))
  abrir('servicos')
  expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar os serviços.')
})

it('exibe página pública, notas e links para serviços e agendamento', async () => {
  vi.mocked(reviews.buscarResumoAvaliacoes).mockResolvedValue({ quantidade: 2, media: 4.5 })
  render(<MemoryRouter initialEntries={[`/estabelecimento/${id}`]}><Routes><Route path="/estabelecimento/:estabelecimentoId" element={<PaginaEstabelecimentoPublico />} /></Routes></MemoryRouter>)
  expect(await screen.findByRole('heading', { name: 'Salão Bela' })).toBeInTheDocument()
  expect(await screen.findByRole('link', { name: '2 avaliações' })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: /Ver horários e serviços/ })).toHaveAttribute('href', `/estabelecimento/${id}/servicos`)
  expect(screen.getByRole('link', { name: 'Fazer primeiro agendamento' })).toHaveAttribute('href', `/estabelecimento/${id}/agendar`)
})

it('rejeita identificador inválido da página pública', () => {
  render(<MemoryRouter initialEntries={['/estabelecimento/invalido']}><Routes><Route path="/estabelecimento/:estabelecimentoId" element={<PaginaEstabelecimentoPublico />} /></Routes></MemoryRouter>)
  expect(screen.getByRole('alert')).toHaveTextContent('Estabelecimento não encontrado.')
  expect(api.buscarEstabelecimentoPublico).not.toHaveBeenCalled()
})
