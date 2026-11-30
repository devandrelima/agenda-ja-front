import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ContextoAutenticacao } from '../src/app/authState'
import { HorariosDoNegocio } from '../src/features/provider/BusinessHours'
import { DadosDoNegocio } from '../src/features/provider/BusinessProfile'
import { ConfiguracoesDoNegocio } from '../src/features/provider/Provider'
import * as imagens from '../src/data/businessCover'
import * as publicApi from '../src/data/publicEstablishment'
import * as profileApi from '../src/data/businessProfile'

vi.mock('../src/data/publicEstablishment')
vi.mock('../src/data/businessCover')
vi.mock('../src/data/businessProfile', async (importOriginal) => ({ ...await importOriginal<typeof import('../src/data/businessProfile')>(), buscarDadosNegocio: vi.fn() }))
const sessao = { id: 1, nome: 'Ana', email: 'ana@teste.com', role: 'GESTOR', estabelecimentoId: 4 }
function abrir(elemento: React.ReactNode) { render(<MemoryRouter><ContextoAutenticacao.Provider value={{ sessao, carregando: false, autenticar: vi.fn(), encerrar: vi.fn() }}>{elemento}</ContextoAutenticacao.Provider></MemoryRouter>) }
beforeEach(() => { vi.resetAllMocks(); vi.mocked(publicApi.salvarConfiguracao).mockResolvedValue() })
afterEach(cleanup)

it('edita os horários, valida turnos e salva as alterações', async () => {
  vi.mocked(publicApi.buscarEstabelecimentoAdmin).mockResolvedValue({ id: 4, nome: 'Salão', publicId: 'x', categoria: 'Salão', localizacao: 'Centro', imagemUrl: null, logoUrl: null, horariosFuncionamento: Array.from({ length: 7 }, () => ({ turnos: [] })) })
  const user = userEvent.setup()
  abrir(<HorariosDoNegocio />)
  await user.click(await screen.findByRole('button', { name: 'Editar horários' }))
  await user.click(screen.getByRole('button', { name: 'Adicionar turno em Segunda' }))
  fireEvent.change(screen.getByLabelText('Fim do turno 1 de Segunda'), { target: { value: '07:00' } })
  await user.click(screen.getByRole('button', { name: 'Salvar horários' }))
  expect(screen.getByRole('alert')).toHaveTextContent('devem começar antes')
  fireEvent.change(screen.getByLabelText('Fim do turno 1 de Segunda'), { target: { value: '17:00' } })
  await user.click(screen.getByRole('button', { name: 'Salvar horários' }))
  expect(await screen.findByText('Horários atualizados.')).toBeInTheDocument()
  expect(publicApi.salvarConfiguracao).toHaveBeenCalledWith(4, 'horarios', expect.arrayContaining([{ turnos: [{ inicio: '08:00', fim: '17:00' }] }]))
})

it('edita e salva os dados do negócio, mantendo validação de campos', async () => {
  vi.mocked(profileApi.buscarDadosNegocio).mockResolvedValue({ nome: 'Salão', categoria: 'Salão de beleza', localizacao: 'Centro' })
  const user = userEvent.setup()
  abrir(<DadosDoNegocio />)
  await user.click(await screen.findByRole('button', { name: 'Editar dados' }))
  await user.clear(screen.getByLabelText('Nome do negócio'))
  await user.click(screen.getByRole('button', { name: 'Salvar dados' }))
  expect(screen.getByRole('alert')).toHaveTextContent('Preencha nome')
  await user.type(screen.getByLabelText('Nome do negócio'), 'Novo salão')
  await user.clear(screen.getByLabelText('Localização'))
  await user.type(screen.getByLabelText('Localização'), 'Fortaleza')
  await user.click(screen.getByRole('button', { name: 'Salvar dados' }))
  expect(await screen.findByText('Dados do negócio atualizados.')).toBeInTheDocument()
  expect(publicApi.salvarConfiguracao).toHaveBeenCalledWith(4, 'dados', { nome: 'Novo salão', categoria: 'Salão de beleza', localizacao: 'Fortaleza' })
})

