import React, { useState, useEffect, useMemo } from 'react';
import api from '../../../core/api';

const MESES = [
  { value: 1, label: 'Janeiro (SE 01–04)' },
  { value: 2, label: 'Fevereiro (SE 05–08)' },
  { value: 3, label: 'Março (SE 09–12)' },
  { value: 4, label: 'Abril (SE 13–16)' },
  { value: 5, label: 'Maio (SE 17–21)' },
  { value: 6, label: 'Junho (SE 22–25)' },
  { value: 7, label: 'Julho (SE 26–30)' },
  { value: 8, label: 'Agosto (SE 31–34)' },
  { value: 9, label: 'Setembro (SE 35–38)' },
  { value: 10, label: 'Outubro (SE 39–43)' },
  { value: 11, label: 'Novembro (SE 44–47)' },
  { value: 12, label: 'Dezembro (SE 48–52)' }
];

const CICLOS = [
  { value: 1, label: '1º Ciclo (SE 01–09)' },
  { value: 2, label: '2º Ciclo (SE 10–17)' },
  { value: 3, label: '3º Ciclo (SE 18–26)' },
  { value: 4, label: '4º Ciclo (SE 27–35)' },
  { value: 5, label: '5º Ciclo (SE 36–43)' },
  { value: 6, label: '6º Ciclo (SE 44–52)' }
];

