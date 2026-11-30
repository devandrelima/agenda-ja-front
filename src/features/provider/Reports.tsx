import { Carregamento as IndicadorCarregamento } from '../../design-system/ui'
import { useEffect, useState } from 'react'
import { useAutenticacao } from '../../app/useAutenticacao'
import { buscarClientesDoServico, buscarRelatorio, type ClienteDoServico, type RelatorioOperacional, type ServicoPopular } from '../../data/operational'
import { rotuloDoStatus } from '../../domain/appointmentStatus'
import { chaveDeHoje } from '../../domain/semana'
import { Badge, Button, Card, Empty, Field } from '../../design-system/ui'

const dataHoje = chaveDeHoje
const inicioDoMes = () => `${dataHoje().slice(0, 8)}01`
const moeda = (valor: number) => valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

function MetricaRelatorio({ titulo, valor, explicacao, id }: { titulo: string; valor: string | number; explicacao: string; id: string }) {
  return <Card className="metric report-metric"><div className="report-metric-heading"><span className="muted">{titulo}</span><span className="metric-help"><button type="button" aria-label={`Sobre ${titulo}`} aria-describedby={id}>i</button><span id={id} role="tooltip" className="metric-tooltip">{explicacao}</span></span></div><strong>{valor}</strong></Card>
}

function GraficoAgendamentos({ relatorio }: { relatorio: RelatorioOperacional }) {
  const quantidades = new Map((relatorio.agendamentosPorDia ?? []).map((dia) => [dia.data, dia.quantidade]))
  const inicio = new Date(`${relatorio.dataInicio}T00:00:00Z`).getTime()
  const fim = new Date(`${relatorio.dataFim}T00:00:00Z`).getTime()
  const dias = Array.from({ length: Math.floor((fim - inicio) / 86400000) + 1 }, (_, indice) => {
    const data = new Date(inicio + indice * 86400000).toISOString().slice(0, 10)
    return { data, quantidade: quantidades.get(data) ?? 0 }
  })
  const largura = Math.max(600, dias.length * 38 + 55)
  const maximo = Math.max(1, ...dias.map((dia) => dia.quantidade))
  const x = (indice: number) => dias.length === 1 ? largura / 2 : 42 + indice * (largura - 58) / (dias.length - 1)
  const y = (quantidade: number) => 175 - quantidade / maximo * 145
  const intervaloRotulos = Math.max(1, Math.ceil(dias.length / Math.floor(largura / 65)))
  return (
    <Card className="report-chart">
      <h2>Agendamentos por dia</h2>
      <p className="muted">Quantidade por data do atendimento, sem agendamentos cancelados.</p>
      <div className="report-chart-scroll">
        <svg viewBox={`0 0 ${largura} 210`} style={{ minWidth: largura }} role="img" aria-label="Gráfico de agendamentos por dia; consulte os valores detalhados abaixo">
          {[0, 0.5, 1].map((fracao) => <g key={fracao}><line x1="42" x2={largura - 16} y1={y(maximo * fracao)} y2={y(maximo * fracao)} className="report-chart-grid" /><text x="32" y={y(maximo * fracao) + 4} textAnchor="end">{Number((maximo * fracao).toFixed(1)).toLocaleString('pt-BR')}</text></g>)}
          <polyline points={dias.map((dia, indice) => `${x(indice)},${y(dia.quantidade)}`).join(' ')} className="report-chart-line" />
          {dias.map((dia, indice) => {
            const posX = x(indice)
            const posY = y(dia.quantidade)
            const caixaX = Math.max(2, Math.min(largura - 146, posX - 72))
            const caixaY = posY < 48 ? posY + 12 : posY - 39
            const descricao = `${dia.data.split('-').reverse().join('/')}: ${dia.quantidade} agendamento${dia.quantidade === 1 ? '' : 's'}`
            return <g key={dia.data}><g className="report-chart-hover" tabIndex={0} role="img" aria-label={descricao}><circle cx={posX} cy={posY} r="12" className="report-chart-hit" /><circle cx={posX} cy={posY} r="4" className="report-chart-point" /><g className="report-chart-tooltip" aria-hidden="true"><rect x={caixaX} y={caixaY} width="144" height="28" rx="6" /><text x={caixaX + 72} y={caixaY + 18} textAnchor="middle">{dia.data.slice(8, 10)}/{dia.data.slice(5, 7)} · {dia.quantidade} agendamento{dia.quantidade === 1 ? '' : 's'}</text></g></g>{(indice % intervaloRotulos === 0 || indice === dias.length - 1) && <text x={posX} y="199" textAnchor="middle">{dia.data.slice(8, 10)}/{dia.data.slice(5, 7)}</text>}</g>
          })}
        </svg>
      </div>
      <details className="report-chart-data"><summary>Ver valores por dia</summary><ul>{dias.map((dia) => <li key={dia.data}><span>{dia.data.split('-').reverse().join('/')}</span><strong>{dia.quantidade}</strong></li>)}</ul></details>
    </Card>
  )
}

