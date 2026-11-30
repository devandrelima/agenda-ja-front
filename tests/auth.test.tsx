import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { App } from '../src/app/App'

const sessao = {
  id: 1,
  nome: 'Ana Gestora',
  email: 'ana@aurora.com',
  role: 'GESTOR',
  estabelecimentoId: 4,
}

function resposta(dados: object | null, status = 200) {
  return new Response(dados ? JSON.stringify(dados) : null, {
    status,
    headers: dados ? { 'Content-Type': 'application/json' } : {},
  })
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  window.history.replaceState(null, '', '/')
})

it('protege o painel sem sessão', async () => {
  const requisicoes = vi.fn(async () => resposta(null, 401))
  vi.stubGlobal('fetch', requisicoes)
  window.history.replaceState(null, '', '/painel')

  render(<App />)

  expect(await screen.findByRole('heading', { name: 'Acesse sua conta' })).toBeInTheDocument()
  expect(window.location.pathname).toBe('/login')
  expect(requisicoes).toHaveBeenCalledWith(
    '/api/auth/me',
    expect.objectContaining({ credentials: 'same-origin' }),
  )
})

it('abre o login do link e encaminha o cliente aos seus agendamentos', async () => {
  vi.stubGlobal('fetch', vi.fn(async (entrada: string) => {
    if (entrada === '/api/auth/me') return resposta(null, 401)
    if (entrada === '/api/auth/csrf') return resposta({ token: 'token-teste' })
    if (entrada === '/api/auth/login') return resposta({ id: 2, nome: 'Maria', email: 'maria@exemplo.com', role: 'CLIENTE' })
    if (entrada === '/api/clientes/me/agendamentos') return resposta([])
    if (entrada === '/api/clientes/me') return resposta({ fotoUrl: null })
    return resposta(null, 404)
  }))
  window.history.replaceState(null, '', '/login')
  const usuario = userEvent.setup()
  render(<App />)
  await usuario.type(screen.getByLabelText('E-mail'), 'maria@exemplo.com')
  await usuario.type(screen.getByLabelText('Senha'), 'senha-segura')
  await usuario.click(screen.getByRole('button', { name: 'Entrar' }))
  expect(await screen.findByRole('heading', { name: 'Seus agendamentos' })).toBeInTheDocument()
  expect(window.location.pathname).toBe('/meus-agendamentos')
})

it('autentica o gestor com CSRF, restaura o painel e encerra a sessão', async () => {
  const requisicoes = vi.fn(async (entrada: string) => {
    if (entrada === '/api/auth/me') return resposta(null, 401)
    if (entrada === '/api/auth/csrf') return resposta({ token: 'token-teste' })
    if (entrada === '/api/auth/login') return resposta(sessao)
    if (entrada === '/api/auth/logout') return resposta(null, 204)
    if (entrada === '/api/admin/estabelecimentos/4') {
      return resposta({ nome: 'Ateliê Aurora', categoria: 'Salão de beleza', localizacao: 'Centro' })
    }
    throw new Error(`Rota inesperada: ${entrada}`)
  })
  vi.stubGlobal('fetch', requisicoes)
  window.history.replaceState(null, '', '/login')
  const usuario = userEvent.setup()

  render(<App />)
  await usuario.type(screen.getByLabelText('E-mail'), sessao.email)
  await usuario.type(screen.getByLabelText('Senha'), 'senha-segura')
  await waitFor(() => expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled())
  await usuario.click(screen.getByRole('button', { name: 'Entrar' }))

  expect(await screen.findByRole('heading', { name: 'Olá, Ana Gestora' })).toBeInTheDocument()
  expect(window.location.pathname).toBe('/painel')
  expect(requisicoes).toHaveBeenCalledWith(
    '/api/auth/login',
    expect.objectContaining({
      method: 'POST',
      credentials: 'same-origin',
      headers: expect.objectContaining({ 'X-CSRF-TOKEN': 'token-teste' }),
    }),
  )

  expect(screen.queryByRole('button', { name: 'Sair' })).not.toBeInTheDocument()
  await usuario.click(screen.getByRole('button', { name: 'Configurações' }))
  expect(await screen.findByRole('heading', { name: 'Configurações' })).toBeInTheDocument()
  expect(window.location.pathname).toBe('/painel/configuracoes')
  await usuario.click(screen.getByRole('button', { name: /^Sair$/ }))
  expect(await screen.findByRole('dialog', { name: 'Sair da conta?' })).toBeInTheDocument()
  expect(requisicoes.mock.calls.some(([entrada]) => entrada === '/api/auth/logout')).toBe(false)
  await usuario.click(screen.getByRole('button', { name: 'Sair da conta' }))
  expect(await screen.findByRole('heading', { name: 'Acesse sua conta' })).toBeInTheDocument()
  expect(window.location.pathname).toBe('/login')
  expect(requisicoes).toHaveBeenCalledWith(
    '/api/auth/logout',
    expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({ 'X-CSRF-TOKEN': 'token-teste' }),
    }),
  )
})

