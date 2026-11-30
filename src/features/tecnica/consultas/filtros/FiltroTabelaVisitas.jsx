import React, { useState } from 'react';
import api from '../../../../core/api';

export default function FiltroTabelaVisitas() {
    // 'agentes' = Produtividade Consolidada por ACE | 'detalhado' = Ficha Espelho (Imóvel a Imóvel)
    const [modoExtracao, setModoExtracao] = useState('agentes');

    const [resultadosDetalhados, setResultadosDetalhados] = useState([]);
    const [resultadosAgentes, setResultadosAgentes] = useState([]);
    const [loading, setLoading] = useState(false);
    const [erro, setErro] = useState(null);
    const [avancadoAberto, setAvancadoAberto] = useState(false);

    const [filtros, setFiltros] = useState({
        termoGeral: '',
        regional: '',
        bairro: '',
        tipoBoletim: '',
        ano: new Date().getFullYear().toString(),
        ciclo: '',
        semana: '',
        status: '',
        dataInicio: '',
        dataFim: ''
    });

    const colunasDetalhadas = [
        { id: 'id', label: 'ID' },
        { id: 'dataVisita', label: 'Data Visita' },
        { id: 'regional', label: 'Regional' },
        { id: 'tipoBoletim', label: 'Tipo Boletim' },
        { id: 'ciclo', label: 'Ciclo' },
        { id: 'semana', label: 'Semana' },
        { id: 'titularMatricula', label: 'Matrícula Titular' },
        { id: 'equipeParceiros', label: 'Parceiros' },
        { id: 'bairro', label: 'Bairro' },
        { id: 'quarteirao', label: 'Quarteirão' },
        { id: 'endereco', label: 'Endereço' },
        { id: 'numero', label: 'Nº' },
        { id: 'tipo', label: 'Tipo Imóvel' },
        { id: 'pendencia', label: 'Situação' },
        { id: 'focoEncontrado', label: 'Foco?' },
        { id: 'larvicidaGrama', label: 'Larvicida (g)' }
    ];

    const [colunasAtivas, setColunasAtivas] = useState({
        id: true,
        dataVisita: true,
        regional: true,
        tipoBoletim: true,
        ciclo: true,
        semana: true,
        titularMatricula: true,
        equipeParceiros: true,
        bairro: true,
        quarteirao: true,
        endereco: false,
        numero: false,
        tipo: true,
        pendencia: true,
        focoEncontrado: true,
        larvicidaGrama: false
    });

    const handleInputChange = (e) => {
        const { name, value } = e.target;
        setFiltros(prev => ({ ...prev, [name]: value }));
    };

    const montarParams = () => {
        const params = new URLSearchParams();
        if (filtros.termoGeral) params.append('termo', filtros.termoGeral.trim());
        if (filtros.regional) params.append('regional', filtros.regional);
        if (filtros.bairro) params.append('bairro', filtros.bairro.trim());
        if (filtros.tipoBoletim) params.append('tipoBoletim', filtros.tipoBoletim);
        if (filtros.ciclo) params.append('ciclo', filtros.ciclo);
        if (filtros.semana) params.append('semana', filtros.semana);
        if (filtros.ano) params.append('ano', filtros.ano);
        if (filtros.status) params.append('status', filtros.status);
        if (filtros.dataInicio) params.append('dataInicio', filtros.dataInicio);
        if (filtros.dataFim) params.append('dataFim', filtros.dataFim);
        return params;
    };

    const consultar = async (e) => {
        if (e) e.preventDefault();
        setLoading(true);
        setErro(null);

        try {
            const params = montarParams();

            // Consulta simultaneamente o consolidado por agente e a lista detalhada de visitas
            const [resAgentes, resVisitas] = await Promise.all([
                api.get(`/visitas/produtividade-agentes?${params.toString()}`),
                api.get(`/visitas/pesquisa?${params.toString()}`)
            ]);

            setResultadosAgentes(Array.isArray(resAgentes.data) ? resAgentes.data : []);
            setResultadosDetalhados(Array.isArray(resVisitas.data) ? resVisitas.data : []);
        } catch (err) {
            console.error('Erro ao consultar produção:', err);
            setErro('Falha ao consultar os dados no servidor. Verifique se o backend está online.');
        } finally {
            setLoading(false);
        }
    };

    const exportarCsv = () => {
        if (modoExtracao === 'agentes') {
            if (resultadosAgentes.length === 0) return;

            const cabecalho = [
                'Matrícula',
                'Nome do Agente',
                'Regional',
                'Total Imóveis',
                'Trabalhados',
                'Fechados',
                'Recusados',
                'Depósitos Inspecionados',
                'Depósitos Eliminados',
                'Focos Encontrados',
                'Larvicida (g)'
            ].join(';');

            const linhas = resultadosAgentes.map(ag => [
                ag.matricula ?? '',
                ag.nome ?? '',
                ag.regional ?? '',
                ag.totalImoveis ?? 0,
                ag.trabalhados ?? 0,
                ag.fechados ?? 0,
                ag.recusados ?? 0,
                ag.depositosInspecionados ?? 0,
                ag.depositosEliminados ?? 0,
                ag.focosEncontrados ?? 0,
                String(ag.larvicidaGramas ?? 0).replace('.', ',')
            ].join(';'));

            baixarArquivoCsv(
                `${cabecalho}\n${linhas.join('\n')}`,
                `produtividade_agentes_${filtros.regional || 'geral'}_${filtros.ano}.csv`
            );
        } else {
            if (resultadosDetalhados.length === 0) return;

            const ativas = colunasDetalhadas.filter(c => colunasAtivas[c.id]);
            const cabecalho = ativas.map(c => c.label).join(';');

            const linhas = resultadosDetalhados.map(row =>
                ativas.map(c => {
                    if (c.id === 'focoEncontrado') return row[c.id] ? 'SIM' : 'NÃO';
                    if (c.id === 'pendencia') return row[c.id] === 'NAO' ? 'NORMAL' : (row[c.id] ?? '');
                    if (c.id === 'larvicidaGrama') return String(row[c.id] ?? 0).replace('.', ',');
                    return String(row[c.id] ?? '').replace(/;/g, ',');
                }).join(';')
            );

            baixarArquivoCsv(
                `${cabecalho}\n${linhas.join('\n')}`,
                `extracao_visitas_${filtros.regional || 'geral'}_${filtros.ano}.csv`
            );
        }
    };

    const baixarArquivoCsv = (conteudoCsv, nomeArquivo) => {
        const blob = new Blob([`\uFEFF${conteudoCsv}`], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', nomeArquivo);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    };

    const qtdAtual = modoExtracao === 'agentes' ? resultadosAgentes.length : resultadosDetalhados.length;

    return (
        <>
            <div className="modulo-header">
                <div>
                    <h2>Produção de Campo e Visitas (ACE)</h2>
                    <p>Extraia a produção consolidada por agente (titular e dupla) ou o histórico detalhado de imóveis.</p>
                </div>
                <button className="btn-excel" onClick={exportarCsv} disabled={qtdAtual === 0}>
                    🟢 Exportar {modoExtracao === 'agentes' ? 'Produção por Agente' : 'Visitas'} (.csv)
                </button>
            </div>

            {/* SELETOR DE VISÃO PARA O RT */}
            <div className="d-flex flex-wrap mb-3" style={{ gap: '10px' }}>
                <button
                    type="button"
                    className={`br-button small ${modoExtracao === 'agentes' ? 'primary' : 'secondary'}`}
                    onClick={() => setModoExtracao('agentes')}
                >
                    <i className="fas fa-user-check mr-1"></i>
                    Produtividade por Agente ({resultadosAgentes.length})
                </button>
                <button
                    type="button"
                    className={`br-button small ${modoExtracao === 'detalhado' ? 'primary' : 'secondary'}`}
                    onClick={() => setModoExtracao('detalhado')}
                >
                    <i className="fas fa-list-alt mr-1"></i>
                    Imóveis Detalhados ({resultadosDetalhados.length})
                </button>
            </div>

            <form onSubmit={consultar} className="filtro-consulta-form">
                <div className="filtro-grupo">
                    <label>Matrícula / Quarteirão / Cód.:</label>
                    <input
                        type="text"
                        name="termoGeral"
                        value={filtros.termoGeral}
                        onChange={handleInputChange}
                        placeholder="Ex: matrícula do ACE..."
                    />
                </div>

                <div className="filtro-grupo">
                    <label>Regional:</label>
                    <select name="regional" value={filtros.regional} onChange={handleInputChange}>
                        <option value="">Todas</option>
                        <option value="NORTE">Norte</option>
                        <option value="SUL">Sul</option>
                        <option value="LESTE">Leste</option>
                        <option value="OESTE">Oeste</option>
                    </select>
                </div>

                <div className="filtro-grupo">
                    <label>Bairro:</label>
                    <input
                        type="text"
                        name="bairro"
                        value={filtros.bairro}
                        onChange={handleInputChange}
                        placeholder="Ex: Centro"
                    />
                </div>

                <div className="filtro-grupo">
                    <label>Tipo Boletim:</label>
                    <select name="tipoBoletim" value={filtros.tipoBoletim} onChange={handleInputChange}>
                        <option value="">Todos</option>
                        <option value="ROTINA">Rotina</option>
                        <option value="PE">Ponto Estratégico (PE)</option>
                        <option value="BLOQUEIO">Bloqueio</option>
                        <option value="LIRA">LIRAa</option>
                    </select>
                </div>

                <div className="filtro-grupo">
                    <label>Ano Epidem.:</label>
                    <input type="number" name="ano" value={filtros.ano} onChange={handleInputChange} />
                </div>

                <div className="filtro-grupo">
                    <label>Ciclo:</label>
                    <select name="ciclo" value={filtros.ciclo} onChange={handleInputChange}>
                        <option value="">Todos</option>
                        <option value="1">1</option>
                        <option value="2">2</option>
                        <option value="3">3</option>
                        <option value="4">4</option>
                        <option value="5">5</option>
                        <option value="6">6</option>
                    </select>
                </div>

                <div className="filtro-grupo">
                    <label>Semana (SE):</label>
                    <input
                        type="number"
                        min="1"
                        max="53"
                        name="semana"
                        value={filtros.semana}
                        onChange={handleInputChange}
                        placeholder="1-53"
                    />
                </div>

                <div className="filtro-grupo">
                    <label>Data Início:</label>
                    <input type="date" name="dataInicio" value={filtros.dataInicio} onChange={handleInputChange} />
                </div>

                <div className="filtro-grupo">
                    <label>Data Fim:</label>
                    <input type="date" name="dataFim" value={filtros.dataFim} onChange={handleInputChange} />
                </div>

                {modoExtracao === 'detalhado' && (
                    <div className="filtro-grupo">
                        <label>Situação / Foco:</label>
                        <select name="status" value={filtros.status} onChange={handleInputChange}>
                            <option value="">Todos</option>
                            <option value="TRABALHADO">Normal (Trabalhado)</option>
                            <option value="FECHADO">Fechado</option>
                            <option value="RECUSADO">Recusado</option>
                            <option value="COM_FOCO">Com Foco</option>
                            <option value="SEM_FOCO">Sem Foco</option>
                        </select>
                    </div>
                )}

                <div className="btn-filtrar-container">
                    <button type="submit" className="btn-filtrar" disabled={loading}>
                        {loading ? 'Buscando...' : '🔍 Filtrar'}
                    </button>
                </div>
            </form>

            {modoExtracao === 'detalhado' && (
                <div className="secao-avancada">
                    <button
                        type="button"
                        className="toggle-avancado-btn"
                        onClick={() => setAvancadoAberto(!avancadoAberto)}
                    >
                        {avancadoAberto ? '▲ Ocultar Configurações' : '⚙️ Customizar Colunas da Ficha Espelho'}
                    </button>
                    {avancadoAberto && (
                        <div className="painel-colunas">
                            <div className="grid-checkbox-colunas">
                                {colunasDetalhadas.map(c => (
                                    <label key={c.id} className="label-checkbox">
                                        <input
                                            type="checkbox"
                                            checked={!!colunasAtivas[c.id]}
                                            onChange={() => setColunasAtivas(p => ({ ...p, [c.id]: !p[c.id] }))}
                                        />
                                        {c.label}
                                    </label>
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            )}

            {erro && <div className="erro-mensagem">⚠️ {erro}</div>}

            {/* TABELA 1: PRODUTIVIDADE CONSOLIDADA POR AGENTE */}
            {modoExtracao === 'agentes' ? (
                <div className="tabela-scroll-container">
                    <table className="tabela-tecnica">
                        <thead>
                            <tr>
                                <th>Matrícula</th>
                                <th>Nome do Agente</th>
                                <th>Regional</th>
                                <th>Total Imóveis</th>
                                <th>Trabalhados</th>
                                <th>Fechados</th>
                                <th>Recusados</th>
                                <th>Dep. Insp.</th>
                                <th>Dep. Elim.</th>
                                <th>Focos</th>
                                <th>Larvicida (g)</th>
                            </tr>
                        </thead>
                        <tbody>
                            {resultadosAgentes.length === 0 ? (
                                <tr>
                                    <td colSpan={11} className="txt-center" style={{ padding: '30px', color: '#656575' }}>
                                        Clique em "Filtrar" para carregar a produtividade dos agentes no período selecionado.
                                    </td>
                                </tr>
                            ) : (
                                resultadosAgentes.map(ag => (
                                    <tr key={ag.matricula}>
                                        <td><strong>{ag.matricula}</strong></td>
                                        <td>{ag.nome}</td>
                                        <td>{ag.regional || '-'}</td>
                                        <td><strong>{ag.totalImoveis}</strong></td>
                                        <td>{ag.trabalhados}</td>
                                        <td>{ag.fechados}</td>
                                        <td>{ag.recusados}</td>
                                        <td>{ag.depositosInspecionados}</td>
                                        <td>{ag.depositosEliminados}</td>
                                        <td>
                                            <span className={`badge-status ${ag.focosEncontrados > 0 ? 'aguardando' : 'lido'}`}>
                                                {ag.focosEncontrados}
                                            </span>
                                        </td>
                                        <td>{Number(ag.larvicidaGramas || 0).toFixed(1)}</td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            ) : (
                /* TABELA 2: HISTÓRICO DETALHADO IMÓVEL A IMÓVEL */
                <div className="tabela-scroll-container">
                    <table className="tabela-tecnica">
                        <thead>
                            <tr>
                                {colunasDetalhadas.map(c => colunasAtivas[c.id] && <th key={c.id}>{c.label}</th>)}
                            </tr>
                        </thead>
                        <tbody>
                            {resultadosDetalhados.length === 0 ? (
                                <tr>
                                    <td colSpan={20} className="txt-center" style={{ padding: '30px', color: '#656575' }}>
                                        Nenhum dado de visitas carregado.
                                    </td>
                                </tr>
                            ) : (
                                resultadosDetalhados.map(row => (
                                    <tr key={row.id}>
                                        {colunasDetalhadas.map(c => colunasAtivas[c.id] && (
                                            <td key={c.id}>
                                                {c.id === 'focoEncontrado' ? (
                                                    <span className={`badge-status ${row.focoEncontrado ? 'aguardando' : 'lido'}`}>
                                                        {row.focoEncontrado ? 'SIM' : 'NÃO'}
                                                    </span>
                                                ) : c.id === 'pendencia' ? (
                                                    row.pendencia === 'NAO' ? 'NORMAL' : (row.pendencia ?? '-')
                                                ) : (
                                                    row[c.id] ?? '-'
                                                )}
                                            </td>
                                        ))}
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            )}
        </>
    );
}