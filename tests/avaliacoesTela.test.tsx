import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ContextoAutenticacao } from '../src/app/authState'
import { PaginaAvaliacoes } from '../src/features/reviews/Reviews'
import * as api from '../src/data/reviews'

vi.mock('../src/data/reviews')
const sessao = { id: 1, nome: 'Maria', email: 'maria@teste.com', role: 'CLIENTE', estabelecimentoId: null }
const minha = { id: '5', autorId: 1, nomeCliente: 'Maria', estrelas: 4, comentario: 'Gostei muito', publicadoEm: '2026-11-01T12:00:00' }
const outra = { id: '6', autorId: 2, nomeCliente: 'João', estrelas: 2, comentario: 'Poderia melhorar', publicadoEm: '2026-11-02T12:00:00' }
function abrir() { render(<MemoryRouter><ContextoAutenticacao.Provider value={{ sessao, carregando: false, autenticar: vi.fn(), encerrar: vi.fn() }}><PaginaAvaliacoes estabelecimentoId={4} /></ContextoAutenticacao.Provider></MemoryRouter>) }
beforeEach(() => { vi.resetAllMocks() })
afterEach(cleanup)

it('publica uma avaliação e apresenta o comentário enviado', async () => {
  vi.mocked(api.listarAvaliacoes).mockResolvedValueOnce([outra]).mockResolvedValue([minha, outra])
  vi.mocked(api.publicarAvaliacaoApi).mockResolvedValue(minha)
  const user = userEvent.setup()
  abrir()
  expect(await screen.findByText('Poderia melhorar')).toBeInTheDocument()
  await user.type(screen.getByLabelText('Sua avaliação'), 'Gostei muito')
  await user.click(within(screen.getByRole('group', { name: 'Nota da avaliação' })).getByRole('button', { name: '4 estrelas' }))
  await user.click(screen.getByRole('button', { name: 'Enviar' }))
  expect(await screen.findByText('Avaliação publicada.')).toBeInTheDocument()
  expect(screen.getByText('Gostei muito')).toBeInTheDocument()
  expect(api.publicarAvaliacaoApi).toHaveBeenCalledWith(4, 'Gostei muito', 4)
})

it('edita e exclui o próprio comentário com confirmação', async () => {
  vi.mocked(api.listarAvaliacoes).mockResolvedValueOnce([minha, outra]).mockResolvedValueOnce([{ ...minha, comentario: 'Excelente' }, outra]).mockResolvedValue([outra])
  vi.mocked(api.editarAvaliacaoApi).mockResolvedValue({ ...minha, comentario: 'Excelente' })
  vi.mocked(api.excluirAvaliacaoApi).mockResolvedValue(undefined)
  const user = userEvent.setup()
  abrir()
  await user.click(await screen.findByRole('button', { name: 'Gerenciar comentário de Maria' }))
  await user.click(screen.getByRole('button', { name: 'Editar comentário' }))
  const campo = screen.getByLabelText('Editar comentário')
  await user.clear(campo)
  await user.type(campo, 'Excelente')
  await user.click(screen.getByRole('button', { name: 'Salvar alterações' }))
  expect(await screen.findByText('Comentário atualizado.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Gerenciar comentário de Maria' }))
  await user.click(screen.getByRole('button', { name: 'Excluir comentário' }))
  await user.click(screen.getByRole('button', { name: 'Confirmar exclusão' }))
  expect(await screen.findByText('Comentário excluído desta demonstração.')).toBeInTheDocument()
  expect(api.excluirAvaliacaoApi).toHaveBeenCalledWith(4)
})

it('apresenta falha ao carregar comentários', async () => {
  vi.mocked(api.listarAvaliacoes).mockRejectedValue(new Error('Falha'))
  abrir()
  expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar os comentários.')
})

it('mostra erros ao publicar, editar e excluir sem perder o comentário', async () => {
  vi.mocked(api.listarAvaliacoes).mockResolvedValueOnce([]).mockResolvedValue([minha])
  vi.mocked(api.publicarAvaliacaoApi).mockRejectedValue(new Error('Falha'))
  vi.mocked(api.editarAvaliacaoApi).mockRejectedValue(new Error('Falha'))
  vi.mocked(api.excluirAvaliacaoApi).mockRejectedValue(new Error('Falha'))
  const user = userEvent.setup()
  abrir()
  await user.type(screen.getByLabelText('Sua avaliação'), 'Gostei')
  await user.click(within(screen.getByRole('group', { name: 'Nota da avaliação' })).getByRole('button', { name: '4 estrelas' }))
  await user.click(screen.getByRole('button', { name: 'Enviar' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível publicar')
  cleanup()
  abrir()
  await user.click(await screen.findByRole('button', { name: 'Gerenciar comentário de Maria' }))
  await user.click(screen.getByRole('button', { name: 'Editar comentário' }))
  await user.click(screen.getByRole('button', { name: 'Salvar alterações' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível salvar')
  await user.click(screen.getByRole('button', { name: 'Cancelar' }))
  await user.click(screen.getByRole('button', { name: 'Gerenciar comentário de Maria' }))
  await user.click(screen.getByRole('button', { name: 'Excluir comentário' }))
  await user.click(screen.getByRole('button', { name: 'Confirmar exclusão' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível excluir')
})
