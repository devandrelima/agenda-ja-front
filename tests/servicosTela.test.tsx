import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ContextoAutenticacao } from '../src/app/authState'
import { Servicos } from '../src/features/provider/Services'
import * as api from '../src/data/services'

vi.mock('../src/data/services')
const sessao = { id: 1, nome: 'Ana', email: 'ana@teste.com', role: 'GESTOR', estabelecimentoId: 4 }
const corte = { id: 1, nome: 'Corte', duracaoMinutos: 30, valor: 20, estabelecimentoId: 4 }
function abrir() { render(<ContextoAutenticacao.Provider value={{ sessao, carregando: false, autenticar: vi.fn(), encerrar: vi.fn() }}><Servicos /></ContextoAutenticacao.Provider>) }
beforeEach(() => { vi.resetAllMocks(); vi.mocked(api.listarServicos).mockResolvedValue([corte]) })
afterEach(cleanup)

it('cadastra, edita e apaga um serviço após confirmação', async () => {
  const user = userEvent.setup()
  vi.mocked(api.cadastrarServico).mockResolvedValue({ ...corte, id: 2, nome: 'Barba' })
  vi.mocked(api.editarServico).mockResolvedValue({ ...corte, nome: 'Corte novo' })
  vi.mocked(api.desativarServico).mockResolvedValue()
  abrir()
  await user.click(await screen.findByRole('button', { name: 'Novo serviço' }))
  await user.type(screen.getByLabelText('Nome do serviço'), 'Barba')
  await user.type(screen.getByLabelText('Duração (minutos)'), '30')
  await user.type(screen.getByLabelText('Preço (R$)'), '20')
  await user.click(screen.getByRole('button', { name: 'Cadastrar serviço' }))
  expect(await screen.findByText('Serviço cadastrado com sucesso.')).toBeInTheDocument()
  expect(api.cadastrarServico).toHaveBeenCalledWith(4, { nome: 'Barba', duracaoMinutos: 30, valor: 20 })
  await user.click(screen.getByRole('button', { name: 'Editar Corte' }))
  await user.clear(screen.getByLabelText('Nome do serviço'))
  await user.type(screen.getByLabelText('Nome do serviço'), 'Corte novo')
  await user.click(screen.getByRole('button', { name: 'Salvar alterações' }))
  expect(await screen.findByText('Serviço atualizado com sucesso.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Editar Corte novo' }))
  await user.click(screen.getByRole('button', { name: 'Apagar' }))
  const dialogo = screen.getByRole('dialog', { name: 'Apagar serviço?' })
  await user.click(within(dialogo).getByRole('button', { name: 'Apagar serviço' }))
  expect(await screen.findByText('Serviço apagado com sucesso.')).toBeInTheDocument()
  expect(api.desativarServico).toHaveBeenCalledWith(4, 1)
})

it('informa erro de carregamento e permite tentar novamente', async () => {
  vi.mocked(api.listarServicos).mockRejectedValueOnce(new Error('Falha de rede'))
  const user = userEvent.setup()
  abrir()
  expect(await screen.findByRole('alert')).toHaveTextContent('Falha de rede')
  await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))
  expect(await screen.findByRole('heading', { name: 'Corte' })).toBeInTheDocument()
})

it('preserva o formulário quando salvar falha', async () => {
  vi.mocked(api.editarServico).mockRejectedValue(new Error('Não foi possível salvar'))
  const user = userEvent.setup()
  abrir()
  await user.click(await screen.findByRole('button', { name: 'Editar Corte' }))
  await user.click(screen.getByRole('button', { name: 'Salvar alterações' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível salvar')
  expect(screen.getByLabelText('Nome do serviço')).toHaveValue('Corte')
})