export default function TabelaResumoPNCD() {
  const [tipoAtividade, setTipoAtividade] = useState('ROTINA'); // 'ROTINA' | 'PE'
  const [regional, setRegional] = useState('Sul');
  const [ano, setAno] = useState(2026);

  // Novos filtros para Responsáveis Técnicos
  const [modoPeriodo, setModoPeriodo] = useState('SEMANA'); // 'SEMANA' | 'CICLO' | 'MES' | 'INTERVALO' | 'ANUAL'
  const [semana, setSemana] = useState('01');
  const [ciclo, setCiclo] = useState(1);
  const [mes, setMes] = useState(1);
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const [tipoBoletim, setTipoBoletim] = useState('ROTINA'); // 'ROTINA' | 'BLOQUEIO' | 'LIRA' | 'TODOS'
  const [agrupamento, setAgrupamento] = useState('LOCALIDADE'); // 'LOCALIDADE' | 'SEMANA' | 'MES'
  const [bairroBusca, setBairroBusca] = useState('');
  const [incluirHistoricoExcel, setIncluirHistoricoExcel] = useState(true);

  const [dados, setDados] = useState([]);
  const [carregando, setCarregando] = useState(false);
  const [baixando, setBaixando] = useState(false);
  const [erro, setErro] = useState('');

  const carregarDados = async () => {
    setCarregando(true);
    setErro('');

    try {
      if (tipoAtividade === 'PE') {
        const regPe = regional === 'TODAS' ? 'Norte' : regional;
        const response = await api.get('/relatorios/resumo-pe/dados', {
          params: { regional: regPe, ano, semana }
        });
        setDados(Array.isArray(response.data) ? response.data : []);
      } else {
        const params = {
          regional,
          ano,
          modoPeriodo,
          tipoBoletim,
          agrupamento,
          incluirHistoricoExcel
        };

        if (modoPeriodo === 'SEMANA') params.semana = semana;
        if (modoPeriodo === 'CICLO') params.ciclo = ciclo;
        if (modoPeriodo === 'MES') params.mes = mes;
        if (modoPeriodo === 'INTERVALO') {
          if (dataInicio) params.dataInicio = dataInicio;
          if (dataFim) params.dataFim = dataFim;
        }
        if (bairroBusca.trim()) params.bairro = bairroBusca.trim();

        const response = await api.get('/relatorios/resumo-semanal/dados', { params });
        setDados(Array.isArray(response.data) ? response.data : []);
      }
    } catch (error) {
      console.error('Erro ao buscar dados do relatório PNCD:', error);
      setErro('Não foi possível consultar os dados no servidor.');
      setDados([]);
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    if (modoPeriodo === 'INTERVALO' && (!dataInicio || !dataFim)) return;
    carregarDados();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tipoAtividade, regional, ano, modoPeriodo, semana, ciclo, mes, dataInicio, dataFim, tipoBoletim, agrupamento, incluirHistoricoExcel]);

  const handleBaixarExcel = async () => {
    if (regional === 'TODAS') {
      alert('Selecione uma regional específica (Norte, Sul, Leste ou Oeste) para exportar a planilha oficial.');
      return;
    }

    setBaixando(true);
    const endpoint = tipoAtividade === 'ROTINA'
      ? '/relatorios/resumo-semanal/exportar-excel'
      : '/relatorios/resumo-pe/exportar-excel';

    try {
      const response = await api.get(endpoint, {
        params: tipoAtividade === 'ROTINA' ? { regional, ano, tipoBoletim } : { regional, ano },
        responseType: 'blob'
      });

      const disposition = response.headers['content-disposition'] || '';
      const matchNome = disposition.match(/filename="?([^"]+)"?/i);
      const extensaoFallback = tipoAtividade === 'ROTINA' ? 'xlsx' : 'xls';
      const prefixo = tipoAtividade === 'ROTINA' ? 'Resumo_Semanal' : 'Resumo_PE';
      const nomeArquivo = matchNome ? matchNome[1] : `${prefixo}_${regional.toUpperCase()}_${ano}.${extensaoFallback}`;

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', nomeArquivo);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error('Erro ao baixar planilha:', error);
      alert('Template oficial não encontrado para esta regional ou erro ao gerar a planilha no servidor.');
    } finally {
      setBaixando(false);
    }
  };

  const handleExportarCsvRecorte = () => {
    if (dados.length === 0) return;

    let cabecalho = [];
    let linhas = [];

    if (tipoAtividade === 'ROTINA') {
      cabecalho = [
        'Regional', 'Zona', 'Cód', 'Desm',
        agrupamento === 'LOCALIDADE' ? 'Bairro' : 'Período',
        'Quart. Trab.', 'Casa', 'Ap/Kit', 'Total Resid.', 'Comércio', 'Igreja',
        'TB', 'PE', 'OP', 'Total Imóveis', 'Recusados', 'Fechados',
        'A2', 'B', 'C', 'D1', 'D2', 'E', 'Total Dep.',
        'Eliminados', 'Dep. Trat.', 'Imóv. Trat.', 'Larvicida (g)', 'Focos'
      ];
      linhas = dados.map((l) => [
        l.regional || regional,
        l.zona || '',
        l.codigo || '',
        l.desmembramento || '',
        l.bairro || l.periodoLabel || '',
        l.quarteiroesTrabalhados || 0,
        l.casas || 0,
        l.apartamentos || 0,
        l.totalResidencias || 0,
        l.comercios || 0,
        l.igrejas || 0,
        l.terrenos || 0,
        l.pontosEstrategicos || 0,
        l.orgaosPublicos || 0,
        l.totalImoveis || 0,
        l.recusados || 0,
        l.fechados || 0,
        l.a2 || 0, l.b || 0, l.c || 0, l.d1 || 0, l.d2 || 0, l.e || 0,
        l.totalDepositos || 0,
        l.eliminados || 0,
        l.depositosTratados || 0,
        l.imoveisTratados || 0,
        Number(l.larvicidaGramas || 0).toFixed(1).replace('.', ','),
        l.focos || 0
      ]);
    } else {
      cabecalho = [
        'Bairro', 'Quart. Trab.', 'PE Inspec.', 'Recus.', 'Fech.', 'Tubos', 'Imóv. Pos.',
        'A2+', 'B+', 'C+', 'D1+', 'D2+', 'E+', 'Total Pos.', 'IIP (%)', 'IB',
        'Dep. Insp.', 'Dep. Elim.', 'Dep. Trat.', 'Imóv. Trat.', 'Larvicida (g)'
      ];
      linhas = dados.map((l) => [
        l.bairro || '', l.quarteiroesTrabalhados || 0, l.pontosEstrategicos || 0,
        l.recusados || 0, l.fechados || 0, l.tubos || 0, l.imoveisPositivos || 0,
        l.a2Positivos || 0, l.bPositivos || 0, l.cPositivos || 0,
        l.d1Positivos || 0, l.d2Positivos || 0, l.ePositivos || 0,
        l.totalPositivos || 0,
        Number(l.indicePredial || 0).toFixed(1).replace('.', ','),
        Number(l.indiceBreteau || 0).toFixed(1).replace('.', ','),
        l.depositosInspecionados || 0, l.depositosEliminados || 0,
        l.depositosTratados || 0, l.imoveisTratados || 0,
        Number(l.larvicidaGramas || 0).toFixed(1).replace('.', ',')
      ]);
    }

    const csv = [
      cabecalho.join(';'),
      ...linhas.map((r) => r.map((v) => String(v).replace(/;/g, ',')).join(';'))
    ].join('\n');

    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `PNCD_${tipoAtividade}_${regional}_${modoPeriodo}_${ano}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  // Totais consolidados (Rodapé da tabela + KPIs)
  const totaisRotina = useMemo(() => {
    return dados.reduce((acc, item) => ({
      quarteiroes: acc.quarteiroes + (item.quarteiroesTrabalhados || 0),
      casas: acc.casas + (item.casas || 0),
      apartamentos: acc.apartamentos + (item.apartamentos || 0),
      totalResidencias: acc.totalResidencias + (item.totalResidencias || 0),
      comercios: acc.comercios + (item.comercios || 0),
      igrejas: acc.igrejas + (item.igrejas || 0),
      terrenos: acc.terrenos + (item.terrenos || 0),
      pontosEstrategicos: acc.pontosEstrategicos + (item.pontosEstrategicos || 0),
      orgaosPublicos: acc.orgaosPublicos + (item.orgaosPublicos || 0),
      totalImoveis: acc.totalImoveis + (item.totalImoveis || 0),
      recusados: acc.recusados + (item.recusados || 0),
      fechados: acc.fechados + (item.fechados || 0),
      a2: acc.a2 + (item.a2 || 0),
      b: acc.b + (item.b || 0),
      c: acc.c + (item.c || 0),
      d1: acc.d1 + (item.d1 || 0),
      d2: acc.d2 + (item.d2 || 0),
      e: acc.e + (item.e || 0),
      totalDepositos: acc.totalDepositos + (item.totalDepositos || 0),
      eliminados: acc.eliminados + (item.eliminados || 0),
      depositosTratados: acc.depositosTratados + (item.depositosTratados || 0),
      imoveisTratados: acc.imoveisTratados + (item.imoveisTratados || 0),
      larvicidaGramas: acc.larvicidaGramas + (item.larvicidaGramas || 0),
      focos: acc.focos + (item.focos || 0)
    }), {
      quarteiroes: 0, casas: 0, apartamentos: 0, totalResidencias: 0,
      comercios: 0, igrejas: 0, terrenos: 0, pontosEstrategicos: 0, orgaosPublicos: 0,
      totalImoveis: 0, recusados: 0, fechados: 0,
      a2: 0, b: 0, c: 0, d1: 0, d2: 0, e: 0, totalDepositos: 0,
      eliminados: 0, depositosTratados: 0, imoveisTratados: 0, larvicidaGramas: 0, focos: 0
    });
  }, [dados]);

  const totaisPe = useMemo(() => {
    return dados.reduce((acc, item) => ({
      pontosEstrategicos: acc.pontosEstrategicos + (item.pontosEstrategicos || 0),
      imoveisPositivos: acc.imoveisPositivos + (item.imoveisPositivos || 0),
      tubos: acc.tubos + (item.tubos || 0),
      totalPositivos: acc.totalPositivos + (item.totalPositivos || 0),
      depositosEliminados: acc.depositosEliminados + (item.depositosEliminados || 0),
      larvicidaGramas: acc.larvicidaGramas + (item.larvicidaGramas || 0)
    }), {
      pontosEstrategicos: 0, imoveisPositivos: 0, tubos: 0,
      totalPositivos: 0, depositosEliminados: 0, larvicidaGramas: 0
    });
  }, [dados]);

  const labelStyle = { fontSize: '11px', fontWeight: 'bold', display: 'block', color: '#475569', marginBottom: '4px' };
  const inputStyle = { padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', background: '#fff' };

  return (
    <div style={{ padding: '20px', fontFamily: '"rawline", sans-serif', width: '100%' }}>

      {/* Cabeçalho */}
      <div style={{ marginBottom: '18px' }}>
        <h2 style={{ color: '#1351B4', margin: 0, fontWeight: 700 }}>
          <i className="fas fa-table mr-2"></i> Relatório Consolidado — PNCD
        </h2>
        <p style={{ color: '#64748b', fontSize: '14px', margin: '4px 0 0 0' }}>
          Consolidação dos boletins de campo por Distrito, Semana Epidemiológica, Ciclo, Mês ou Período
        </p>
      </div>

      {/* Barra de Filtros Completa para RTs */}
      <div style={{
        background: '#ffffff',
        padding: '16px 20px',
        borderRadius: '8px',
        border: '1px solid #e2e8f0',
        boxShadow: '0 1px 3px rgba(0,0,0,0.05)',
        marginBottom: '20px'
      }}>
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'flex-end' }}>

          {/* ATIVIDADE */}
          <div>
            <label style={{ ...labelStyle, color: '#1351B4' }}>ATIVIDADE</label>
            <select
              value={tipoAtividade}
              onChange={(e) => setTipoAtividade(e.target.value)}
              style={{ ...inputStyle, border: '2px solid #1351B4', fontWeight: 'bold', color: '#1351B4', background: '#f0f7ff' }}
            >
              <option value="ROTINA">Resumo Semanal (PNCD)</option>
              <option value="PE">Pontos Estratégicos (P.E.)</option>
            </select>
          </div>

          {/* REGIONAL / DISTRITO */}
          <div>
            <label style={labelStyle}>DISTRITO / REGIONAL</label>
            <select value={regional} onChange={(e) => setRegional(e.target.value)} style={inputStyle}>
              {tipoAtividade === 'ROTINA' && <option value="TODAS">Todos os Distritos</option>}
              <option value="Norte">Norte</option>
              <option value="Sul">Sul</option>
              <option value="Leste">Leste</option>
              <option value="Oeste">Oeste</option>
            </select>
          </div>

          {/* RECORTE DE PERÍODO */}
          {tipoAtividade === 'ROTINA' && (
            <div>
              <label style={labelStyle}>RECORTE</label>
              <select value={modoPeriodo} onChange={(e) => setModoPeriodo(e.target.value)} style={inputStyle}>
                <option value="SEMANA">Por Semana (SE)</option>
                <option value="CICLO">Por Ciclo (1º–6º)</option>
                <option value="MES">Por Mês</option>
                <option value="ANUAL">Ano Completo</option>
                <option value="INTERVALO">Período Livre (Datas)</option>
              </select>
            </div>
          )}

          {/* SELETOR CONDICIONAL: SEMANA / CICLO / MÊS / DATAS */}
          {(tipoAtividade === 'PE' || modoPeriodo === 'SEMANA') && (
            <div>
              <label style={labelStyle}>SEMANA EPIDEMIOLÓGICA</label>
              <select value={semana} onChange={(e) => setSemana(e.target.value)} style={inputStyle}>
                {Array.from({ length: 52 }, (_, i) => String(i + 1).padStart(2, '0')).map((sem) => (
                  <option key={sem} value={sem}>Semana {sem}</option>
                ))}
              </select>
            </div>
          )}

          {tipoAtividade === 'ROTINA' && modoPeriodo === 'CICLO' && (
            <div>
              <label style={labelStyle}>CICLO</label>
              <select value={ciclo} onChange={(e) => setCiclo(Number(e.target.value))} style={inputStyle}>
                {CICLOS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>
          )}

          {tipoAtividade === 'ROTINA' && modoPeriodo === 'MES' && (
            <div>
              <label style={labelStyle}>MÊS</label>
              <select value={mes} onChange={(e) => setMes(Number(e.target.value))} style={inputStyle}>
                {MESES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
              </select>
            </div>
          )}

          {tipoAtividade === 'ROTINA' && modoPeriodo === 'INTERVALO' && (
            <>
              <div>
                <label style={labelStyle}>DATA INÍCIO</label>
                <input type="date" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} style={inputStyle} />
              </div>
              <div>
                <label style={labelStyle}>DATA FIM</label>
                <input type="date" value={dataFim} onChange={(e) => setDataFim(e.target.value)} style={inputStyle} />
              </div>
            </>
          )}

          {/* ANO */}
          {modoPeriodo !== 'INTERVALO' && (
            <div>
              <label style={labelStyle}>ANO</label>
              <input
                type="number"
                value={ano}
                onChange={(e) => setAno(Number(e.target.value))}
                style={{ ...inputStyle, width: '82px' }}
              />
            </div>
          )}

          {/* TIPO DE BOLETIM E AGRUPAMENTO (ROTINA) */}
          {tipoAtividade === 'ROTINA' && (
            <>
              <div>
                <label style={labelStyle}>BOLETIM</label>
                <select value={tipoBoletim} onChange={(e) => setTipoBoletim(e.target.value)} style={inputStyle}>
                  <option value="ROTINA">Rotina</option>
                  <option value="BLOQUEIO">Bloqueio</option>
                  <option value="LIRA">LIRAa</option>
                  <option value="TODOS">Todos</option>
                </select>
              </div>

              <div>
                <label style={labelStyle}>AGRUPAR LINHAS POR</label>
                <select value={agrupamento} onChange={(e) => setAgrupamento(e.target.value)} style={inputStyle}>
                  <option value="LOCALIDADE">Bairro / Desmembramento</option>
                  <option value="SEMANA">Semana Epidemiológica</option>
                  <option value="MES">Mês</option>
                </select>
              </div>

              <div>
                <label style={labelStyle}>FILTRAR BAIRRO</label>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <input
                    type="text"
                    placeholder="Ex: Tijucal..."
                    value={bairroBusca}
                    onChange={(e) => setBairroBusca(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && carregarDados()}
                    style={{ ...inputStyle, width: '150px' }}
                  />
                  <button
                    type="button"
                    onClick={carregarDados}
                    style={{
                      background: '#1351B4', color: '#fff', border: 'none',
                      borderRadius: '6px', padding: '0 12px', cursor: 'pointer', fontWeight: 600
                    }}
                    title="Aplicar filtro de bairro"
                  >
                    <i className="fas fa-search"></i>
                  </button>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Linha secundária: Toggle de origem de dados + Ações de exportação */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginTop: '14px',
          paddingTop: '12px',
          borderTop: '1px solid #f1f5f9',
          flexWrap: 'wrap',
          gap: '12px'
        }}>
          {tipoAtividade === 'ROTINA' ? (
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', color: '#334155', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={incluirHistoricoExcel}
                disabled={modoPeriodo === 'INTERVALO' || (tipoBoletim !== 'ROTINA' && tipoBoletim !== 'TODOS')}
                onChange={(e) => setIncluirHistoricoExcel(e.target.checked)}
              />
              Somar dados históricos da planilha oficial (desmarque para ver apenas boletins enviados pelos tablets)
            </label>
          ) : <span />}

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleExportarCsvRecorte}
              disabled={dados.length === 0}
              style={{
                background: '#16a34a',
                color: '#ffffff',
                border: 'none',
                padding: '9px 16px',
                borderRadius: '100px',
                fontWeight: 700,
                fontSize: '13px',
                cursor: dados.length === 0 ? 'not-allowed' : 'pointer',
                opacity: dados.length === 0 ? 0.5 : 1,
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <i className="fas fa-file-csv"></i> Exportar Recorte (.csv)
            </button>

            <button
              type="button"
              onClick={handleBaixarExcel}
              disabled={baixando}
              style={{
                background: tipoAtividade === 'ROTINA' ? '#1351B4' : '#0d9488',
                color: '#ffffff',
                border: 'none',
                padding: '9px 18px',
                borderRadius: '100px',
                fontWeight: 700,
                fontSize: '13px',
                cursor: baixando ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}
            >
              <i className={baixando ? 'fas fa-spinner fa-spin' : 'fas fa-file-excel'}></i>
              {baixando ? 'Gerando Planilha...' : `Baixar Planilha Oficial ${tipoAtividade === 'ROTINA' ? 'PNCD' : 'P.E.'}`}
            </button>
          </div>
        </div>
      </div>

      {erro && (
        <div style={{ background: '#fef2f2', color: '#991b1b', padding: '12px 16px', borderRadius: '6px', marginBottom: '16px', border: '1px solid #fecaca' }}>
          <i className="fas fa-exclamation-triangle mr-2"></i> {erro}
        </div>
      )}

      {/* Cartões de Indicadores (KPIs) */}
      {tipoAtividade === 'ROTINA' ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: '12px', marginBottom: '20px' }}>
          <KpiCard titulo="IMÓVEIS INSPECIONADOS" valor={totaisRotina.totalImoveis.toLocaleString('pt-BR')} cor="#1351B4" />
          <KpiCard titulo="PENDÊNCIAS (FEC + REC)" valor={`${totaisRotina.fechados + totaisRotina.recusados} (${totaisRotina.fechados}F / ${totaisRotina.recusados}R)`} cor="#dc2626" />
          <KpiCard titulo="DEP. INSPECIONADOS" valor={totaisRotina.totalDepositos.toLocaleString('pt-BR')} cor="#d97706" />
          <KpiCard titulo="DEP. ELIMINADOS" valor={totaisRotina.eliminados.toLocaleString('pt-BR')} cor="#16a34a" />
          <KpiCard titulo="TRATADOS (DEP / IMÓV)" valor={`${totaisRotina.depositosTratados} / ${totaisRotina.imoveisTratados}`} cor="#0284c7" />
          <KpiCard titulo="LARVICIDA (g)" valor={`${totaisRotina.larvicidaGramas.toFixed(1)} g`} cor="#7c3aed" />
          <KpiCard titulo="FOCOS (TABLETS)" valor={totaisRotina.focos} cor="#b91c1c" />
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '12px', marginBottom: '20px' }}>
          <KpiCard titulo="P.E. INSPECIONADOS" valor={totaisPe.pontosEstrategicos} cor="#0d9488" />
          <KpiCard titulo="IMÓVEIS POSITIVOS" valor={totaisPe.imoveisPositivos} cor="#dc2626" />
          <KpiCard titulo="TUBOS / AMOSTRAS" valor={totaisPe.tubos} cor="#3b82f6" />
          <KpiCard titulo="DEP. POSITIVOS" valor={totaisPe.totalPositivos} cor="#f97316" />
          <KpiCard titulo="DEP. ELIMINADOS" valor={totaisPe.depositosEliminados} cor="#16a34a" />
          <KpiCard titulo="LARVICIDA (g)" valor={`${totaisPe.larvicidaGramas.toFixed(1)} g`} cor="#7c3aed" />
        </div>
      )}

      {/* Tabela Espelho da Planilha Oficial */}
      <div style={{ background: '#ffffff', borderRadius: '8px', border: '1px solid #e2e8f0', overflowX: 'auto', boxShadow: '0 1px 3px rgba(0,0,0,0.05)' }}>
        {tipoAtividade === 'ROTINA' ? (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', textAlign: 'center', minWidth: '1320px' }}>
            <thead>
              <tr style={{ background: '#f8fafc', color: '#1e293b', borderBottom: '2px solid #cbd5e1' }}>
                {agrupamento === 'LOCALIDADE' && (
                  <>
                    <th style={{ padding: '10px 8px' }}>Zona</th>
                    <th style={{ padding: '10px 8px' }}>Cód</th>
                    <th style={{ padding: '10px 8px' }}>Desm</th>
                  </>
                )}
                <th style={{ padding: '10px 14px', textAlign: 'left' }}>
                  {agrupamento === 'LOCALIDADE' ? 'Bairro' : (agrupamento === 'SEMANA' ? 'Semana' : 'Mês')}
                </th>
                <th>Quart.</th>
                <th>Casa</th>
                <th>Ap/Kit</th>
                <th style={{ background: '#eff6ff' }}>Tot. Res.</th>
                <th>Com.</th>
                <th>Igr.</th>
                <th>TB</th>
                <th>PE</th>
                <th>OP</th>
                <th style={{ background: '#dbeafe', color: '#1351B4' }}>Total Imóv.</th>
                <th style={{ color: '#dc2626' }}>Rec.</th>
                <th style={{ color: '#dc2626' }}>Fec.</th>
                <th style={{ background: '#f1f5f9' }}>A2</th>
                <th style={{ background: '#f1f5f9' }}>B</th>
                <th style={{ background: '#f1f5f9' }}>C</th>
                <th style={{ background: '#f1f5f9' }}>D1</th>
                <th style={{ background: '#f1f5f9' }}>D2</th>
                <th style={{ background: '#f1f5f9' }}>E</th>
                <th style={{ background: '#e2e8f0' }}>Tot. Dep.</th>
                <th style={{ color: '#16a34a' }}>Elim.</th>
                <th>Dep. Trat.</th>
                <th>Imóv. Trat.</th>
                <th>Larvicida (g)</th>
                <th style={{ color: '#b91c1c' }}>Focos</th>
              </tr>
            </thead>
            <tbody>
              {carregando ? (
                <tr>
                  <td colSpan={agrupamento === 'LOCALIDADE' ? 28 : 25} style={{ padding: '30px', color: '#64748b' }}>
                    <i className="fas fa-spinner fa-spin mr-2"></i> Carregando consolidação...
                  </td>
                </tr>
              ) : dados.length === 0 ? (
                <tr>
                  <td colSpan={agrupamento === 'LOCALIDADE' ? 28 : 25} style={{ padding: '30px', color: '#64748b' }}>
                    Nenhum registro encontrado para os filtros selecionados.
                  </td>
                </tr>
              ) : (
                dados.map((linha, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9', background: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                    {agrupamento === 'LOCALIDADE' && (
                      <>
                        <td>{linha.zona || '-'}</td>
                        <td>{linha.codigo || '-'}</td>
                        <td>{linha.desmembramento || '*'}</td>
                      </>
                    )}
                    <td style={{ padding: '9px 14px', textAlign: 'left', fontWeight: 'bold', color: '#1e293b' }}>
                      {linha.bairro || linha.periodoLabel}
                    </td>
                    <td>{linha.quarteiroesTrabalhados}</td>
                    <td>{linha.casas}</td>
                    <td>{linha.apartamentos}</td>
                    <td style={{ fontWeight: 'bold', background: '#f8fbff' }}>{linha.totalResidencias}</td>
                    <td>{linha.comercios}</td>
                    <td>{linha.igrejas}</td>
                    <td>{linha.terrenos}</td>
                    <td>{linha.pontosEstrategicos}</td>
                    <td>{linha.orgaosPublicos}</td>
                    <td style={{ fontWeight: 'bold', color: '#1351B4', background: '#eff6ff' }}>{linha.totalImoveis}</td>
                    <td style={{ color: '#dc2626' }}>{linha.recusados}</td>
                    <td style={{ color: '#dc2626' }}>{linha.fechados}</td>
                    <td>{linha.a2}</td>
                    <td>{linha.b}</td>
                    <td>{linha.c}</td>
                    <td>{linha.d1}</td>
                    <td>{linha.d2}</td>
                    <td>{linha.e}</td>
                    <td style={{ fontWeight: 'bold', background: '#f8fafc' }}>{linha.totalDepositos}</td>
                    <td style={{ color: '#16a34a', fontWeight: 'bold' }}>{linha.eliminados}</td>
                    <td>{linha.depositosTratados}</td>
                    <td>{linha.imoveisTratados}</td>
                    <td>{Number(linha.larvicidaGramas || 0).toFixed(1)}</td>
                    <td style={{ fontWeight: 'bold', color: linha.focos > 0 ? '#dc2626' : '#94a3b8' }}>{linha.focos}</td>
                  </tr>
                ))
              )}
            </tbody>
            {dados.length > 0 && (
              <tfoot>
                <tr style={{ background: '#e2e8f0', fontWeight: 'bold', color: '#0f172a', borderTop: '2px solid #94a3b8' }}>
                  <td colSpan={agrupamento === 'LOCALIDADE' ? 4 : 1} style={{ padding: '10px 14px', textAlign: 'left' }}>
                    TOTAL DO RECORTE ({dados.length} {dados.length === 1 ? 'linha' : 'linhas'})
                  </td>
                  <td>{totaisRotina.quarteiroes}</td>
                  <td>{totaisRotina.casas}</td>
                  <td>{totaisRotina.apartamentos}</td>
                  <td>{totaisRotina.totalResidencias}</td>
                  <td>{totaisRotina.comercios}</td>
                  <td>{totaisRotina.igrejas}</td>
                  <td>{totaisRotina.terrenos}</td>
                  <td>{totaisRotina.pontosEstrategicos}</td>
                  <td>{totaisRotina.orgaosPublicos}</td>
                  <td style={{ color: '#1351B4' }}>{totaisRotina.totalImoveis}</td>
                  <td style={{ color: '#dc2626' }}>{totaisRotina.recusados}</td>
                  <td style={{ color: '#dc2626' }}>{totaisRotina.fechados}</td>
                  <td>{totaisRotina.a2}</td>
                  <td>{totaisRotina.b}</td>
                  <td>{totaisRotina.c}</td>
                  <td>{totaisRotina.d1}</td>
                  <td>{totaisRotina.d2}</td>
                  <td>{totaisRotina.e}</td>
                  <td>{totaisRotina.totalDepositos}</td>
                  <td style={{ color: '#16a34a' }}>{totaisRotina.eliminados}</td>
                  <td>{totaisRotina.depositosTratados}</td>
                  <td>{totaisRotina.imoveisTratados}</td>
                  <td>{totaisRotina.larvicidaGramas.toFixed(1)}</td>
                  <td style={{ color: '#b91c1c' }}>{totaisRotina.focos}</td>
                </tr>
              </tfoot>
            )}
          </table>
        ) : (
          /* TABELA DE PONTOS ESTRATÉGICOS (P.E.) */
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px', textAlign: 'center', minWidth: '1100px' }}>
            <thead>
              <tr style={{ background: '#f0fdfa', color: '#134e4a', borderBottom: '2px solid #99f6e4' }}>
                <th style={{ padding: '12px 16px', textAlign: 'left' }}>Bairro</th>
                <th>Quart. Trab.</th>
                <th>PE Inspec.</th>
                <th style={{ color: '#dc2626' }}>Recus.</th>
                <th style={{ color: '#dc2626' }}>Fech.</th>
                <th style={{ color: '#2563eb' }}>Tubos</th>
                <th style={{ color: '#dc2626' }}>Imóv. Pos.</th>
                <th style={{ background: '#e6fffa' }}>A2+</th>
                <th style={{ background: '#e6fffa' }}>B+</th>
                <th style={{ background: '#e6fffa' }}>C+</th>
                <th style={{ background: '#e6fffa' }}>D1+</th>
                <th style={{ background: '#e6fffa' }}>D2+</th>
                <th style={{ background: '#e6fffa' }}>E+</th>
                <th style={{ fontWeight: 'bold', color: '#dc2626' }}>Total Pos.</th>
                <th>IIP (%)</th>
                <th>IB</th>
                <th>Dep. Insp.</th>
                <th style={{ color: '#16a34a' }}>Dep. Elim.</th>
                <th>Dep. Trat.</th>
                <th>Imóv. Trat.</th>
                <th>Larvicida (g)</th>
              </tr>
            </thead>
            <tbody>
              {carregando ? (
                <tr>
                  <td colSpan="21" style={{ padding: '30px', color: '#64748b' }}>
                    <i className="fas fa-spinner fa-spin mr-2"></i> Carregando dados quinzenais de PE da semana {semana}...
                  </td>
                </tr>
              ) : dados.length === 0 ? (
                <tr>
                  <td colSpan="21" style={{ padding: '30px', color: '#64748b' }}>
                    Nenhum registro de Ponto Estratégico para a <strong>Regional {regional}</strong> na <strong>Semana {semana}</strong>.
                  </td>
                </tr>
              ) : (
                dados.map((linha, idx) => (
                  <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9', background: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                    <td style={{ padding: '10px 16px', textAlign: 'left', fontWeight: 'bold', color: '#1e293b' }}>{linha.bairro}</td>
                    <td>{linha.quarteiroesTrabalhados}</td>
                    <td style={{ fontWeight: 'bold', color: '#0d9488' }}>{linha.pontosEstrategicos}</td>
                    <td style={{ color: '#dc2626' }}>{linha.recusados}</td>
                    <td style={{ color: '#dc2626' }}>{linha.fechados}</td>
                    <td style={{ fontWeight: 'bold', color: '#2563eb' }}>{linha.tubos}</td>
                    <td style={{ fontWeight: 'bold', color: linha.imoveisPositivos > 0 ? '#dc2626' : '#64748b' }}>{linha.imoveisPositivos}</td>
                    <td>{linha.a2Positivos}</td>
                    <td>{linha.bPositivos}</td>
                    <td>{linha.cPositivos}</td>
                    <td>{linha.d1Positivos}</td>
                    <td>{linha.d2Positivos}</td>
                    <td>{linha.ePositivos}</td>
                    <td style={{ fontWeight: 'bold', color: linha.totalPositivos > 0 ? '#dc2626' : '#64748b' }}>{linha.totalPositivos}</td>
                    <td>{linha.indicePredial ? linha.indicePredial.toFixed(1) : '0.0'}%</td>
                    <td>{linha.indiceBreteau ? linha.indiceBreteau.toFixed(1) : '0.0'}</td>
                    <td>{linha.depositosInspecionados}</td>
                    <td style={{ color: '#16a34a', fontWeight: 'bold' }}>{linha.depositosEliminados}</td>
                    <td>{linha.depositosTratados}</td>
                    <td>{linha.imoveisTratados}</td>
                    <td>{linha.larvicidaGramas ? linha.larvicidaGramas.toFixed(1) : '0.0'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

function KpiCard({ titulo, valor, cor }) {
  return (
    <div style={{ background: '#ffffff', padding: '14px 16px', borderRadius: '8px', border: '1px solid #e2e8f0', borderLeft: `4px solid ${cor}` }}>
      <span style={{ fontSize: '11px', color: '#64748b', fontWeight: 'bold', display: 'block' }}>{titulo}</span>
      <h3 style={{ margin: '6px 0 0', fontSize: '20px', color: '#0f172a' }}>{valor}</h3>
    </div>
  );
}