it('mantém o usuário no login quando as credenciais são inválidas', async () => {
  const requisicoes = vi.fn(async (entrada: string) => {
    if (entrada === '/api/auth/me') return resposta(null, 401)
    if (entrada === '/api/auth/csrf') return resposta({ token: 'token-teste' })
    if (entrada === '/api/auth/login') return resposta({ mensagem: 'Credenciais inválidas.' }, 401)
    throw new Error(`Rota inesperada: ${entrada}`)
  })
  vi.stubGlobal('fetch', requisicoes)
  window.history.replaceState(null, '', '/login')
  const usuario = userEvent.setup()

  render(<App />)
  await usuario.type(screen.getByLabelText('E-mail'), sessao.email)
  await usuario.type(screen.getByLabelText('Senha'), 'senha-incorreta')
  await waitFor(() => expect(screen.getByRole('button', { name: 'Entrar' })).toBeEnabled())
  await usuario.click(screen.getByRole('button', { name: 'Entrar' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('E-mail ou senha inválidos.')
  expect(window.location.pathname).toBe('/login')
})

it('solicita recuperação de senha pelo endpoint do back-end', async () => {
  const requisicoes = vi.fn(async (...argumentos: [string, RequestInit?]) => {
    const entrada = argumentos[0]
    if (entrada === '/api/auth/me') return resposta(null, 401)
    if (entrada === '/api/auth/csrf') return resposta({ token: 'token-teste' })
    if (entrada === '/api/auth/senha/solicitar-recuperacao') {
      return resposta({
        mensagem: 'Se houver uma conta ativa com esse e-mail, você receberá instruções de recuperação.',
      })
    }
    throw new Error(`Rota inesperada: ${entrada}`)
  })
  vi.stubGlobal('fetch', requisicoes)
  window.history.replaceState(null, '', '/login')
  const usuario = userEvent.setup()

  render(<App />)
  await usuario.click(await screen.findByRole('link', { name: 'Esqueci minha senha' }))
  await usuario.type(screen.getByLabelText('E-mail'), 'cliente@exemplo.com')
  await usuario.click(screen.getByRole('button', { name: 'Enviar instruções' }))

  expect(await screen.findByRole('status')).toHaveTextContent(
    'Se houver uma conta ativa com esse e-mail',
  )
  const recuperacao = requisicoes.mock.calls.find(
    ([caminho]) => caminho === '/api/auth/senha/solicitar-recuperacao',
  )
  expect(JSON.parse(String(recuperacao?.[1]?.body))).toEqual({ email: 'cliente@exemplo.com' })
})

it('redefine a senha usando o token recebido por e-mail', async () => {
  const requisicoes = vi.fn(async (...argumentos: [string, RequestInit?]) => {
    const entrada = argumentos[0]
    if (entrada === '/api/auth/me') return resposta(null, 401)
    if (entrada === '/api/auth/csrf') return resposta({ token: 'token-teste' })
    if (entrada === '/api/auth/senha/redefinir') return resposta(null, 204)
    throw new Error(`Rota inesperada: ${entrada}`)
  })
  vi.stubGlobal('fetch', requisicoes)
  window.history.replaceState(null, '', '/redefinir-senha?token=token-recebido')
  const usuario = userEvent.setup()

  render(<App />)
  await usuario.type(await screen.findByLabelText('Nova senha'), 'NovaSenha123')
  await usuario.type(screen.getByLabelText('Confirme a nova senha'), 'NovaSenha123')
  await usuario.click(screen.getByRole('button', { name: 'Redefinir senha' }))

  expect(await screen.findByRole('status')).toHaveTextContent('Senha redefinida.')
  const redefinicao = requisicoes.mock.calls.find(([caminho]) => caminho === '/api/auth/senha/redefinir')
  expect(JSON.parse(String(redefinicao?.[1]?.body))).toEqual({
    token: 'token-recebido',
    novaSenha: 'NovaSenha123',
  })
})

it('cadastra estabelecimento com os campos exigidos e mostra erros da API', async () => {
  let tentativa = 0
  const requisicoes = vi.fn(async (...argumentos: [string, RequestInit?]) => {
    const entrada = argumentos[0]
    if (entrada === '/api/auth/me') return resposta(null, 401)
    if (entrada === '/api/auth/csrf') return resposta({ token: 'token-teste' })
    if (entrada === '/api/estabelecimentos') {
      tentativa += 1
      return tentativa === 1
        ? resposta({ mensagem: 'E-mail já cadastrado no sistema.' }, 409)
        : resposta(null, 201)
    }
    throw new Error(`Rota inesperada: ${entrada}`)
  })
  vi.stubGlobal('fetch', requisicoes)
  window.history.replaceState(null, '', '/cadastro')
  const usuario = userEvent.setup()

  render(<App />)
  await usuario.type(screen.getByLabelText('Nome do negócio'), 'Ateliê Aurora')
  await usuario.selectOptions(screen.getByLabelText('Categoria'), 'Salão de beleza')
  await usuario.type(screen.getByLabelText('Localização'), 'Centro, Fortaleza')
  await usuario.type(screen.getByLabelText('Nome do gestor'), 'Ana Gestora')
  await usuario.type(screen.getByLabelText('E-mail'), sessao.email)
  await usuario.type(screen.getByLabelText('Senha'), 'senha-segura')
  await usuario.click(screen.getByRole('button', { name: 'Criar conta' }))

  expect(await screen.findByRole('alert')).toHaveTextContent('E-mail já cadastrado no sistema.')
  expect(window.location.pathname).toBe('/cadastro')
  const cadastro = requisicoes.mock.calls.find(([caminho]) => caminho === '/api/estabelecimentos')
  expect(JSON.parse(String(cadastro?.[1]?.body))).toMatchObject({
    nomeNegocio: 'Ateliê Aurora',
    categoria: 'Salão de beleza',
    localizacao: 'Centro, Fortaleza',
    nomeGestor: 'Ana Gestora',
    email: sessao.email,
    senha: 'senha-segura',
  })

  await usuario.click(screen.getByRole('button', { name: 'Criar conta' }))
  expect(await screen.findByRole('status')).toHaveTextContent('Conta criada.')
  expect(window.location.pathname).toBe('/login')
})
