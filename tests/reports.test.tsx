import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ContextoAutenticacao } from '../src/app/authState'
import { Relatorios } from '../src/features/provider/Reports'

const sessao = { id: 1, nome: 'Ana Gestora', email: 'ana@aurora.com', role: 'GESTOR', estabelecimentoId: 4 }

describe('relatórios operacionais', () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals() })

  it('consulta o período e apresenta indicadores e serviços populares', async () => {
    const fetchMock = vi.fn(async (caminho: RequestInfo | URL) => {
      void caminho
      return new Response(JSON.stringify({
      dataInicio: '2026-11-01', dataFim: '2026-11-19', totalConcluidos: 8, agendamentosPorDia: [{ data: '2026-11-02', quantidade: 3 }],
      faturamentoConcluidos: 420, taxaConfirmacao: 80, servicosMaisPopulares: [
        { servicoId: 2, servicoNome: 'Corte', quantidadeAgendamentos: 5 },
      ],
      }), { headers: { 'Content-Type': 'application/json' } })
    })
    vi.stubGlobal('fetch', fetchMock)
    render(<MemoryRouter><ContextoAutenticacao.Provider value={{ sessao, carregando: false, autenticar: vi.fn(), encerrar: vi.fn() }}><Relatorios /></ContextoAutenticacao.Provider></MemoryRouter>)
    expect(await screen.findByText('Corte')).toBeInTheDocument()
    expect(screen.getByText('Atendimentos concluídos').closest('.metric')).toHaveTextContent('8')
    expect(screen.getByText('Faturamento concluído').closest('.metric')).toHaveTextContent(/R\$\s?420,00/)
    expect(screen.getByText('Taxa de confirmação').closest('.metric')).toHaveTextContent('80%')
    expect(screen.getByRole('button', { name: 'Sobre Taxa de confirmação' })).toHaveAccessibleDescription(/confirmados ou concluídos/)
    expect(screen.getByRole('img', { name: /gráfico de agendamentos por dia/i })).toBeInTheDocument()
    expect(screen.getByLabelText('02/11/2026: 3 agendamentos')).toHaveAttribute('tabindex', '0')
    await userEvent.click(screen.getByText('Ver valores por dia'))
    expect(screen.getByText('02/11/2026').parentElement).toHaveTextContent('3')
    expect(screen.getByText('01/11/2026').parentElement).toHaveTextContent('0')
    expect(String(fetchMock.mock.calls[0][0])).toContain('/api/admin/estabelecimentos/4/relatorios?')
  })

  it('mostra os clientes e os status dos agendamentos do serviço no período do relatório', async () => {
    const fetchMock = vi.fn(async (caminho: RequestInfo | URL) => new Response(JSON.stringify(String(caminho).includes('/clientes?')
      ? [{ agendamentoId: 10, clienteNome: 'Marina', dataHoraInicio: '2026-11-12T10:00:00', status: 'CONCLUIDO' }]
      : { dataInicio: '2026-11-01', dataFim: '2026-11-19', totalConcluidos: 1, faturamentoConcluidos: 20, taxaConfirmacao: 100, servicosMaisPopulares: [{ servicoId: 2, servicoNome: 'Corte', quantidadeAgendamentos: 1 }] }), { headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)
    render(<MemoryRouter><ContextoAutenticacao.Provider value={{ sessao, carregando: false, autenticar: vi.fn(), encerrar: vi.fn() }}><Relatorios /></ContextoAutenticacao.Provider></MemoryRouter>)
    await userEvent.click(await screen.findByText('Corte'))
    expect(await screen.findByText('Marina')).toBeInTheDocument()
    expect(screen.getByText('Concluído')).toBeInTheDocument()
    expect(screen.getByText(/12\/11\/2026/, { selector: 'time' })).toBeInTheDocument()
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('/servicos/2/clientes?dataInicio=2026-11-01&dataFim=2026-11-19'))).toBe(true)
  })
})