function ServicoDoRelatorio({ servico, estabelecimentoId, inicio, fim }: { servico: ServicoPopular; estabelecimentoId: number; inicio: string; fim: string }) {
  const [aberto, definirAberto] = useState(false)
  const [clientes, definirClientes] = useState<ClienteDoServico[] | null>(null)
  const [erro, definirErro] = useState('')
  useEffect(() => {
    if (!aberto) return
    let ativo = true
    buscarClientesDoServico(estabelecimentoId, servico.servicoId, inicio, fim)
      .then((dados) => { if (ativo) definirClientes(dados) })
      .catch((falha) => { if (ativo) definirErro(falha instanceof Error ? falha.message : 'Não foi possível carregar os clientes.') })
    return () => { ativo = false }
  }, [aberto, estabelecimentoId, servico.servicoId, inicio, fim])
  return (
    <li>
      <details onToggle={(evento) => { definirAberto(evento.currentTarget.open); definirClientes(null); definirErro('') }}>
        <summary><strong>{servico.servicoNome}</strong><span>{servico.quantidadeAgendamentos} agendamento{servico.quantidadeAgendamentos === 1 ? '' : 's'}</span></summary>
        {erro ? <p className="auth-error" role="alert">{erro}</p> : clientes === null ? <IndicadorCarregamento>Carregando clientes...</IndicadorCarregamento> : clientes.length === 0 ? <p>Nenhum cliente encontrado neste período.</p> : (
          <ul className="report-service-clients">{clientes.map((cliente) => <li key={cliente.agendamentoId}><strong>{cliente.clienteNome}</strong><div className="report-client-details"><time dateTime={cliente.dataHoraInicio}>{new Date(cliente.dataHoraInicio).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</time><Badge status={rotuloDoStatus(cliente.status)} /></div></li>)}</ul>
        )}
      </details>
    </li>
  )
}

export function Relatorios() {
  const { sessao } = useAutenticacao()
  const [inicio, definirInicio] = useState(inicioDoMes)
  const [fim, definirFim] = useState(dataHoje)
  const [relatorio, definirRelatorio] = useState<RelatorioOperacional | null>(null)
  const [erro, definirErro] = useState('')
  const [carregando, definirCarregando] = useState(true)

  async function consultar() {
    if (sessao?.estabelecimentoId == null) return
    if (inicio > fim) {
      definirErro('A data inicial não pode ser posterior à data final.')
      return
    }
    definirCarregando(true)
    definirErro('')
    try {
      definirRelatorio(await buscarRelatorio(sessao.estabelecimentoId, inicio, fim))
    } catch (falha) {
      definirErro(falha instanceof Error ? falha.message : 'Não foi possível carregar o relatório.')
    } finally {
      definirCarregando(false)
    }
  }

  useEffect(() => {
    const temporizador = window.setTimeout(() => void consultar(), 0)
    return () => window.clearTimeout(temporizador)
    // Carrega novamente apenas ao trocar o estabelecimento autenticado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessao?.estabelecimentoId])

  return (
    <>
      <header className="topbar">
        <div>
          <p className="muted">Acompanhe o desempenho do seu negócio</p>
          <h1>Relatórios</h1>
        </div>
      </header>
      <Card className="report-filter">
        <Field label="Data inicial" type="date" value={inicio} max={fim} onChange={(e) => definirInicio(e.target.value)} />
        <Field label="Data final" type="date" value={fim} min={inicio} max={dataHoje()} onChange={(e) => definirFim(e.target.value)} />
        <Button type="button" disabled={carregando} onClick={() => void consultar()}>
          {carregando ? 'Atualizando...' : 'Atualizar relatório'}
        </Button>
      </Card>
      {erro ? (
        <Card><p className="auth-error" role="alert">{erro}</p></Card>
      ) : carregando && !relatorio ? (
        <IndicadorCarregamento>Carregando relatório...</IndicadorCarregamento>
      ) : relatorio && (
        <>
          <div className="metric-grid report-metrics">
            <MetricaRelatorio id="info-concluidos" titulo="Atendimentos concluídos" valor={relatorio.totalConcluidos} explicacao="Quantidade de agendamentos concluídos no período selecionado, pela data do atendimento." />
            <MetricaRelatorio id="info-faturamento" titulo="Faturamento concluído" valor={moeda(relatorio.faturamentoConcluidos)} explicacao="Soma dos valores dos serviços dos agendamentos concluídos no período selecionado." />
            <MetricaRelatorio id="info-confirmacao" titulo="Taxa de confirmação" valor={`${Number(relatorio.taxaConfirmacao).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`} explicacao="Percentual de agendamentos confirmados ou concluídos entre todos os agendamentos não cancelados no período." />
          </div>
          <section className="section dashboard-section"><GraficoAgendamentos relatorio={relatorio} /></section>
          <section className="section dashboard-section">
            <Card>
              <h2>Serviços mais procurados</h2>
              {relatorio.servicosMaisPopulares.length === 0 ? <Empty>Nenhum agendamento no período selecionado.</Empty> : (
                <ol className="popular-services">
                  {relatorio.servicosMaisPopulares.map((servico) => <ServicoDoRelatorio key={`${servico.servicoId}-${relatorio.dataInicio}-${relatorio.dataFim}`} servico={servico} estabelecimentoId={sessao!.estabelecimentoId!} inicio={relatorio.dataInicio} fim={relatorio.dataFim} />)}
                </ol>
              )}
            </Card>
          </section>
        </>
      )}
    </>
  )
}
