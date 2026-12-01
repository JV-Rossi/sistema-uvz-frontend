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

  // Filtros compartilhados
  const [regional, setRegional] = useState('Sul');
  const [ano, setAno] = useState(2026);

  // Filtros específicos — Resumo Semanal (PNCD)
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

  // Filtro específico — LIRAa (SESP)
  const [cicloLira, setCicloLira] = useState('');

  // Estado de dados e UI
  const [dados, setDados] = useState([]);
  const [carregando, setCarregando] = useState(false);
  const [baixando, setBaixando] = useState('');
  const [erro, setErro] = useState('');

  // Garante regional válida ao entrar em P.E. (evita TODAS se o endpoint exigir uma regional)
  const handleTrocarDocumento = (novoDoc) => {
    setDocumentoAtivo(novoDoc);
    setErro('');
    setDados([]);
    if (novoDoc === 'PE' && regional === 'TODAS') {
      setRegional('Sul');
    }
  };

  // Consolida visitas LIRAa por bairro para prévia da remessa SESP
  const consolidarVisitasLira = (visitas) => {
    const mapa = new Map();
    visitas.forEach((v) => {
      const chave = `${(v.regional || '').toUpperCase()}|${(v.bairro || 'NÃO INFORMADO').toUpperCase()}`;
      if (!mapa.has(chave)) {
        mapa.set(chave, {
          regional: v.regional || '-',
          bairro: v.bairro || 'NÃO INFORMADO',
          quarteiroes: new Set(),
          imoveisInspecionados: 0,
          fechados: 0,
          recusados: 0,
          imoveisPositivos: 0,
          a2: 0, b: 0, c: 0, d1: 0, d2: 0, e: 0,
          larvicidaGramas: 0
        });
      }
      const item = mapa.get(chave);
      if (v.quarteirao) item.quarteiroes.add(String(v.quarteirao).trim());

      const pend = (v.pendencia || 'NAO').toUpperCase().trim();
      if (pend === 'FECHADO') {
        item.fechados += 1;
      } else if (pend === 'RECUSADO') {
        item.recusados += 1;
      } else {
        item.imoveisInspecionados += 1;
      }

      if (v.focoEncontrado) item.imoveisPositivos += 1;
      item.a2 += Number(v.a2 || 0);
      item.b += Number(v.b || 0);
      item.c += Number(v.c || 0);
      item.d1 += Number(v.d1 || 0);
      item.d2 += Number(v.d2 || 0);
      item.e += Number(v.e || 0);
      item.larvicidaGramas += Number(v.larvicidaGrama || 0);
    });

    return Array.from(mapa.values()).map((item) => {
      const iip = item.imoveisInspecionados > 0
        ? (item.imoveisPositivos * 100) / item.imoveisInspecionados
        : 0;
      return {
        ...item,
        quarteiroesTrabalhados: item.quarteiroes.size,
        totalDepositos: item.a2 + item.b + item.c + item.d1 + item.d2 + item.e,
        indicePredial: iip
      };
    });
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
        const regPe = regional === 'TODAS' ? 'Sul' : regional;
        const res = await api.get('/relatorios/resumo-pe/dados', {
          params: { regional: regPe, ano, semana }
        });
        setDados(Array.isArray(res.data) ? res.data : []);
      } else if (documentoAtivo === 'LIRAA') {
        const params = { tipoBoletim: 'LIRA', ano };
        if (regional !== 'TODAS') params.regional = regional;
        if (cicloLira) params.ciclo = cicloLira;
        if (bairroBusca.trim()) params.bairro = bairroBusca.trim();

        const res = await api.get('/visitas/pesquisa', { params });
        const lista = Array.isArray(res.data) ? res.data : [];
        setDados(consolidarVisitasLira(lista));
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

  // Download de arquivos binários (.xlsx / .xls) vindos do servidor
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
      if (chaveLoading.includes('SESP')) {
        alert(
          'O layout estadual (SESP) ainda não foi vinculado no servidor para este documento.\n' +
          'Você já pode usar "Exportar Recorte (.csv)" ou anexar o modelo oficial da SESP para ativarmos este botão.'
        );
      } else {
        alert('Template oficial não encontrado para esta regional ou erro ao gerar a planilha no servidor.');
      }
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
        'Bairro', 'Quart. Trab.', 'PE Inspec.', 'Recus.', 'Fech.', 'Tubos', 'Imóv. Pos.',
        'A2+', 'B+', 'C+', 'D1+', 'D2+', 'E+', 'Total Pos.', 'IIP (%)', 'IB',
        'Dep. Insp.', 'Dep. Elim.', 'Dep. Trat.', 'Imóv. Trat.', 'Larvicida (g)'
      ];
      linhas = dados.map((l) => [
        l.bairro || '', l.quarteiroesTrabalhados || 0, l.pontosEstrategicos || 0,
        l.recusados || 0, l.fechados || 0, l.tubos || 0, l.imoveisPositivos || 0,
        l.a2Positivos || 0, l.bPositivos || 0, l.cPositivos || 0,
        l.d1Positivos || 0, l.d2Positivos || 0, l.ePositivos || 0, l.totalPositivos || 0,
        Number(l.indicePredial || 0).toFixed(1).replace('.', ','),
        Number(l.indiceBreteau || 0).toFixed(1).replace('.', ','),
        l.depositosInspecionados || 0, l.depositosEliminados || 0,
        l.depositosTratados || 0, l.imoveisTratados || 0,
        Number(l.larvicidaGramas || 0).toFixed(1).replace('.', ',')
      ]);
    } else {
      cabecalho = [
        'Regional', 'Bairro', 'Quart. Trab.', 'Imóveis Inspec.', 'Positivos', 'IIP (%)',
        'Fechados', 'Recusados', 'A2', 'B', 'C', 'D1', 'D2', 'E', 'Total Dep.', 'Larvicida (g)'
      ];
      linhas = dados.map((l) => [
        l.regional, l.bairro, l.quarteiroesTrabalhados, l.imoveisInspecionados, l.imoveisPositivos,
        Number(l.indicePredial || 0).toFixed(2).replace('.', ','),
        l.fechados, l.recusados, l.a2, l.b, l.c, l.d1, l.d2, l.e, l.totalDepositos,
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
    link.setAttribute('download', `${documentoAtivo}_${regional}_${ano}.csv`);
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

  const totaisPe = useMemo(() => dados.reduce((acc, i) => ({
    pe: acc.pe + (i.pontosEstrategicos || 0),
    positivos: acc.positivos + (i.imoveisPositivos || 0),
    tubos: acc.tubos + (i.tubos || 0),
    depPos: acc.depPos + (i.totalPositivos || 0),
    eliminados: acc.eliminados + (i.depositosEliminados || 0),
    larvicida: acc.larvicida + (i.larvicidaGramas || 0)
  }), { pe: 0, positivos: 0, tubos: 0, depPos: 0, eliminados: 0, larvicida: 0 }), [dados]);

  const totaisLira = useMemo(() => {
    const base = dados.reduce((acc, i) => ({
      imoveis: acc.imoveis + (i.imoveisInspecionados || 0),
      positivos: acc.positivos + (i.imoveisPositivos || 0),
      pendencias: acc.pendencias + (i.fechados || 0) + (i.recusados || 0),
      depositos: acc.depositos + (i.totalDepositos || 0),
      larvicida: acc.larvicida + (i.larvicidaGramas || 0)
    }), { imoveis: 0, positivos: 0, pendencias: 0, depositos: 0, larvicida: 0 });
    return {
      ...base,
      iipGeral: base.imoveis > 0 ? (base.positivos * 100) / base.imoveis : 0
    };
  }, [dados]);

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
            Consolidação e emissão dos relatórios rotineiros encaminhados pela CVSA aos órgãos externos de vigilância.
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
            Consolidação por distrito, semana epidemiológica, ciclo ou mês no layout oficial do PNCD.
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
            Inspeções quinzenais em borracharias, cemitérios e ferros-velhos com saídas separadas para PNCD e SESP.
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
            Resultado amostral (IIP, estratos e tipos de depósitos) para encaminhamento estadual à SESP.
          </p>
        </button>
      </div>

      {/* PAINEL DE FILTROS E BOTÕES DE EXPORTAÇÃO */}
      <div className="painel-filtros-card">
        <div className="painel-filtros-grid">
          <div className="filtro-grupo">
            <label>Distrito / Regional</label>
            <select value={regional} onChange={(e) => setRegional(e.target.value)}>
              {documentoAtivo !== 'PE' && <option value="TODAS">Todos os Distritos</option>}
              <option value="Norte">Norte</option>
              <option value="Sul">Sul</option>
              <option value="Leste">Leste</option>
              <option value="Oeste">Oeste</option>
            </select>
          </div>

          {/* FILTROS ESPECÍFICOS: ROTINA PNCD */}
          {documentoAtivo === 'ROTINA_PNCD' && (
            <>
              <div className="filtro-grupo">
                <label>Recorte</label>
                <select value={modoPeriodo} onChange={(e) => setModoPeriodo(e.target.value)}>
                  <option value="SEMANA">Por Semana (SE)</option>
                  <option value="CICLO">Por Ciclo (1º–6º)</option>
                  <option value="MES">Por Mês</option>
                  <option value="ANUAL">Ano Completo</option>
                  <option value="INTERVALO">Período Livre</option>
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

              {modoPeriodo === 'INTERVALO' && (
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

          {/* FILTROS ESPECÍFICOS: P.E. */}
          {documentoAtivo === 'PE' && (
            <>
              <div className="filtro-grupo">
                <label>Semana Epidemiológica</label>
                <select value={semana} onChange={(e) => setSemana(e.target.value)}>
                  {Array.from({ length: 52 }, (_, i) => String(i + 1).padStart(2, '0')).map((sem) => (
                    <option key={sem} value={sem}>Semana {sem}</option>
                  ))}
                </select>
              </div>
              <div className="filtro-grupo">
                <label>Ano</label>
                <input type="number" value={ano} onChange={(e) => setAno(Number(e.target.value))} />
              </div>
            </>
          )}

          {/* FILTROS ESPECÍFICOS: LIRAa */}
          {documentoAtivo === 'LIRAA' && (
            <>
              <div className="filtro-grupo">
                <label>Levantamento / Ciclo</label>
                <select value={cicloLira} onChange={(e) => setCicloLira(e.target.value)}>
                  <option value="">Todos os Ciclos</option>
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
                <label>Bairro</label>
                <input
                  type="text"
                  placeholder="Filtrar bairro..."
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

        {/* RODAPÉ DO CARD DE FILTROS: OPÇÕES + BOTÕES DE EXPORTAÇÃO POR ÓRGÃO */}
        <div className="painel-filtros-rodape">
          {documentoAtivo === 'ROTINA_PNCD' ? (
            <label className="checkbox-inline-gov">
              <input
                type="checkbox"
                checked={incluirHistoricoExcel}
                disabled={modoPeriodo === 'INTERVALO' || (tipoBoletim !== 'ROTINA' && tipoBoletim !== 'TODOS')}
                onChange={(e) => setIncluirHistoricoExcel(e.target.checked)}
              />
              Somar histórico da planilha legada (use desmarcado para ver apenas dados dos tablets)
            </label>
          ) : (
            <span style={{ fontSize: '12.5px', color: '#64748b' }}>
              <i className="fas fa-info-circle mr-1"></i>
              {documentoAtivo === 'PE'
                ? 'Selecione abaixo o formato de saída conforme o órgão de destino (PNCD ou SESP).'
                : 'Prévia consolidada dos boletins LIRAa enviados pelos agentes para remessa à SESP.'}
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
                disabled={baixando !== '' || regional === 'TODAS'}
                title={regional === 'TODAS' ? 'Selecione um distrito específico para baixar a planilha oficial' : ''}
                onClick={() =>
                  baixarArquivoServidor(
                    'ROTINA_PNCD',
                    '/relatorios/resumo-semanal/exportar-excel',
                    { regional, ano, tipoBoletim },
                    `Resumo_Semanal_${regional.toUpperCase()}_${ano}.xlsx`
                  )
                }
              >
                <i className={`fas ${baixando === 'ROTINA_PNCD' ? 'fa-spinner fa-spin' : 'fa-file-excel'}`}></i>
                Exportar Oficial — PNCD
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
                      `Resumo_PE_PNCD_${regional.toUpperCase()}_${ano}.xls`
                    )
                  }
                >
                  <i className={`fas ${baixando === 'PE_PNCD' ? 'fa-spinner fa-spin' : 'fa-file-excel'}`}></i>
                  Exportar P.E. — PNCD
                </button>

                <button
                  type="button"
                  className="btn-export-sesp"
                  disabled={baixando !== ''}
                  onClick={() =>
                    baixarArquivoServidor(
                      'PE_SESP',
                      '/relatorios/resumo-pe/exportar-sesp',
                      { regional, ano, semana },
                      `Resumo_PE_SESP_${regional.toUpperCase()}_${ano}.xlsx`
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
                    `LIRAa_SESP_${regional.toUpperCase()}_${ano}.xlsx`
                  )
                }
              >
                <i className={`fas ${baixando === 'LIRAA_SESP' ? 'fa-spinner fa-spin' : 'fa-file-download'}`}></i>
                Exportar LIRAa — SESP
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
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#dc2626' }}>
            <span>Imóveis Positivos</span>
            <strong>{totaisPe.positivos}</strong>
          </div>
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#2563eb' }}>
            <span>Tubos / Amostras</span>
            <strong>{totaisPe.tubos}</strong>
          </div>
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#d97706' }}>
            <span>Depósitos Positivos</span>
            <strong>{totaisPe.depPos}</strong>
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
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#0d9488' }}>
            <span>Imóveis Inspecionados</span>
            <strong>{totaisLira.imoveis}</strong>
          </div>
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#dc2626' }}>
            <span>Imóveis Positivos</span>
            <strong>{totaisLira.positivos}</strong>
          </div>
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#b91c1c' }}>
            <span>IIP Geral (%)</span>
            <strong>{totaisLira.iipGeral.toFixed(2)}%</strong>
          </div>
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#d97706' }}>
            <span>Depósitos Inspecionados</span>
            <strong>{totaisLira.depositos}</strong>
          </div>
          <div className="kpi-card-consulta" style={{ borderLeftColor: '#64748b' }}>
            <span>Pendências (Fec + Rec)</span>
            <strong>{totaisLira.pendencias}</strong>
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
          <table className="tabela-tecnica tabela-pncd" style={{ minWidth: '1150px' }}>
            <thead>
              <tr>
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
                <tr><td colSpan={21} className="txt-center" style={{ padding: '28px' }}><i className="fas fa-spinner fa-spin mr-2"></i> Carregando...</td></tr>
              ) : dados.length === 0 ? (
                <tr><td colSpan={21} className="txt-center" style={{ padding: '28px', color: '#64748b' }}>Nenhum registro de Ponto Estratégico para {regional} na Semana {semana}.</td></tr>
              ) : (
                dados.map((l, idx) => (
                  <tr key={idx}>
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
                    <td>{Number(l.indicePredial || 0).toFixed(1)}%</td>
                    <td>{Number(l.indiceBreteau || 0).toFixed(1)}</td>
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
          <table className="tabela-tecnica tabela-pncd" style={{ minWidth: '1000px' }}>
            <thead>
              <tr>
                <th>Regional</th>
                <th className="col-esq">Bairro</th>
                <th>Quart.</th>
                <th style={{ color: '#1351b4' }}>Inspecionados</th>
                <th style={{ color: '#dc2626' }}>Positivos</th>
                <th style={{ color: '#b91c1c' }}>IIP (%)</th>
                <th style={{ color: '#dc2626' }}>Fec.</th>
                <th style={{ color: '#dc2626' }}>Rec.</th>
                <th>A2</th>
                <th>B</th>
                <th>C</th>
                <th>D1</th>
                <th>D2</th>
                <th>E</th>
                <th>Tot. Dep.</th>
                <th>Larvicida (g)</th>
              </tr>
            </thead>
            <tbody>
              {carregando ? (
                <tr><td colSpan={16} className="txt-center" style={{ padding: '28px' }}><i className="fas fa-spinner fa-spin mr-2"></i> Carregando boletins LIRAa...</td></tr>
              ) : dados.length === 0 ? (
                <tr><td colSpan={16} className="txt-center" style={{ padding: '28px', color: '#64748b' }}>Nenhum boletim do tipo LIRAa encontrado para o recorte selecionado.</td></tr>
              ) : (
                dados.map((l, idx) => (
                  <tr key={idx}>
                    <td>{l.regional}</td>
                    <td className="col-esq" style={{ fontWeight: 700 }}>{l.bairro}</td>
                    <td>{l.quarteiroesTrabalhados}</td>
                    <td style={{ fontWeight: 700, color: '#1351b4' }}>{l.imoveisInspecionados}</td>
                    <td style={{ fontWeight: 700, color: l.imoveisPositivos > 0 ? '#dc2626' : '#64748b' }}>{l.imoveisPositivos}</td>
                    <td style={{ fontWeight: 700 }}>{Number(l.indicePredial || 0).toFixed(2)}%</td>
                    <td style={{ color: '#dc2626' }}>{l.fechados}</td>
                    <td style={{ color: '#dc2626' }}>{l.recusados}</td>
                    <td>{l.a2}</td>
                    <td>{l.b}</td>
                    <td>{l.c}</td>
                    <td>{l.d1}</td>
                    <td>{l.d2}</td>
                    <td>{l.e}</td>
                    <td style={{ fontWeight: 700 }}>{l.totalDepositos}</td>
                    <td>{Number(l.larvicidaGramas || 0).toFixed(1)}</td>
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