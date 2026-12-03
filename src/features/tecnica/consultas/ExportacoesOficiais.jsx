import React, { useState, useEffect, useMemo } from 'react';
import api from '../../../core/api';
import './ConsultasExportacoes.css';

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

export default function ExportacoesOficiais() {
  // 'ROTINA_PNCD' | 'PE' | 'LIRAA'
  const [documentoAtivo, setDocumentoAtivo] = useState('ROTINA_PNCD');

  // Filtros compartilhados ('TODAS' = Geral Cuiabá / Município)
  const [regional, setRegional] = useState('TODAS');
  const [ano, setAno] = useState(2026);

  // Filtros de período (Rotina e P.E.)
  const [modoPeriodo, setModoPeriodo] = useState('SEMANA');
  const [semana, setSemana] = useState('01');
  const [ciclo, setCiclo] = useState(1);
  const [mes, setMes] = useState(1);
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const [tipoBoletim, setTipoBoletim] = useState('ROTINA');
  const [agrupamento, setAgrupamento] = useState('LOCALIDADE');
  const [bairroBusca, setBairroBusca] = useState('');
  const [incluirHistoricoExcel, setIncluirHistoricoExcel] = useState(false);

  // Filtro específico — LIRAa
  const [cicloLira, setCicloLira] = useState('');

  // Estado de dados e UI
  const [dados, setDados] = useState([]);
  const [carregando, setCarregando] = useState(false);
  const [baixando, setBaixando] = useState('');
  const [erro, setErro] = useState('');

  const isGeralCuiaba = regional === 'TODAS';

  const handleTrocarDocumento = (novoDoc) => {
    setDocumentoAtivo(novoDoc);
    setErro('');
    setDados([]);
    if (novoDoc === 'PE' && modoPeriodo === 'INTERVALO') {
      setModoPeriodo('SEMANA');
    }
  };

  const carregarDados = async () => {
    setCarregando(true);
    setErro('');

    try {
      if (documentoAtivo === 'ROTINA_PNCD') {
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

        const res = await api.get('/relatorios/resumo-semanal/dados', { params });
        setDados(Array.isArray(res.data) ? res.data : []);
      } else if (documentoAtivo === 'PE') {
        const params = { regional, ano, modoPeriodo };
        if (modoPeriodo === 'SEMANA') params.semana = semana;
        if (modoPeriodo === 'CICLO') params.ciclo = ciclo;
        if (modoPeriodo === 'MES') params.mes = mes;
        if (bairroBusca.trim()) params.bairro = bairroBusca.trim();

        const res = await api.get('/relatorios/resumo-pe/dados', { params });
        setDados(Array.isArray(res.data) ? res.data : []);
      } else if (documentoAtivo === 'LIRAA') {
        const params = { regional, ano };
        if (cicloLira) params.ciclo = cicloLira;
        if (bairroBusca.trim()) params.bairro = bairroBusca.trim();

        const res = await api.get('/relatorios/liraa/dados', { params });
        setDados(Array.isArray(res.data) ? res.data : []);
      }
    } catch (err) {
      console.error('Erro ao carregar dados de exportação oficial:', err);
      setErro('Não foi possível consultar os dados no servidor. Aguarde alguns segundos e tente novamente.');
      setDados([]);
    } finally {
      setCarregando(false);
    }
  };

  useEffect(() => {
    if (documentoAtivo === 'ROTINA_PNCD' && modoPeriodo === 'INTERVALO' && (!dataInicio || !dataFim)) {
      return;
    }
    carregarDados();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    documentoAtivo, regional, ano, modoPeriodo, semana, ciclo, mes,
    dataInicio, dataFim, tipoBoletim, agrupamento, incluirHistoricoExcel, cicloLira
  ]);

  const baixarArquivoServidor = async (chaveLoading, endpoint, params, nomeFallback) => {
    setBaixando(chaveLoading);
    try {
      const response = await api.get(endpoint, { params, responseType: 'blob' });
      const disposition = response.headers['content-disposition'] || '';
      const matchNome = disposition.match(/filename="?([^"]+)"?/i);
      const nomeArquivo = matchNome ? matchNome[1] : nomeFallback;

      const url = window.URL.createObjectURL(new Blob([response.data]));
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', nomeArquivo);
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error(`Erro ao exportar (${chaveLoading}):`, err);
      alert('Não foi possível gerar a planilha Excel no servidor. Verifique a conexão e tente novamente.');
    } finally {
      setBaixando('');
    }
  };

  const handleExportarCsv = () => {
    if (dados.length === 0) return;

    let cabecalho = [];
    let linhas = [];

    if (documentoAtivo === 'ROTINA_PNCD') {
      cabecalho = [
        'Regional', 'Zona', 'Cód', 'Desm',
        agrupamento === 'LOCALIDADE' ? 'Bairro' : 'Período',
        'Quart. Trab.', 'Casa', 'Ap/Kit', 'Tot. Res.', 'Comércio', 'Igreja',
        'TB', 'PE', 'OP', 'Total Imóveis', 'Recusados', 'Fechados',
        'A2', 'B', 'C', 'D1', 'D2', 'E', 'Total Dep.',
        'Eliminados', 'Dep. Trat.', 'Imóv. Trat.', 'Larvicida (g)', 'Focos'
      ];
      linhas = dados.map((l) => [
        l.regional || regional, l.zona || '', l.codigo || '', l.desmembramento || '',
        l.bairro || l.periodoLabel || '',
        l.quarteiroesTrabalhados || 0, l.casas || 0, l.apartamentos || 0, l.totalResidencias || 0,
        l.comercios || 0, l.igrejas || 0, l.terrenos || 0, l.pontosEstrategicos || 0, l.orgaosPublicos || 0,
        l.totalImoveis || 0, l.recusados || 0, l.fechados || 0,
        l.a2 || 0, l.b || 0, l.c || 0, l.d1 || 0, l.d2 || 0, l.e || 0, l.totalDepositos || 0,
        l.eliminados || 0, l.depositosTratados || 0, l.imoveisTratados || 0,
        Number(l.larvicidaGramas || 0).toFixed(1).replace('.', ','), l.focos || 0
      ]);
    } else if (documentoAtivo === 'PE') {
      cabecalho = [
        'Regional', 'Bairro', 'Quart. Trab.', 'PE Inspec.', 'Recus.', 'Fech.', 'Tubos', 'Imóv. Pos.',
        'A2+', 'B+', 'C+', 'D1+', 'D2+', 'E+', 'Total Pos.', 'IIP (%)', 'IB',
        'Dep. Insp.', 'Dep. Elim.', 'Dep. Trat.', 'Imóv. Trat.', 'Larvicida (g)'
      ];
      linhas = dados.map((l) => [
        l.regional || regional, l.bairro || '', l.quarteiroesTrabalhados || 0, l.pontosEstrategicos || 0,
        l.recusados || 0, l.fechados || 0, l.tubos || 0, l.imoveisPositivos || 0,
        l.a2Positivos || 0, l.bPositivos || 0, l.cPositivos || 0,
        l.d1Positivos || 0, l.d2Positivos || 0, l.ePositivos || 0, l.totalPositivos || 0,
        Number(l.indicePredial || 0).toFixed(2).replace('.', ','),
        Number(l.indiceBreteau || 0).toFixed(2).replace('.', ','),
        l.depositosInspecionados || 0, l.depositosEliminados || 0,
        l.depositosTratados || 0, l.imoveisTratados || 0,
        Number(l.larvicidaGramas || 0).toFixed(1).replace('.', ',')
      ]);
    } else {
      cabecalho = [
        'Estrato', 'Regional', 'Bairro',
        'Campo TB', 'Campo Outros', 'Campo A2', 'Campo B', 'Campo C', 'Campo D1', 'Campo D2', 'Campo E', 'Campo Tubitos',
        'Lab Total Tubitos',
        'Aeg TB', 'Aeg Outros', 'Aeg A2', 'Aeg B', 'Aeg C', 'Aeg D1', 'Aeg D2', 'Aeg E', 'Aeg Total',
        'Alb TB', 'Alb Outros', 'Alb A2', 'Alb B', 'Alb C', 'Alb D1', 'Alb D2', 'Alb E', 'Alb Total',
        'Sab TB', 'Sab Outros', 'Sab A2', 'Sab B', 'Sab C', 'Sab D1', 'Sab D2', 'Sab E', 'Sab Total',
        'IIP A. aegypti (%)'
      ];
      linhas = dados.map((l) => [
        l.estrato || '--', l.regional || '', l.bairro || '',
        l.imoveisTb || 0, l.imoveisOutros || 0,
        l.campoA2 || 0, l.campoB || 0, l.campoC || 0, l.campoD1 || 0, l.campoD2 || 0, l.campoE || 0, l.campoTubitos || 0,
        l.labTotalTubitos || 0,
        l.aegImoveisTb || 0, l.aegImoveisOutros || 0,
        l.aegA2 || 0, l.aegB || 0, l.aegC || 0, l.aegD1 || 0, l.aegD2 || 0, l.aegE || 0, l.aegTotal || 0,
        l.albImoveisTb || 0, l.albImoveisOutros || 0,
        l.albA2 || 0, l.albB || 0, l.albC || 0, l.albD1 || 0, l.albD2 || 0, l.albE || 0, l.albTotal || 0,
        l.sabImoveisTb || 0, l.sabImoveisOutros || 0,
        l.sabA2 || 0, l.sabB || 0, l.sabC || 0, l.sabD1 || 0, l.sabD2 || 0, l.sabE || 0, l.sabTotal || 0,
        Number(l.iipAegypti || 0).toFixed(2).replace('.', ',')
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
    link.setAttribute('download', `${documentoAtivo}_${isGeralCuiaba ? 'CUIABA' : regional}_${ano}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  };

  // Totais dinâmicos
  const totaisRotina = useMemo(() => dados.reduce((acc, i) => ({
    quarteiroes: acc.quarteiroes + (i.quarteiroesTrabalhados || 0),
    casas: acc.casas + (i.casas || 0),
    apartamentos: acc.apartamentos + (i.apartamentos || 0),
    totalResidencias: acc.totalResidencias + (i.totalResidencias || 0),
    comercios: acc.comercios + (i.comercios || 0),
    igrejas: acc.igrejas + (i.igrejas || 0),
    terrenos: acc.terrenos + (i.terrenos || 0),
    pontosEstrategicos: acc.pontosEstrategicos + (i.pontosEstrategicos || 0),
    orgaosPublicos: acc.orgaosPublicos + (i.orgaosPublicos || 0),
    totalImoveis: acc.totalImoveis + (i.totalImoveis || 0),
    recusados: acc.recusados + (i.recusados || 0),
    fechados: acc.fechados + (i.fechados || 0),
    a2: acc.a2 + (i.a2 || 0), b: acc.b + (i.b || 0), c: acc.c + (i.c || 0),
    d1: acc.d1 + (i.d1 || 0), d2: acc.d2 + (i.d2 || 0), e: acc.e + (i.e || 0),
    totalDepositos: acc.totalDepositos + (i.totalDepositos || 0),
    eliminados: acc.eliminados + (i.eliminados || 0),
    depositosTratados: acc.depositosTratados + (i.depositosTratados || 0),
    imoveisTratados: acc.imoveisTratados + (i.imoveisTratados || 0),
    larvicidaGramas: acc.larvicidaGramas + (i.larvicidaGramas || 0),
    focos: acc.focos + (i.focos || 0)
  }), {
    quarteiroes: 0, casas: 0, apartamentos: 0, totalResidencias: 0, comercios: 0, igrejas: 0,
    terrenos: 0, pontosEstrategicos: 0, orgaosPublicos: 0, totalImoveis: 0, recusados: 0, fechados: 0,
    a2: 0, b: 0, c: 0, d1: 0, d2: 0, e: 0, totalDepositos: 0, eliminados: 0,
    depositosTratados: 0, imoveisTratados: 0, larvicidaGramas: 0, focos: 0
  }), [dados]);

  const totaisPe = useMemo(() => {
    const base = dados.reduce((acc, i) => ({
      pe: acc.pe + (i.pontosEstrategicos || 0),
      positivos: acc.positivos + (i.imoveisPositivos || 0),
      tubos: acc.tubos + (i.tubos || 0),
      depPos: acc.depPos + (i.totalPositivos || 0),
      eliminados: acc.eliminados + (i.depositosEliminados || 0),
      larvicida: acc.larvicida + (i.larvicidaGramas || 0)
    }), { pe: 0, positivos: 0, tubos: 0, depPos: 0, eliminados: 0, larvicida: 0 });
    return {
      ...base,
      iipGeral: base.pe > 0 ? (base.positivos * 100) / base.pe : 0,
      ibGeral: base.pe > 0 ? (base.depPos * 100) / base.pe : 0
    };
  }, [dados]);

  const totaisLira = useMemo(() => {
    const base = dados.reduce((acc, i) => ({
      tb: acc.tb + (i.imoveisTb || 0),
      outros: acc.outros + (i.imoveisOutros || 0),
      campoTubitos: acc.campoTubitos + (i.campoTubitos || 0),
      labTubitos: acc.labTubitos + (i.labTotalTubitos || 0),
      aegImoveis: acc.aegImoveis + (i.aegImoveisTb || 0) + (i.aegImoveisOutros || 0),
      aegRecipientes: acc.aegRecipientes + (i.aegTotal || 0),
      albRecipientes: acc.albRecipientes + (i.albTotal || 0),
      sabRecipientes: acc.sabRecipientes + (i.sabTotal || 0)
    }), {
      tb: 0, outros: 0, campoTubitos: 0, labTubitos: 0,
      aegImoveis: 0, aegRecipientes: 0, albRecipientes: 0, sabRecipientes: 0
    });
    const totalImov = base.tb + base.outros;
    return {
      ...base,
      totalImoveis: totalImov,
      iipAegypti: totalImov > 0 ? (base.aegImoveis * 100) / totalImov : 0
    };
  }, [dados]);

  const rotuloEscopo = isGeralCuiaba ? 'Geral Cuiabá' : `Distrito ${regional}`;

  return (
    <div className="consultas-container">
      {/* CABEÇALHO */}
      <header className="consultas-header">
        <div>
          <h1>
            <i className="fas fa-file-export" aria-hidden="true"></i>
            Exportações Oficiais (PNCD &amp; SESP)
          </h1>
          <p>
            Emissão das planilhas oficiais nos moldes Regional e Geral Cuiabá (Município), cruzando produção de campo e laudos do laboratório.
          </p>
        </div>
      </header>

      {/* SELETOR EM CARDS DOS 3 DOCUMENTOS OFICIAIS */}
      <div className="export-cards-grid">
        <button
          type="button"
          className={`export-doc-card ${documentoAtivo === 'ROTINA_PNCD' ? 'ativo' : ''}`}
          onClick={() => handleTrocarDocumento('ROTINA_PNCD')}
        >
          <div className="export-doc-topo">
            <div className="export-doc-icone"><i className="fas fa-table"></i></div>
            <div className="export-doc-badges">
              <span className="badge-destino pncd">PNCD</span>
            </div>
          </div>
          <h3 className="export-doc-titulo">Resumo Semanal — Rotina</h3>
          <p className="export-doc-desc">
            Planilha Regional (semanas, ciclos, mensal e localidades) ou Consolidado Geral Cuiabá (5 abas).
          </p>
        </button>

        <button
          type="button"
          className={`export-doc-card ${documentoAtivo === 'PE' ? 'ativo' : ''}`}
          onClick={() => handleTrocarDocumento('PE')}
        >
          <div className="export-doc-topo">
            <div className="export-doc-icone"><i className="fas fa-industry"></i></div>
            <div className="export-doc-badges">
              <span className="badge-destino pncd">PNCD</span>
              <span className="badge-destino sesp">SESP</span>
            </div>
          </div>
          <h3 className="export-doc-titulo">Pontos Estratégicos (P.E.)</h3>
          <p className="export-doc-desc">
            Inspeções quinzenais cruzadas com tubos laudados (A2+ a E+, IIP e IB) — Regional ou Geral Cuiabá.
          </p>
        </button>

        <button
          type="button"
          className={`export-doc-card ${documentoAtivo === 'LIRAA' ? 'ativo' : ''}`}
          onClick={() => handleTrocarDocumento('LIRAA')}
        >
          <div className="export-doc-topo">
            <div className="export-doc-icone"><i className="fas fa-vial"></i></div>
            <div className="export-doc-badges">
              <span className="badge-destino sesp">SESP</span>
            </div>
          </div>
          <h3 className="export-doc-titulo">Levantamento LIRAa</h3>
          <p className="export-doc-desc">
            Campo (TB/Outros) + Laboratório (A. aegypti, A. albopictus e Sabethes) por Estrato — 3 ou 9 abas.
          </p>
        </button>
      </div>

      {/* PAINEL DE FILTROS E BOTÕES DE EXPORTAÇÃO */}
      <div className="painel-filtros-card">
        <div className="painel-filtros-grid">
          <div className="filtro-grupo">
            <label>Escopo / Distrito</label>
            <select value={regional} onChange={(e) => setRegional(e.target.value)}>
              <option value="TODAS">Geral Cuiabá (Município)</option>
              <option value="Norte">Distrito Norte</option>
              <option value="Sul">Distrito Sul</option>
              <option value="Leste">Distrito Leste</option>
              <option value="Oeste">Distrito Oeste</option>
            </select>
          </div>

          {/* FILTROS: ROTINA PNCD E P.E. */}
          {(documentoAtivo === 'ROTINA_PNCD' || documentoAtivo === 'PE') && (
            <>
              <div className="filtro-grupo">
                <label>Recorte</label>
                <select value={modoPeriodo} onChange={(e) => setModoPeriodo(e.target.value)}>
                  <option value="SEMANA">Por Semana (SE)</option>
                  <option value="CICLO">Por Ciclo (1º–6º)</option>
                  <option value="MES">Por Mês</option>
                  <option value="ANUAL">Ano Completo</option>
                  {documentoAtivo === 'ROTINA_PNCD' && <option value="INTERVALO">Período Livre</option>}
                </select>
              </div>

              {modoPeriodo === 'SEMANA' && (
                <div className="filtro-grupo">
                  <label>Semana (SE)</label>
                  <select value={semana} onChange={(e) => setSemana(e.target.value)}>
                    {Array.from({ length: 52 }, (_, i) => String(i + 1).padStart(2, '0')).map((sem) => (
                      <option key={sem} value={sem}>Semana {sem}</option>
                    ))}
                  </select>
                </div>
              )}

              {modoPeriodo === 'CICLO' && (
                <div className="filtro-grupo">
                  <label>Ciclo</label>
                  <select value={ciclo} onChange={(e) => setCiclo(Number(e.target.value))}>
                    {CICLOS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </div>
              )}

              {modoPeriodo === 'MES' && (
                <div className="filtro-grupo">
                  <label>Mês</label>
                  <select value={mes} onChange={(e) => setMes(Number(e.target.value))}>
                    {MESES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                  </select>
                </div>
              )}

              {documentoAtivo === 'ROTINA_PNCD' && modoPeriodo === 'INTERVALO' && (
                <>
                  <div className="filtro-grupo">
                    <label>Data Início</label>
                    <input type="date" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} />
                  </div>
                  <div className="filtro-grupo">
                    <label>Data Fim</label>
                    <input type="date" value={dataFim} onChange={(e) => setDataFim(e.target.value)} />
                  </div>
                </>
              )}

              {modoPeriodo !== 'INTERVALO' && (
                <div className="filtro-grupo">
                  <label>Ano</label>
                  <input type="number" value={ano} onChange={(e) => setAno(Number(e.target.value))} />
                </div>
              )}

              {documentoAtivo === 'ROTINA_PNCD' && (
                <>
                  <div className="filtro-grupo">
                    <label>Boletim</label>
                    <select value={tipoBoletim} onChange={(e) => setTipoBoletim(e.target.value)}>
                      <option value="ROTINA">Rotina</option>
                      <option value="BLOQUEIO">Bloqueio</option>
                      <option value="TODOS">Todos</option>
                    </select>
                  </div>

                  <div className="filtro-grupo">
                    <label>Agrupar por</label>
                    <select value={agrupamento} onChange={(e) => setAgrupamento(e.target.value)}>
                      <option value="LOCALIDADE">Bairro / Desmembramento</option>
                      <option value="SEMANA">Semana Epidemiológica</option>
                      <option value="MES">Mês</option>
                    </select>
                  </div>
                </>
              )}

              <div className="filtro-grupo">
                <label>Filtrar Bairro</label>
                <input
                  type="text"
                  placeholder="Ex: Tijucal..."
                  value={bairroBusca}
                  onChange={(e) => setBairroBusca(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && carregarDados()}
                />
              </div>
            </>
          )}

          {/* FILTROS: LIRAa */}
          {documentoAtivo === 'LIRAA' && (
            <>
              <div className="filtro-grupo">
                <label>Levantamento / Ciclo</label>
                <select value={cicloLira} onChange={(e) => setCicloLira(e.target.value)}>
                  <option value="">Todos os Levantamentos</option>
                  <option value="1">1º LIRAa</option>
                  <option value="2">2º LIRAa</option>
                  <option value="3">3º LIRAa</option>
                  <option value="4">4º LIRAa</option>
                </select>
              </div>
              <div className="filtro-grupo">
                <label>Ano</label>
                <input type="number" value={ano} onChange={(e) => setAno(Number(e.target.value))} />
              </div>
              <div className="filtro-grupo">
                <label>Filtrar Bairro</label>
                <input
                  type="text"
                  placeholder="Ex: CPA 1..."
                  value={bairroBusca}
                  onChange={(e) => setBairroBusca(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && carregarDados()}
                />
              </div>
            </>
          )}

          <div className="btn-filtrar-container">
            <button type="button" className="btn-filtrar" onClick={carregarDados} disabled={carregando}>
              <i className={`fas ${carregando ? 'fa-spinner fa-spin' : 'fa-sync-alt'}`}></i>
              {carregando ? 'Atualizando...' : 'Atualizar'}
            </button>
          </div>
        </div>

        {/* RODAPÉ DO CARD DE FILTROS */}
        <div className="painel-filtros-rodape">
          {documentoAtivo === 'ROTINA_PNCD' ? (
            <label className="checkbox-inline-gov">
              <input
                type="checkbox"
                checked={incluirHistoricoExcel}
                disabled={modoPeriodo === 'INTERVALO' || (tipoBoletim !== 'ROTINA' && tipoBoletim !== 'TODOS')}
                onChange={(e) => setIncluirHistoricoExcel(e.target.checked)}
              />
              Somar histórico da planilha legada (desmarcado exibe apenas dados do SISAM)
            </label>
          ) : (
            <span style={{ fontSize: '12.5px', color: '#64748b' }}>
              <i className="fas fa-info-circle mr-1"></i>
              {documentoAtivo === 'PE'
                ? `Saída oficial em .xlsx (${isGeralCuiaba ? '5 abas municipais' : 'ciclos + mensal + semanas do distrito'}).`
                : `Saída oficial em .xlsx (${isGeralCuiaba ? '9 abas: NSLO + 4 distritos + 4 estratos positivos' : '3 abas: distrito + NSLO + estratos positivos'}).`}
            </span>
          )}

          <div className="acoes-exportacao">
            <button
              type="button"
              className="btn-excel"
              onClick={handleExportarCsv}
              disabled={dados.length === 0}
            >
              <i className="fas fa-file-csv"></i> Exportar Recorte (.csv)
            </button>

            {documentoAtivo === 'ROTINA_PNCD' && (
              <button
                type="button"
                className="btn-export-primary"
                disabled={baixando !== ''}
                onClick={() =>
                  baixarArquivoServidor(
                    'ROTINA_PNCD',
                    '/relatorios/resumo-semanal/exportar-excel',
                    { regional, ano, tipoBoletim },
                    `Resumo_Semanal_${isGeralCuiaba ? 'CUIABA' : regional.toUpperCase()}_${ano}.xlsx`
                  )
                }
              >
                <i className={`fas ${baixando === 'ROTINA_PNCD' ? 'fa-spinner fa-spin' : 'fa-file-excel'}`}></i>
                Exportar PNCD ({rotuloEscopo})
              </button>
            )}

            {documentoAtivo === 'PE' && (
              <>
                <button
                  type="button"
                  className="btn-export-primary"
                  disabled={baixando !== ''}
                  onClick={() =>
                    baixarArquivoServidor(
                      'PE_PNCD',
                      '/relatorios/resumo-pe/exportar-excel',
                      { regional, ano },
                      `Resumo_PE_${isGeralCuiaba ? 'CUIABA' : regional.toUpperCase()}_${ano}.xlsx`
                    )
                  }
                >
                  <i className={`fas ${baixando === 'PE_PNCD' ? 'fa-spinner fa-spin' : 'fa-file-excel'}`}></i>
                  Exportar P.E. ({rotuloEscopo})
                </button>

                <button
                  type="button"
                  className="btn-export-sesp"
                  disabled={baixando !== ''}
                  onClick={() =>
                    baixarArquivoServidor(
                      'PE_SESP',
                      '/relatorios/resumo-pe/exportar-sesp',
                      { regional, ano },
                      `Resumo_PE_SESP_${isGeralCuiaba ? 'CUIABA' : regional.toUpperCase()}_${ano}.xlsx`
                    )
                  }
                >
                  <i className={`fas ${baixando === 'PE_SESP' ? 'fa-spinner fa-spin' : 'fa-file-download'}`}></i>
                  Exportar P.E. — SESP
                </button>
              </>
            )}

            {documentoAtivo === 'LIRAA' && (
              <button
                type="button"
                className="btn-export-sesp"
                disabled={baixando !== ''}
                onClick={() =>
                  baixarArquivoServidor(
                    'LIRAA_SESP',
                    '/relatorios/liraa/exportar-sesp',
                    { regional, ano, ciclo: cicloLira || undefined },
                    `LIRAa_${isGeralCuiaba ? 'CUIABA_GERAL' : regional.toUpperCase()}_${ano}.xlsx`
                  )
                }
              >
                <i className={`fas ${baixando === 'LIRAA_SESP' ? 'fa-spinner fa-spin' : 'fa-file-excel'}`}></i>
                Exportar LIRAa ({rotuloEscopo})
              </button>
            )}
          </div>
        </div>
      </div>

      {erro && (
        <div className="erro-mensagem">
          <i className="fas fa-exclamation-triangle"></i> {erro}
        </div>
      )}

      {/* ==================== KPIs ==================== */}
      {documentoAtivo === 'ROTINA_PNCD' && (
        <div className="kpi-grid-consultas">
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#1351b4' }}>
            <span>Imóveis Inspecionados</span>
            <strong>{totaisRotina.totalImoveis.toLocaleString('pt-BR')}</strong>
          </div>
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#dc2626' }}>
            <span>Pendências (Fec / Rec)</span>
            <strong>{totaisRotina.fechados + totaisRotina.recusados} ({totaisRotina.fechados}F / {totaisRotina.recusados}R)</strong>
          </div>
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#d97706' }}>
            <span>Dep. Inspecionados</span>
            <strong>{totaisRotina.totalDepositos.toLocaleString('pt-BR')}</strong>
          </div>
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#168821' }}>
            <span>Dep. Eliminados</span>
            <strong>{totaisRotina.eliminados.toLocaleString('pt-BR')}</strong>
          </div>
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#0284c7' }}>
            <span>Tratados (Dep / Imóv)</span>
            <strong>{totaisRotina.depositosTratados} / {totaisRotina.imoveisTratados}</strong>
          </div>
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#7c3aed' }}>
            <span>Larvicida (g)</span>
            <strong>{totaisRotina.larvicidaGramas.toFixed(1)} g</strong>
          </div>
        </div>
      )}

      {documentoAtivo === 'PE' && (
        <div className="kpi-grid-consultas">
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#0d9488' }}>
            <span>P.E. Inspecionados</span>
            <strong>{totaisPe.pe}</strong>
          </div>
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#2563eb' }}>
            <span>Tubos Coletados</span>
            <strong>{totaisPe.tubos}</strong>
          </div>
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#dc2626' }}>
            <span>Imóveis / Dep. Positivos</span>
            <strong>{totaisPe.positivos} / {totaisPe.depPos}</strong>
          </div>
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#b91c1c' }}>
            <span>IIP (%) / IB</span>
            <strong>{totaisPe.iipGeral.toFixed(2)}% / {totaisPe.ibGeral.toFixed(2)}</strong>
          </div>
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#168821' }}>
            <span>Dep. Eliminados</span>
            <strong>{totaisPe.eliminados}</strong>
          </div>
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#7c3aed' }}>
            <span>Larvicida (g)</span>
            <strong>{totaisPe.larvicida.toFixed(1)} g</strong>
          </div>
        </div>
      )}

      {documentoAtivo === 'LIRAA' && (
        <div className="kpi-grid-consultas">
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#1351b4' }}>
            <span>Imóveis (TB / Outros)</span>
            <strong>{totaisLira.totalImoveis} ({totaisLira.tb} TB / {totaisLira.outros})</strong>
          </div>
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#2563eb' }}>
            <span>Tubitos (Campo / Lab +)</span>
            <strong>{totaisLira.campoTubitos} / {totaisLira.labTubitos}</strong>
          </div>
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#dc2626' }}>
            <span>A. aegypti (Recip. +)</span>
            <strong>{totaisLira.aegRecipientes}</strong>
          </div>
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#168821' }}>
            <span>A. albopictus (Recip. +)</span>
            <strong>{totaisLira.albRecipientes}</strong>
          </div>
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#0d9488' }}>
            <span>Sabethes (Recip. +)</span>
            <strong>{totaisLira.sabRecipientes}</strong>
          </div>
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#b91c1c' }}>
            <span>IIP Geral (A. aegypti)</span>
            <strong>{totaisLira.iipAegypti.toFixed(2)}%</strong>
          </div>
        </div>
      )}

      {/* ==================== TABELAS DE PRÉVIA ==================== */}
      <div className="tabela-scroll-container">
        {documentoAtivo === 'ROTINA_PNCD' && (
          <table className="tabela-tecnica tabela-pncd" style={{ minWidth: '1300px' }}>
            <thead>
              <tr>
                {agrupamento === 'LOCALIDADE' && (
                  <>
                    <th>Zona</th>
                    <th>Cód</th>
                    <th>Desm</th>
                  </>
                )}
                <th className="col-esq">
                  {agrupamento === 'LOCALIDADE' ? 'Bairro' : (agrupamento === 'SEMANA' ? 'Semana' : 'Mês')}
                </th>
                <th>Quart.</th>
                <th>Casa</th>
                <th>Ap/Kit</th>
                <th>Tot. Res.</th>
                <th>Com.</th>
                <th>Igr.</th>
                <th>TB</th>
                <th>PE</th>
                <th>OP</th>
                <th style={{ color: '#1351b4' }}>Total Imóv.</th>
                <th style={{ color: '#dc2626' }}>Rec.</th>
                <th style={{ color: '#dc2626' }}>Fec.</th>
                <th>A2</th>
                <th>B</th>
                <th>C</th>
                <th>D1</th>
                <th>D2</th>
                <th>E</th>
                <th>Tot. Dep.</th>
                <th style={{ color: '#168821' }}>Elim.</th>
                <th>Dep. Trat.</th>
                <th>Imóv. Trat.</th>
                <th>Larvicida (g)</th>
                <th style={{ color: '#b91c1c' }}>Focos</th>
              </tr>
            </thead>
            <tbody>
              {carregando ? (
                <tr><td colSpan={28} className="txt-center" style={{ padding: '28px' }}><i className="fas fa-spinner fa-spin mr-2"></i> Carregando...</td></tr>
              ) : dados.length === 0 ? (
                <tr><td colSpan={28} className="txt-center" style={{ padding: '28px', color: '#64748b' }}>Nenhum registro encontrado para os filtros selecionados.</td></tr>
              ) : (
                dados.map((l, idx) => (
                  <tr key={idx}>
                    {agrupamento === 'LOCALIDADE' && (
                      <>
                        <td>{l.zona || '-'}</td>
                        <td>{l.codigo || '-'}</td>
                        <td>{l.desmembramento || '*'}</td>
                      </>
                    )}
                    <td className="col-esq" style={{ fontWeight: 700 }}>{l.bairro || l.periodoLabel}</td>
                    <td>{l.quarteiroesTrabalhados}</td>
                    <td>{l.casas}</td>
                    <td>{l.apartamentos}</td>
                    <td style={{ fontWeight: 700 }}>{l.totalResidencias}</td>
                    <td>{l.comercios}</td>
                    <td>{l.igrejas}</td>
                    <td>{l.terrenos}</td>
                    <td>{l.pontosEstrategicos}</td>
                    <td>{l.orgaosPublicos}</td>
                    <td style={{ fontWeight: 700, color: '#1351b4' }}>{l.totalImoveis}</td>
                    <td style={{ color: '#dc2626' }}>{l.recusados}</td>
                    <td style={{ color: '#dc2626' }}>{l.fechados}</td>
                    <td>{l.a2}</td>
                    <td>{l.b}</td>
                    <td>{l.c}</td>
                    <td>{l.d1}</td>
                    <td>{l.d2}</td>
                    <td>{l.e}</td>
                    <td style={{ fontWeight: 700 }}>{l.totalDepositos}</td>
                    <td style={{ color: '#168821', fontWeight: 700 }}>{l.eliminados}</td>
                    <td>{l.depositosTratados}</td>
                    <td>{l.imoveisTratados}</td>
                    <td>{Number(l.larvicidaGramas || 0).toFixed(1)}</td>
                    <td style={{ fontWeight: 700, color: l.focos > 0 ? '#dc2626' : '#94a3b8' }}>{l.focos}</td>
                  </tr>
                ))
              )}
            </tbody>
            {dados.length > 0 && (
              <tfoot>
                <tr>
                  <td colSpan={agrupamento === 'LOCALIDADE' ? 4 : 1} className="col-esq">
                    TOTAL ({dados.length} {dados.length === 1 ? 'linha' : 'linhas'})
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
                  <td style={{ color: '#1351b4' }}>{totaisRotina.totalImoveis}</td>
                  <td style={{ color: '#dc2626' }}>{totaisRotina.recusados}</td>
                  <td style={{ color: '#dc2626' }}>{totaisRotina.fechados}</td>
                  <td>{totaisRotina.a2}</td>
                  <td>{totaisRotina.b}</td>
                  <td>{totaisRotina.c}</td>
                  <td>{totaisRotina.d1}</td>
                  <td>{totaisRotina.d2}</td>
                  <td>{totaisRotina.e}</td>
                  <td>{totaisRotina.totalDepositos}</td>
                  <td style={{ color: '#168821' }}>{totaisRotina.eliminados}</td>
                  <td>{totaisRotina.depositosTratados}</td>
                  <td>{totaisRotina.imoveisTratados}</td>
                  <td>{totaisRotina.larvicidaGramas.toFixed(1)}</td>
                  <td style={{ color: '#b91c1c' }}>{totaisRotina.focos}</td>
                </tr>
              </tfoot>
            )}
          </table>
        )}

        {documentoAtivo === 'PE' && (
          <table className="tabela-tecnica tabela-pncd" style={{ minWidth: '1220px' }}>
            <thead>
              <tr>
                {isGeralCuiaba && <th>Regional</th>}
                <th className="col-esq">Bairro</th>
                <th>Quart.</th>
                <th>PE Inspec.</th>
                <th style={{ color: '#dc2626' }}>Rec.</th>
                <th style={{ color: '#dc2626' }}>Fec.</th>
                <th>Tubos</th>
                <th style={{ color: '#dc2626' }}>Imóv. Pos.</th>
                <th>A2+</th>
                <th>B+</th>
                <th>C+</th>
                <th>D1+</th>
                <th>D2+</th>
                <th>E+</th>
                <th style={{ color: '#dc2626' }}>Total Pos.</th>
                <th>IIP (%)</th>
                <th>IB</th>
                <th>Dep. Insp.</th>
                <th style={{ color: '#168821' }}>Dep. Elim.</th>
                <th>Dep. Trat.</th>
                <th>Imóv. Trat.</th>
                <th>Larvicida (g)</th>
              </tr>
            </thead>
            <tbody>
              {carregando ? (
                <tr><td colSpan={isGeralCuiaba ? 22 : 21} className="txt-center" style={{ padding: '28px' }}><i className="fas fa-spinner fa-spin mr-2"></i> Carregando...</td></tr>
              ) : dados.length === 0 ? (
                <tr><td colSpan={isGeralCuiaba ? 22 : 21} className="txt-center" style={{ padding: '28px', color: '#64748b' }}>Nenhum registro de Ponto Estratégico encontrado para os filtros selecionados.</td></tr>
              ) : (
                dados.map((l, idx) => (
                  <tr key={idx}>
                    {isGeralCuiaba && <td>{l.regional || '-'}</td>}
                    <td className="col-esq" style={{ fontWeight: 700 }}>{l.bairro}</td>
                    <td>{l.quarteiroesTrabalhados}</td>
                    <td style={{ fontWeight: 700, color: '#0d9488' }}>{l.pontosEstrategicos}</td>
                    <td style={{ color: '#dc2626' }}>{l.recusados}</td>
                    <td style={{ color: '#dc2626' }}>{l.fechados}</td>
                    <td style={{ fontWeight: 700, color: '#2563eb' }}>{l.tubos}</td>
                    <td style={{ fontWeight: 700, color: l.imoveisPositivos > 0 ? '#dc2626' : '#64748b' }}>{l.imoveisPositivos}</td>
                    <td>{l.a2Positivos}</td>
                    <td>{l.bPositivos}</td>
                    <td>{l.cPositivos}</td>
                    <td>{l.d1Positivos}</td>
                    <td>{l.d2Positivos}</td>
                    <td>{l.ePositivos}</td>
                    <td style={{ fontWeight: 700, color: l.totalPositivos > 0 ? '#dc2626' : '#64748b' }}>{l.totalPositivos}</td>
                    <td>{Number(l.indicePredial || 0).toFixed(2)}%</td>
                    <td>{Number(l.indiceBreteau || 0).toFixed(2)}</td>
                    <td>{l.depositosInspecionados}</td>
                    <td style={{ color: '#168821', fontWeight: 700 }}>{l.depositosEliminados}</td>
                    <td>{l.depositosTratados}</td>
                    <td>{l.imoveisTratados}</td>
                    <td>{Number(l.larvicidaGramas || 0).toFixed(1)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        )}

        {documentoAtivo === 'LIRAA' && (
          <table className="tabela-tecnica tabela-pncd" style={{ minWidth: '1750px' }}>
            <thead>
              <tr>
                <th colSpan={2} style={{ background: '#e2e8f0' }}>IDENTIFICAÇÃO</th>
                <th colSpan={9} style={{ background: '#dbeafe', color: '#1351b4' }}>PREENCHIMENTO DE CAMPO</th>
                <th style={{ background: '#fef9c3', color: '#854d0e' }}>LAB</th>
                <th colSpan={9} style={{ background: '#fee2e2', color: '#991b1b' }}>LABORATÓRIO — Aedes aegypti</th>
                <th colSpan={9} style={{ background: '#dcfce7', color: '#166534' }}>LABORATÓRIO — Aedes albopictus</th>
                <th colSpan={9} style={{ background: '#ccfbf1', color: '#115e59' }}>LABORATÓRIO — Sabethes</th>
              </tr>
              <tr>
                <th>Estrato</th>
                <th className="col-esq">Bairro</th>
                <th>TB</th>
                <th>Outros</th>
                <th>A2</th>
                <th>B</th>
                <th>C</th>
                <th>D1</th>
                <th>D2</th>
                <th>E</th>
                <th>Tubitos</th>
                <th>Tot. Tub.</th>
                <th>TB</th>
                <th>Out.</th>
                <th>A2</th>
                <th>B</th>
                <th>C</th>
                <th>D1</th>
                <th>D2</th>
                <th>E</th>
                <th>Tot.</th>
                <th>TB</th>
                <th>Out.</th>
                <th>A2</th>
                <th>B</th>
                <th>C</th>
                <th>D1</th>
                <th>D2</th>
                <th>E</th>
                <th>Tot.</th>
                <th>TB</th>
                <th>Out.</th>
                <th>A2</th>
                <th>B</th>
                <th>C</th>
                <th>D1</th>
                <th>D2</th>
                <th>E</th>
                <th>Tot.</th>
              </tr>
            </thead>
            <tbody>
              {carregando ? (
                <tr><td colSpan={39} className="txt-center" style={{ padding: '28px' }}><i className="fas fa-spinner fa-spin mr-2"></i> Carregando apuração LIRAa...</td></tr>
              ) : dados.length === 0 ? (
                <tr><td colSpan={39} className="txt-center" style={{ padding: '28px', color: '#64748b' }}>Nenhum boletim LIRAa encontrado para o recorte selecionado.</td></tr>
              ) : (
                dados.map((l, idx) => (
                  <tr key={idx}>
                    <td style={{ fontWeight: 700 }}>{l.estrato}</td>
                    <td className="col-esq" style={{ fontWeight: 700 }}>{l.bairro}</td>
                    <td>{l.imoveisTb}</td>
                    <td>{l.imoveisOutros}</td>
                    <td>{l.campoA2}</td>
                    <td>{l.campoB}</td>
                    <td>{l.campoC}</td>
                    <td>{l.campoD1}</td>
                    <td>{l.campoD2}</td>
                    <td>{l.campoE}</td>
                    <td style={{ fontWeight: 700, color: '#1351b4' }}>{l.campoTubitos}</td>
                    <td style={{ fontWeight: 700, background: '#fefce8' }}>{l.labTotalTubitos}</td>

                    <td>{l.aegImoveisTb}</td>
                    <td>{l.aegImoveisOutros}</td>
                    <td>{l.aegA2}</td>
                    <td>{l.aegB}</td>
                    <td>{l.aegC}</td>
                    <td>{l.aegD1}</td>
                    <td>{l.aegD2}</td>
                    <td>{l.aegE}</td>
                    <td style={{ fontWeight: 700, color: l.aegTotal > 0 ? '#dc2626' : '#94a3b8' }}>{l.aegTotal}</td>

                    <td>{l.albImoveisTb}</td>
                    <td>{l.albImoveisOutros}</td>
                    <td>{l.albA2}</td>
                    <td>{l.albB}</td>
                    <td>{l.albC}</td>
                    <td>{l.albD1}</td>
                    <td>{l.albD2}</td>
                    <td>{l.albE}</td>
                    <td style={{ fontWeight: 700, color: l.albTotal > 0 ? '#168821' : '#94a3b8' }}>{l.albTotal}</td>

                    <td>{l.sabImoveisTb}</td>
                    <td>{l.sabImoveisOutros}</td>
                    <td>{l.sabA2}</td>
                    <td>{l.sabB}</td>
                    <td>{l.sabC}</td>
                    <td>{l.sabD1}</td>
                    <td>{l.sabD2}</td>
                    <td>{l.sabE}</td>
                    <td style={{ fontWeight: 700, color: l.sabTotal > 0 ? '#0d9488' : '#94a3b8' }}>{l.sabTotal}</td>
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