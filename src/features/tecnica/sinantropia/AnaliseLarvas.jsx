import React, { useState, useEffect } from 'react';
import api from '../../../core/api';
import './AnaliseLarvas.css';
import { listaAgentes as listaAgentesOficiais } from '../../../shared/utils/dadosAgentes.js';

const ESTADO_INICIAL_LAUDO = {
    aegyptiLarvas: 0,
    aegyptiPupas: 0,
    albopictusLarvas: 0,
    albopictusPupas: 0,
    sabethesLarvas: 0,
    sabethesPupas: 0,
    outrosEspecificar: '',
    resultadoFinal: 'NEGATIVO',
    laboratorista: ''
};

export default function AnaliseLarvas() {
    const [amostrasAguardando, setAmostrasAguardando] = useState([]);
    const [carregando, setCarregando] = useState(true);
    const [amostraSelecionada, setAmostraSelecionada] = useState(null);
    const [laudo, setLaudo] = useState(ESTADO_INICIAL_LAUDO);

    useEffect(() => {
        carregarAmostrasPendentes();
    }, []);

    const obterNomeAgente = (matriculaOuTexto) => {
        if (!matriculaOuTexto || matriculaOuTexto === 'Não informado') {
            return 'Não informado';
        }
        const encontrado = listaAgentesOficiais.find(
            a => a.matricula == matriculaOuTexto || a.value == matriculaOuTexto
        );
        return encontrado?.nome || encontrado?.label || matriculaOuTexto;
    };

    const carregarAmostrasPendentes = async () => {
        try {
            setCarregando(true);
            const response = await api.get('/amostras/pendentes');
            const dadosDoBanco = Array.isArray(response.data) ? response.data : [];

            const amostrasFormatadas = dadosDoBanco.map(tubo => {
                const numImovel = tubo.visita?.numero || 'S/N';
                const compImovel = tubo.visita?.complemento ? ` (${tubo.visita.complemento})` : '';

                return {
                    id: tubo.id,
                    numeroTubo: tubo.numeroTubo || String(tubo.id),
                    agente: tubo.visita?.titularMatricula || 'Não informado',
                    distrito: tubo.visita?.regional || 'Não informado',
                    bairro: tubo.visita?.bairro || 'Não informado',
                    rua: tubo.visita?.endereco || 'Não informado',
                    imovel: `${numImovel}${compImovel}`,
                    tipoTrabalho: tubo.visita?.tipoBoletim || 'Rotina (ACE)',
                    tipoDeposito: tubo.deposito,
                    dataColeta: tubo.visita?.dataVisita
                        ? new Date(`${tubo.visita.dataVisita}T00:00:00`).toLocaleDateString('pt-BR')
                        : '---'
                };
            });

            setAmostrasAguardando(amostrasFormatadas);
        } catch (error) {
            console.error('Erro na comunicação com a API:', error);
            setAmostrasAguardando([]);
        } finally {
            setCarregando(false);
        }
    };

    const handleInputChange = (field, val, isNumeric = true) => {
        const value = isNumeric ? Math.max(0, parseInt(val, 10) || 0) : val;

        setLaudo(prev => {
            const novo = { ...prev, [field]: value };
            if (isNumeric) {
                const totalVetores =
                    novo.aegyptiLarvas + novo.aegyptiPupas +
                    novo.albopictusLarvas + novo.albopictusPupas +
                    novo.sabethesLarvas + novo.sabethesPupas;
                novo.resultadoFinal = totalVetores > 0 ? 'POSITIVO' : 'NEGATIVO';
            }
            return novo;
        });
    };

    const salvarAnalise = async (e) => {
        e.preventDefault();

        try {
            const response = await api.put(`/amostras/${amostraSelecionada.id}/laudo`, laudo);

            if (response.status === 200 || response.status === 204) {
                alert(`Laudo da Amostra #${amostraSelecionada.numeroTubo} salvo com sucesso!`);
                setAmostrasAguardando(prev => prev.filter(a => a.id !== amostraSelecionada.id));
                setAmostraSelecionada(null);
                setLaudo(ESTADO_INICIAL_LAUDO);
            } else {
                alert('Erro ao processar e salvar o laudo no servidor.');
            }
        } catch (error) {
            console.error('Falha de rede ao enviar laudo:', error);
            alert('Não foi possível conectar ao servidor. Verifique a API.');
        }
    };

    return (
        <div className="container-cadastro-user">
            <header className="pb-3 mb-4 border-bottom header-bancada">
                <h1 className="text-weight-semi-bold mb-1 titulo-laboratorio">
                    <i className="fas fa-vials mr-2" aria-hidden="true"></i> Laboratório de Entomologia — Vetores
                </h1>
                <p className="mb-0 text-muted">
                    Recebimento, triagem e lançamento de exames microscópicos de amostras de larvas/pupas (Rotina, P.E., Bloqueio e LIRAa).
                </p>
            </header>

            {!amostraSelecionada ? (
                <div>
                    <div className="br-card p-3 mb-3 card-alerta-notificacao">
                        <p className="mb-0 font-weight-bold">
                            <i className="fas fa-bell mr-2" aria-hidden="true"></i> Notificações de Campo: {amostrasAguardando.length} amostra(s) aguardando análise entomológica.
                        </p>
                    </div>

                    <div className="tabela-scroll-container">
                        <table className="tabela-tecnica">
                            <thead>
                                <tr>
                                    <th>Nº Amostra</th>
                                    <th>Agente de Campo</th>
                                    <th>Distrito</th>
                                    <th>Tipo de Trabalho</th>
                                    <th>Depósito</th>
                                    <th>Data Coleta</th>
                                    <th className="txt-center">Ação</th>
                                </tr>
                            </thead>
                            <tbody>
                                {carregando ? (
                                    <tr>
                                        <td colSpan="7" className="txt-center py-4">
                                            <i className="fas fa-spinner fa-spin mr-2"></i> Conectando à bancada digital da UVZ...
                                        </td>
                                    </tr>
                                ) : amostrasAguardando.length === 0 ? (
                                    <tr>
                                        <td colSpan="7" className="txt-center text-muted py-4">
                                            Nenhuma amostra pendente de análise no momento.
                                        </td>
                                    </tr>
                                ) : (
                                    amostrasAguardando.map((amostra) => (
                                        <tr key={amostra.id}>
                                            <td className="font-weight-bold id-amostra-destaque">
                                                #{amostra.numeroTubo}
                                            </td>
                                            <td>{obterNomeAgente(amostra.agente)}</td>
                                            <td>{amostra.distrito}</td>
                                            <td>{amostra.tipoTrabalho}</td>
                                            <td>{amostra.tipoDeposito || '-'}</td>
                                            <td>{amostra.dataColeta}</td>
                                            <td className="txt-center">
                                                <button
                                                    className="br-button primary btn-tabela-analisar"
                                                    onClick={() => {
                                                        setLaudo(ESTADO_INICIAL_LAUDO);
                                                        setAmostraSelecionada(amostra);
                                                    }}
                                                >
                                                    <i className="fas fa-microscope mr-1" aria-hidden="true"></i> Analisar Amostra
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            ) : (
                <div className="form-wrapper">
                    <button
                        className="toggle-avancado-btn mb-3 btn-voltar-painel"
                        onClick={() => setAmostraSelecionada(null)}
                    >
                        <i className="fas fa-arrow-left mr-2" aria-hidden="true"></i> Voltar para a lista de amostras
                    </button>

                    <div className="br-card p-3 mb-4 card-informacao-amostra">
                        <h4 className="text-primary mb-2">
                            Amostra sob Análise: <strong>#{amostraSelecionada.numeroTubo}</strong>{' '}
                            <span className="text-muted text-down-01">(Protocolo #{amostraSelecionada.id})</span>
                        </h4>

                        <div className="grid-info-amostra">
                            <div><strong>Coletado por:</strong> {obterNomeAgente(amostraSelecionada.agente)}</div>
                            <div><strong>Distrito:</strong> {amostraSelecionada.distrito}</div>
                            <div><strong>Bairro:</strong> {amostraSelecionada.bairro}</div>
                            <div><strong>Rua:</strong> {amostraSelecionada.rua}</div>
                            <div><strong>Imóvel:</strong> {amostraSelecionada.imovel}</div>
                            <div><strong>Tipo de Trabalho:</strong> {amostraSelecionada.tipoTrabalho}</div>
                            <div><strong>Tipo de Depósito:</strong> {amostraSelecionada.tipoDeposito}</div>
                        </div>
                    </div>

                    <form onSubmit={salvarAnalise} className="form-cadastro-equipe">
                        <div className="sessao-titulo mb-3">Discriminação de Espécies (Padrão PNCD / LIRAa)</div>

                        <div className="grid-form mb-4">
                            <div className="form-group p-3 card-especie-grupo">
                                <h4 className="titulo-especie-aedes">Aedes aegypti</h4>
                                <label className="mt-2">Qtd. Larvas:</label>
                                <input type="number" min="0" className="br-input" value={laudo.aegyptiLarvas} onChange={(e) => handleInputChange('aegyptiLarvas', e.target.value)} />
                                <label className="mt-2">Qtd. Pupas:</label>
                                <input type="number" min="0" className="br-input" value={laudo.aegyptiPupas} onChange={(e) => handleInputChange('aegyptiPupas', e.target.value)} />
                            </div>

                            <div className="form-group p-3 card-especie-grupo">
                                <h4 className="titulo-especie-aedes">Aedes albopictus</h4>
                                <label className="mt-2">Qtd. Larvas:</label>
                                <input type="number" min="0" className="br-input" value={laudo.albopictusLarvas} onChange={(e) => handleInputChange('albopictusLarvas', e.target.value)} />
                                <label className="mt-2">Qtd. Pupas:</label>
                                <input type="number" min="0" className="br-input" value={laudo.albopictusPupas} onChange={(e) => handleInputChange('albopictusPupas', e.target.value)} />
                            </div>

                            <div className="form-group p-3 card-especie-grupo">
                                <h4 className="titulo-especie-aedes" style={{ color: '#0d9488' }}>Sabethes</h4>
                                <label className="mt-2">Qtd. Larvas:</label>
                                <input type="number" min="0" className="br-input" value={laudo.sabethesLarvas} onChange={(e) => handleInputChange('sabethesLarvas', e.target.value)} />
                                <label className="mt-2">Qtd. Pupas:</label>
                                <input type="number" min="0" className="br-input" value={laudo.sabethesPupas} onChange={(e) => handleInputChange('sabethesPupas', e.target.value)} />
                            </div>

                            <div className="form-group p-3 card-especie-grupo">
                                <h4 className="titulo-especie-outros">Outras Ocorrências</h4>
                                <label className="mt-2">Especificar achados microscópicos:</label>
                                <input
                                    type="text"
                                    className="br-input"
                                    placeholder="Ex: Presença de larvas de Culex"
                                    value={laudo.outrosEspecificar}
                                    onChange={(e) => handleInputChange('outrosEspecificar', e.target.value, false)}
                                />
                            </div>
                        </div>

                        <div className="sessao-titulo mb-3">Encerramento do Laudo Técnico</div>
                        <div className="grid-form mb-4 generic-grid-2-cols">
                            <div className="form-group">
                                <label className="font-weight-bold">Laboratorista Responsável:</label>
                                <input
                                    type="text"
                                    className="br-input"
                                    placeholder="Digite seu nome completo para assinatura"
                                    value={laudo.laboratorista}
                                    onChange={(e) => handleInputChange('laboratorista', e.target.value, false)}
                                    required
                                />
                            </div>

                            <div className="form-group">
                                <label className="font-weight-bold">Conclusão Analítica do Laudo:</label>
                                <select
                                    className={`br-select select-laudo-conclusao ${laudo.resultadoFinal === 'POSITIVO' ? 'is-positivo' : 'is-negativo'}`}
                                    value={laudo.resultadoFinal}
                                    onChange={(e) => handleInputChange('resultadoFinal', e.target.value, false)}
                                >
                                    <option value="POSITIVO">LAUDO POSITIVO PARA VETORES</option>
                                    <option value="NEGATIVO">AMOSTRA NEGATIVA</option>
                                </select>
                            </div>
                        </div>

                        <div className="form-actions botoes-acoes-laudo">
                            <button type="submit" className="br-button primary block-mobile">
                                <i className="fas fa-check-circle mr-2" aria-hidden="true"></i> Finalizar e Emitir Laudo
                            </button>
                            <button type="button" className="br-button secondary block-mobile btn-cancelar-laudo" onClick={() => setAmostraSelecionada(null)}>
                                Cancelar
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}