it('permite recuperar erro de carregamento dos dados do negócio', async () => {
  vi.mocked(profileApi.buscarDadosNegocio).mockRejectedValueOnce(new Error()).mockResolvedValue({ nome: 'Salão', categoria: 'Salão de beleza', localizacao: 'Centro' })
  const user = userEvent.setup()
  abrir(<DadosDoNegocio />)
  expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível carregar')
  await user.click(screen.getByRole('button', { name: 'Tentar novamente' }))
  expect(await screen.findByText('Salão')).toBeInTheDocument()
})

it('atualiza e remove logo e capa e mostra o pareamento do WhatsApp', async () => {
  vi.mocked(publicApi.buscarEstabelecimentoAdmin).mockResolvedValue({ id: 4, nome: 'Salão', publicId: 'x', categoria: 'Salão', localizacao: 'Centro', imagemUrl: 'capa-antiga', logoUrl: 'logo-antiga', horariosFuncionamento: Array.from({ length: 7 }, () => ({ turnos: [] })) })
  vi.mocked(profileApi.buscarDadosNegocio).mockResolvedValue({ nome: 'Salão', categoria: 'Salão', localizacao: 'Centro' })
  vi.mocked(publicApi.buscarStatusWhatsApp).mockResolvedValue('SCAN_QR_CODE')
  vi.mocked(publicApi.urlQrCodeWhatsApp).mockReturnValue('/qr')
  vi.mocked(imagens.prepararCapa).mockResolvedValue('data:image/jpeg;base64,nova')
  const user = userEvent.setup()
  abrir(<ConfiguracoesDoNegocio />)
  expect(await screen.findByAltText('QR Code para conectar o WhatsApp do negócio')).toBeInTheDocument()
  await user.upload(screen.getByLabelText('Escolher logo do negócio'), new File(['imagem'], 'logo.png', { type: 'image/png' }))
  expect(await screen.findByAltText('Logo do negócio')).toHaveAttribute('src', 'data:image/jpeg;base64,nova')
  await user.click(screen.getByRole('button', { name: 'Remover logo' }))
  expect(await screen.findByRole('button', { name: 'Adicionar logo' })).toBeInTheDocument()
  await user.upload(screen.getByLabelText('Escolher foto de capa'), new File(['imagem'], 'capa.png', { type: 'image/png' }))
  expect(await screen.findByAltText('Foto de capa do negócio')).toHaveAttribute('src', 'data:image/jpeg;base64,nova')
  await user.click(screen.getByRole('button', { name: 'Deixar sem foto' }))
  expect(publicApi.salvarConfiguracao).toHaveBeenCalledWith(4, 'capa', { imagemUrl: null })
})

it('mostra falhas de imagem e de conexão do WhatsApp', async () => {
  vi.mocked(publicApi.buscarEstabelecimentoAdmin).mockResolvedValue({ id: 4, nome: 'Salão', publicId: 'x', categoria: 'Salão', localizacao: 'Centro', imagemUrl: 'capa', logoUrl: 'logo', horariosFuncionamento: Array.from({ length: 7 }, () => ({ turnos: [] })) })
  vi.mocked(profileApi.buscarDadosNegocio).mockResolvedValue({ nome: 'Salão', categoria: 'Salão', localizacao: 'Centro' })
  vi.mocked(publicApi.buscarStatusWhatsApp).mockRejectedValue(new Error('WhatsApp indisponível'))
  vi.mocked(imagens.prepararCapa).mockRejectedValue(new Error('Imagem inválida'))
  const user = userEvent.setup()
  abrir(<ConfiguracoesDoNegocio />)
  expect(await screen.findByText('WhatsApp indisponível')).toBeInTheDocument()
  await user.upload(screen.getByLabelText('Escolher logo do negócio'), new File(['x'], 'logo.png', { type: 'image/png' }))
  expect(await screen.findByText('Imagem inválida')).toBeInTheDocument()
  vi.mocked(publicApi.salvarConfiguracao).mockRejectedValue(new Error('Erro ao remover'))
  await user.click(await screen.findByRole('button', { name: 'Remover logo' }))
  expect(await screen.findByText('Erro ao remover')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Sair' }))
  expect(screen.getByRole('dialog', { name: 'Sair da conta?' })).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Cancelar' }))
})
