import React, { useState, useEffect } from 'react';
import api from '../../core/api';
import { db } from '../../core/dbLocal';
import './ResumoSemanal.css';

export default function ResumoSemanal({ setTelaAtual }) {
    const [matriz, setMatriz] = useState({
        seg_mat: [], seg_vesp: [],
        ter_mat: [], ter_vesp: [],
        qua_mat: [], qua_vesp: [],
        qui_mat: [], qui_vesp: [],
        sex_mat: [], sex_vesp: [],
    });

    const [quadranteAtivo, setQuadranteAtivo] = useState(null);
    const [fichasPendentes, setFichasPendentes] = useState([]);
    const [sincronizando, setSincronizando] = useState(false);
    const matriculaLogada = localStorage.getItem('userMatricula') || '00000000';

    const periodosObrigatorios = [
        'seg_mat', 'seg_vesp', 'ter_mat', 'ter_vesp',
        'qua_mat', 'qua_vesp', 'qui_mat', 'qui_vesp',
        'sex_mat', 'sex_vesp'
    ];

    const calendarioPreenchido = periodosObrigatorios.every(periodo =>
        matriz[periodo] && matriz[periodo].length > 0
    );

    const carregarFichasDoCofre = async (matrizAtual) => {
        try {
            const todasAsFichas = await db.fichas_soltas.toArray();
            todasAsFichas.sort((a, b) => new Date(a.data_registro || 0) - new Date(b.data_registro || 0));

            const fichasAlocadas = Object.values(matrizAtual || matriz).flat();
            const idsAlocados = new Set(fichasAlocadas.map(f => f.id));
            const tokensAlocados = new Set(
                fichasAlocadas.map(f => f.loteToken).filter(Boolean)
            );

            const contadoresSemana = {};

            const fichasFinais = todasAsFichas
                .filter(ficha => {
                    if (idsAlocados.has(ficha.id)) return false;
                    if (ficha.loteToken && tokensAlocados.has(ficha.loteToken)) return false;
                    return true;
                })
                .map(ficha => {
                    const sem = ficha.semana || ficha.ciclo || '01';
                    contadoresSemana[sem] = (contadoresSemana[sem] || 0) + 1;

                    return {
                        ...ficha,
                        id: ficha.id,
                        semana: sem,
                        numeroSequencial: contadoresSemana[sem]
                    };
                });

            setFichasPendentes(fichasFinais);
        } catch (error) {
            console.error('Erro ao buscar as fichas do cofre offline:', error);
        }
    };

    useEffect(() => {
        carregarFichasDoCofre();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Agrupa visitas planas vindas do PostgreSQL de volta em folhas de boletim por loteToken
    const agruparVisitasEmBoletins = (visitasServidor) => {
        const grupos = new Map();

        visitasServidor.forEach(visita => {
            const chaveLote = visita.loteToken && visita.loteToken.trim() !== ''
                ? visita.loteToken
                : `LEGADO_${visita.codigo || '0'}_${visita.dataVisita || ''}_${visita.titularMatricula || ''}`;

            if (!grupos.has(chaveLote)) {
                const tipoBoletim = (visita.tipoBoletim || 'ROTINA').toUpperCase();
                grupos.set(chaveLote, {
                    loteToken: chaveLote,
                    codigo: visita.codigo || 'S/N',
                    desmembramento: visita.desmembramento || '',
                    bairro: visita.bairro || 'Não informado',
                    estrato: tipoBoletim === 'LIRA' ? (visita.estrato || null) : null,
                    regional: visita.regional || '',
                    zona: visita.zona || '',
                    ciclo: visita.ciclo || '1',
                    semana: visita.semana || '01',
                    tipo_boletim: tipoBoletim,
                    titular_matricula: visita.titularMatricula || '',
                    data_registro: visita.dataVisita ? `${visita.dataVisita}T08:00:00` : new Date().toISOString(),
                    sincronizado: true,
                    imoveis: []
                });
            }

            grupos.get(chaveLote).imoveis.push(visita);
        });

        return Array.from(grupos.values());
    };

    const parseNumeroOpcional = (valor) => {
        if (valor === null || valor === undefined || valor === '') return null;
        const num = Number(valor);
        return Number.isFinite(num) ? num : null;
    };

    const handleSalvarEAtualizarDiario = async () => {
        const matricula = localStorage.getItem('userMatricula');

        if (!matricula || matricula === 'DESCONHECIDO') {
            alert('Erro: Não foi possível identificar a matrícula do agente logado.');
            return;
        }

        setSincronizando(true);

        try {
            // =================================================================
            // FASE 1: PUSH (Enviar a produção offline do Tablet para o Servidor)
            // =================================================================
            const todasAsFichasLocais = await db.fichas_soltas.toArray();
            const fichasParaSubir = todasAsFichasLocais.filter(ficha => !ficha.sincronizado);

            if (fichasParaSubir.length > 0) {
                for (const ficha of fichasParaSubir) {
                    const tipoBoletimAtual = String(
                        ficha.tipo_boletim || ficha.tipoBoletim || 'ROTINA'
                    ).trim().toUpperCase();

                    const imoveisNormalizados = (ficha.imoveis || []).map(imv => ({
                        ...imv,
                        latitude: parseNumeroOpcional(imv.latitude),
                        longitude: parseNumeroOpcional(imv.longitude),
                        precisaoGps: parseNumeroOpcional(imv.precisaoGps),
                        dataHoraGps: imv.dataHoraGps || null,
                        depositosTratados: Number(imv.depositosTratados || 0),
                        observacoes: imv.observacoes || imv.observacao || '',
                        focoEncontrado: false
                    }));

                    const payloadValido = {
                        bairro: ficha.bairro || 'Não informado',
                        estrato: tipoBoletimAtual === 'LIRA' ? (ficha.estrato || null) : null,
                        codigo: ficha.codigo || '0',
                        desmembramento: ficha.desmembramento || '',
                        zona: ficha.zona ? String(ficha.zona).trim() : '',
                        regional: ficha.regional || ficha.distrito || 'Não informada',
                        ciclo: ficha.ciclo || '1',
                        semana: ficha.semana || '01',
                        data: ficha.data || new Date().toLocaleDateString('pt-BR'),
                        titular_matricula: matricula,
                        tipo_boletim: tipoBoletimAtual,
                        equipe_parceiros: ficha.equipe_parceiros || ficha.equipeParceiros || [],
                        imoveis: imoveisNormalizados
                    };

                    const responsePost = await api.post('/visitas/lote', payloadValido);

                    if (responsePost.status === 200 || responsePost.status === 201) {
                        await db.fichas_soltas.delete(ficha.id);
                    }
                }
            }

            // =================================================================
            // FASE 2: PULL (Baixar e agrupar produção da equipe vinculada)
            // =================================================================
            const responseGet = await api.get(`/visitas/agente/${matricula}`);
            const visitasServidor = Array.isArray(responseGet.data) ? responseGet.data : [];

            const boletinsAgrupados = agruparVisitasEmBoletins(visitasServidor);

            // Remove apenas fichas anteriormente sincronizadas, preservando eventuais rascunhos não enviados
            const fichasAntigasSincronizadas = (await db.fichas_soltas.toArray())
                .filter(f => f.sincronizado === true)
                .map(f => f.id);

            const anoCorrente = new Date().getFullYear();
            const chaveCache = `ultimoNumeroAmostra_${matricula}_${anoCorrente}`;
            try {
                const resNum = await api.get(`/amostras/ultimo-numero/${matricula}`, {
                    params: { ano: anoCorrente }
                });
                const ultimoSrv = Number(resNum.data?.ultimoNumero || 0);
                const atualCache = parseInt(localStorage.getItem(chaveCache) || '0', 10) || 0;
                if (ultimoSrv > atualCache) {
                    localStorage.setItem(chaveCache, String(ultimoSrv));
                }
            } catch {
                // Ignora falha pontual de rede
            }

            if (fichasAntigasSincronizadas.length > 0) {
                await db.fichas_soltas.bulkDelete(fichasAntigasSincronizadas);
            }

            if (boletinsAgrupados.length > 0) {
                await db.fichas_soltas.bulkAdd(boletinsAgrupados);
            }

            await carregarFichasDoCofre();

            alert(
                `Sincronização de Equipe concluída!\n\n` +
                `• ${fichasParaSubir.length} boletim(ns) local(is) enviado(s) para o banco central.\n` +
                `• ${boletinsAgrupados.length} folha(s) de campo (${visitasServidor.length} imóveis) atualizada(s) neste aparelho.`
            );
        } catch (error) {
            console.error('Erro no fluxo híbrido de sincronização de equipe:', error);
            alert('Falha ao conectar com o servidor. Suas fichas offline continuam seguras no tablet.');
        } finally {
            setSincronizando(false);
        }
    };

    const handleSelecionarFicha = (fichaEscolhida) => {
        const novaMatriz = {
            ...matriz,
            [quadranteAtivo]: [...(matriz[quadranteAtivo] || []), fichaEscolhida]
        };
        setMatriz(novaMatriz);
        setFichasPendentes(fichasPendentes.filter(f => f.id !== fichaEscolhida.id));
        setQuadranteAtivo(null);
    };

    const handleRemoverFicha = (idQuadrante, fichaParaRemover, e) => {
        e.stopPropagation();
        const novaMatriz = {
            ...matriz,
            [idQuadrante]: (matriz[idQuadrante] || []).filter(f => f.id !== fichaParaRemover.id)
        };
        setMatriz(novaMatriz);
        setFichasPendentes([...fichasPendentes, fichaParaRemover]);
    };

    const calcularTotalSemana = () => {
        let totalImoveis = 0;
        Object.values(matriz).forEach(gavetaDoTurno => {
            gavetaDoTurno.forEach(ficha => {
                if (ficha.imoveis && Array.isArray(ficha.imoveis)) {
                    totalImoveis += ficha.imoveis.length;
                } else if (typeof ficha.total_imoveis === 'number') {
                    totalImoveis += ficha.total_imoveis;
                }
            });
        });
        return totalImoveis;
    };

    const handleEnviarResumoSemanal = async () => {
        if (!calendarioPreenchido) {
            alert(
                'BLOQUEIO DE SEGURANÇA:\n\n' +
                'Não é possível enviar o Resumo Semanal ainda.\n' +
                'O calendário precisa ter pelo menos 1 ficha alocada em CADA período ' +
                '(Manhã e Tarde) de Segunda a Sexta-feira.'
            );
            return;
        }

        const totalImoveis = calcularTotalSemana();
        const dataHojeISO = new Date().toISOString().split('T')[0];

        const payload = {
            titularLogin: matriculaLogada,
            dataFechamento: dataHojeISO,
            totalImoveis: totalImoveis,
            distribuicao: matriz
        };

        try {
            const resposta = await api.post('/resumos-semanais', payload);

            if (resposta.status === 200 || resposta.status === 201) {
                alert('Resumo Semanal enviado com sucesso para a Gestão!');
                setTelaAtual('campo_menu');
            } else {
                alert('O servidor Java encontrou um erro ao processar o resumo.');
            }
        } catch (error) {
            console.error('Erro na requisição:', error);
            alert('Não foi possível conectar ao servidor. Verifique sua conexão.');
        }
    };

    const diasDaSemana = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex'];
    const turnosMatutino = ['seg_mat', 'ter_mat', 'qua_mat', 'qui_mat', 'sex_mat'];
    const turnosVespertino = ['seg_vesp', 'ter_vesp', 'qua_vesp', 'qui_vesp', 'sex_vesp'];

    return (
        <div className="br-container-lg p-3 fundo-claro-gov">
            {/* BOTÃO VOLTAR PADRÃO GOV.BR */}
            <button
                className="br-button secondary mb-3"
                type="button"
                onClick={() => setTelaAtual('campo_menu')}
            >
                <i className="fas fa-arrow-left mr-1" aria-hidden="true"></i> Voltar
            </button>

            {/* CABEÇALHO E PLACAR DA SEMANA */}
            <div className="br-card p-3 mb-4 d-flex justify-content-between align-items-center">
                <div>
                    <h2 className="text-up-02 text-weight-semi-bold text-primary-default mb-0">
                        <i className="fas fa-calendar-alt mr-1"></i> Resumo Semanal
                    </h2>
                    <span className="text-down-01 text-secondary-06">Alocação de Fichas • Matrícula {matriculaLogada}</span>
                </div>
                <div className="text-right">
                    <div className="text-down-02 text-weight-semi-bold text-success text-uppercase">Total Produzido</div>
                    <div className="text-up-05 text-weight-bold text-primary-default">
                        {calcularTotalSemana()} <span className="text-down-01 text-secondary-06 text-weight-regular">imóveis</span>
                    </div>
                </div>
            </div>

            {/* GRID DA MATRIZ */}
            <div className="grid-matriz-gov">
                <div className="grid-header-vazio"></div>
                {diasDaSemana.map(dia => (
                    <div key={dia} className="dia-header text-weight-semi-bold">{dia}</div>
                ))}

                {/* LINHA MATUTINO */}
                <div className="turno-header text-weight-semi-bold">
                    <i className="fas fa-sun text-warning mr-1"></i> Mat
                </div>
                {turnosMatutino.map(id => (
                    <div
                        key={id}
                        onClick={() => setQuadranteAtivo(id)}
                        className={`quadrante-gov ${matriz[id] && matriz[id].length > 0 ? 'preenchido' : 'vazio'}`}
                    >
                        {matriz[id] && matriz[id].length > 0 ? (
                            <div className="d-flex flex-column" style={{ gap: '4px', width: '100%' }}>
                                {matriz[id].map(ficha => (
                                    <div key={ficha.id} className="br-tag interactive bg-primary-light">
                                        <span className="text-weight-semi-bold">
                                            #{ficha.codigo || 'S/N'} ({ficha.imoveis ? ficha.imoveis.length : 0})
                                        </span>
                                        <button
                                            className="br-button circle small"
                                            type="button"
                                            aria-label="Remover ficha"
                                            onClick={(e) => handleRemoverFicha(id, ficha, e)}
                                        >
                                            <i className="fas fa-times"></i>
                                        </button>
                                    </div>
                                ))}
                                <div className="text-center text-primary-default mt-1"><i className="fas fa-plus"></i></div>
                            </div>
                        ) : (
                            <i className="fas fa-plus text-secondary-06"></i>
                        )}
                    </div>
                ))}

                {/* LINHA VESPERTINO */}
                <div className="turno-header text-weight-semi-bold">
                    <i className="fas fa-moon text-primary-default mr-1"></i> Vesp
                </div>
                {turnosVespertino.map(id => (
                    <div
                        key={id}
                        onClick={() => setQuadranteAtivo(id)}
                        className={`quadrante-gov ${matriz[id] && matriz[id].length > 0 ? 'preenchido' : 'vazio'}`}
                    >
                        {matriz[id] && matriz[id].length > 0 ? (
                            <div className="d-flex flex-column" style={{ gap: '4px', width: '100%' }}>
                                {matriz[id].map(ficha => (
                                    <div key={ficha.id} className="br-tag interactive bg-primary-light">
                                        <span className="text-weight-semi-bold">
                                            #{ficha.codigo || 'S/N'} ({ficha.imoveis ? ficha.imoveis.length : 0})
                                        </span>
                                        <button
                                            className="br-button circle small"
                                            type="button"
                                            aria-label="Remover ficha"
                                            onClick={(e) => handleRemoverFicha(id, ficha, e)}
                                        >
                                            <i className="fas fa-times"></i>
                                        </button>
                                    </div>
                                ))}
                                <div className="text-center text-primary-default mt-1"><i className="fas fa-plus"></i></div>
                            </div>
                        ) : (
                            <i className="fas fa-plus text-secondary-06"></i>
                        )}
                    </div>
                ))}
            </div>

            {/* BOTÕES DE AÇÃO */}
            <div className="mt-4">
                <button
                    type="button"
                    className="br-button block secondary mb-3"
                    disabled={sincronizando}
                    onClick={handleSalvarEAtualizarDiario}
                >
                    <i className={`fas ${sincronizando ? 'fa-spinner fa-spin' : 'fa-sync-alt'} mr-2`}></i>
                    {sincronizando ? 'Sincronizando com o Servidor...' : 'Salvar e Atualizar'}
                </button>

                <button
                    type="button"
                    onClick={handleEnviarResumoSemanal}
                    className="br-button block primary"
                    disabled={!calendarioPreenchido}
                >
                    <i className="fas fa-paper-plane mr-2"></i> Finalizar Resumo Semanal
                </button>
            </div>

            {/* MODAL GOV.BR (SELEÇÃO DE FICHA) */}
            {quadranteAtivo && (
                <div className="br-scrim is-active" onClick={() => setQuadranteAtivo(null)}>
                    <div className="br-modal" onClick={e => e.stopPropagation()}>
                        <div className="br-modal-header">
                            <div className="br-modal-title text-up-01 text-weight-semi-bold">
                                Selecionar Ficha - {quadranteAtivo.replace('_', ' ').toUpperCase()}
                            </div>
                        </div>

                        <div className="br-modal-body">
                            {fichasPendentes.length === 0 ? (
                                <p className="text-center text-secondary-06">Nenhuma ficha pendente encontrada. Clique em "Salvar e Atualizar" para sincronizar folhas da equipe.</p>
                            ) : (
                                <div className="br-list" style={{ maxHeight: '250px', overflowY: 'auto' }}>
                                    {fichasPendentes.map(ficha => (
                                        <div
                                            key={ficha.id}
                                            className="br-item"
                                            role="listitem"
                                            onClick={() => handleSelecionarFicha(ficha)}
                                            style={{ cursor: 'pointer', borderBottom: '1px solid #ededed' }}
                                        >
                                            <div className="row align-items-center">
                                                <div className="col">
                                                    <div className="text-weight-semi-bold text-primary-default">
                                                        {ficha.numeroSequencial}ª Ficha - SE {ficha.semana} ({ficha.bairro || 'Sem bairro'})
                                                    </div>
                                                    <span className="text-down-01 text-secondary-06">
                                                        {ficha.tipo_boletim || 'ROTINA'} • Área: #{ficha.codigo || 'S/N'} • {ficha.sincronizado ? 'Nuvem' : 'Offline'}
                                                    </span>
                                                </div>
                                                <div className="col-auto text-down-01 text-weight-bold text-primary-default">
                                                    {ficha.imoveis ? ficha.imoveis.length : 0} imóveis
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>

                        <div className="br-modal-footer justify-content-end">
                            <button
                                className="br-button secondary"
                                type="button"
                                onClick={() => setQuadranteAtivo(null)}
                            >
                                Cancelar
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}