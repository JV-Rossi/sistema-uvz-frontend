import React, { useState, useEffect, useMemo } from 'react';
import { tabelaBairros } from '../../shared/utils/dadosBairros';
import { listaAgentes as listaAgentesOficiais } from '../../shared/utils/dadosAgentes';
import { db } from '../../core/dbLocal';
import api from '../../core/api';
import './FormularioBoletimBase.css';
import Select from 'react-select';

// Altere para true se desejar bloquear totalmente o salvamento de imóveis sem GPS
const EXIGIR_GPS_OBRIGATORIO = false;

// Calcula a Semana Epidemiológica atual (formato "01" a "53")
function obterSemanaEpidemiologicaAtual() {
    const hoje = new Date();
    const inicioAno = new Date(hoje.getFullYear(), 0, 1);
    const diaSemanaInicio = inicioAno.getDay();
    const offsetPrimeiroDomingo = diaSemanaInicio <= 3 ? -diaSemanaInicio : 7 - diaSemanaInicio;
    const inicioSemana1 = new Date(hoje.getFullYear(), 0, 1 + offsetPrimeiroDomingo);
    const diffDias = Math.floor((hoje - inicioSemana1) / (1000 * 60 * 60 * 24));
    const semana = diffDias < 0 ? 1 : Math.floor(diffDias / 7) + 1;
    return String(Math.min(Math.max(semana, 1), 53)).padStart(2, '0');
}

function extrairNumeroInteiro(valor) {
    if (valor === null || valor === undefined) return 0;
    const digitos = String(valor).replace(/\D/g, '');
    return digitos ? parseInt(digitos, 10) : 0;
}

function obterAnoDataBr(dataBr) {
    if (!dataBr || typeof dataBr !== 'string') return new Date().getFullYear();
    const partes = dataBr.split('/');
    if (partes.length === 3 && partes[2].length === 4) {
        const ano = parseInt(partes[2], 10);
        if (!Number.isNaN(ano)) return ano;
    }
    return new Date().getFullYear();
}

function formatarTimestampLocal(data = new Date()) {
    const pad = (n) => String(n).padStart(2, '0');
    return `${data.getFullYear()}-${pad(data.getMonth() + 1)}-${pad(data.getDate())} ` +
        `${pad(data.getHours())}:${pad(data.getMinutes())}:${pad(data.getSeconds())}`;
}

export default function FormularioBoletimBase({
    titulo,
    subtitulo,
    tipoBoletim, // 'ROTINA', 'PE', 'BLOQUEIO' ou 'LIRA'
    solicitacaoId,
    setTelaAtual,
    opcoesCategoriasCustomizadas
}) {
    const isLira = tipoBoletim === 'LIRA';
    const nomeLogado = localStorage.getItem('userName') || '';
    const matriculaLogada = (localStorage.getItem('userMatricula') || 'DESCONHECIDO').trim();
    const titularPadronizado = nomeLogado.toUpperCase();
    const anoAtual = new Date().getFullYear();
    const chaveCacheAmostra = `ultimoNumeroAmostra_${matriculaLogada}_${anoAtual}`;

    const [listaImoveis, setListaImoveis] = useState([]);
    const [modalRevisaoAberto, setModalRevisaoAberto] = useState(false);
    const [headerMinimizado, setHeaderMinimizado] = useState(false);
    const [capturandoGps, setCapturandoGps] = useState(false);
    const [erroGps, setErroGps] = useState('');
    const [maiorNumeroHistorico, setMaiorNumeroHistorico] = useState(() => {
        return parseInt(localStorage.getItem(chaveCacheAmostra) || '0', 10) || 0;
    });

    const [cabecalho, setCabecalho] = useState({
        regional: '',
        bairro: '',
        estrato: '',
        zona: '',
        codigo: '',
        desmembramento: '',
        ciclo: '1',
        semana: obterSemanaEpidemiologicaAtual(),
        data: new Date().toLocaleDateString('pt-BR'),
        agentes: [titularPadronizado]
    });

    const [imovelAtual, setImovelAtual] = useState({
        quarteirao: '',
        endereco: '',
        numero: '',
        complemento: '',
        latitude: null,
        longitude: null,
        precisaoGps: null,
        dataHoraGps: null,
        tipo: tipoBoletim === 'PE' ? 'PE' : 'CASA',
        pendencia: 'NAO',
        a2: 0, b: 0, c: 0, d1: 0, d2: 0, e: 0,
        teveDepositoEliminado: false,
        a2_elim: 0, b_elim: 0, c_elim: 0, d1_elim: 0, d2_elim: 0, e_elim: 0,
        observacao: '',
        depositosTratados: 0,
        larvicidaGrama: 0,
        coletas: [],
        teveColeta: false
    });

    // Estados temporários para adição de tubo de coleta
    const [tipoDepositoTubo, setTipoDepositoTubo] = useState('A2');
    const [larvasInput, setLarvasInput] = useState('');
    const [pupasInput, setPupasInput] = useState('');

    // Sincroniza o maior número de amostra do agente no ano (Dexie local + Servidor se online)
    useEffect(() => {
        let ativo = true;

        const carregarSequenciaAmostras = async () => {
            let maxEncontrado = parseInt(localStorage.getItem(chaveCacheAmostra) || '0', 10) || 0;

            try {
                const fichasLocais = await db.fichas_soltas.toArray();
                fichasLocais.forEach((ficha) => {
                    if (String(ficha.titular_matricula || '').trim() !== matriculaLogada) return;
                    if (obterAnoDataBr(ficha.data) !== anoAtual) return;
                    (ficha.imoveis || []).forEach((imv) => {
                        (imv.coletas || []).forEach((col) => {
                            const num = extrairNumeroInteiro(col.numeroTubo || col.numero_amostra);
                            if (num > maxEncontrado) maxEncontrado = num;
                        });
                    });
                });
            } catch (err) {
                console.error('Erro ao ler sequência local de amostras:', err);
            }

            if (navigator.onLine && matriculaLogada !== 'DESCONHECIDO') {
                try {
                    const res = await api.get(`/amostras/ultimo-numero/${matriculaLogada}`, {
                        params: { ano: anoAtual }
                    });
                    const ultimoServidor = Number(res.data?.ultimoNumero || 0);
                    if (ultimoServidor > maxEncontrado) {
                        maxEncontrado = ultimoServidor;
                    }
                } catch {
                    // Mantém o contador offline sem bloquear o agente
                }
            }

            if (ativo) {
                localStorage.setItem(chaveCacheAmostra, String(maxEncontrado));
                setMaiorNumeroHistorico(maxEncontrado);
            }
        };

        carregarSequenciaAmostras();
        return () => { ativo = false; };
    }, [matriculaLogada, anoAtual, chaveCacheAmostra]);

    // Próximo número automático da amostra (reinicia em 01 a cada ano civil)
    const proximoNumeroAmostra = useMemo(() => {
        let maior = maiorNumeroHistorico;

        listaImoveis.forEach((imv) => {
            (imv.coletas || []).forEach((col) => {
                const num = extrairNumeroInteiro(col.numeroTubo);
                if (num > maior) maior = num;
            });
        });

        (imovelAtual.coletas || []).forEach((col) => {
            const num = extrairNumeroInteiro(col.numeroTubo);
            if (num > maior) maior = num;
        });

        return String(maior + 1).padStart(2, '0');
    }, [maiorNumeroHistorico, listaImoveis, imovelAtual.coletas]);

    // ==========================================
    // CAPTURA DE GPS (OFFLINE POR SATÉLITE)
    // ==========================================
    const handleCapturarGps = () => {
        if (!navigator.geolocation) {
            setErroGps('Este dispositivo ou navegador não suporta captura de GPS.');
            return;
        }

        setCapturandoGps(true);
        setErroGps('');

        navigator.geolocation.getCurrentPosition(
            (posicao) => {
                const lat = Number(posicao.coords.latitude.toFixed(6));
                const lng = Number(posicao.coords.longitude.toFixed(6));
                const precisao = posicao.coords.accuracy
                    ? Math.round(posicao.coords.accuracy * 10) / 10
                    : null;

                setImovelAtual(prev => ({
                    ...prev,
                    latitude: lat,
                    longitude: lng,
                    precisaoGps: precisao,
                    dataHoraGps: formatarTimestampLocal(new Date())
                }));
                setCapturandoGps(false);
            },
            (erro) => {
                let msg = 'Não foi possível obter a localização.';
                if (erro.code === 1) {
                    msg = 'Permissão de localização negada. Ative o GPS e permita o acesso no navegador/app.';
                } else if (erro.code === 2) {
                    msg = 'Sinal de GPS indisponível. Tente em área aberta próximo à calçada do imóvel.';
                } else if (erro.code === 3) {
                    msg = 'Tempo esgotado buscando satélites. Verifique se o GPS está ligado e tente novamente.';
                }
                setErroGps(msg);
                setCapturandoGps(false);
            },
            {
                enableHighAccuracy: true,
                timeout: 15000,
                maximumAge: 0
            }
        );
    };

    // ==========================================
    // INTERAÇÕES E MANIPULAÇÕES DE FLUXO
    // ==========================================
    const alterarContador = (campo, operacao) => {
        setImovelAtual(prev => {
            const valorAtual = prev[campo] || 0;
            const novoValor = operacao === '+' ? valorAtual + 1 : Math.max(0, valorAtual - 1);
            return { ...prev, [campo]: novoValor };
        });
    };

    const adicionarAgente = (e) => {
        if (e) e.preventDefault();
        setCabecalho(prev => ({
            ...prev,
            agentes: [...prev.agentes, '']
        }));
    };

    const removerAgente = (indexParaRemover, e) => {
        if (e) e.preventDefault();
        setCabecalho(prev => ({
            ...prev,
            agentes: prev.agentes.filter((_, index) => index !== indexParaRemover)
        }));
    };

    const handleNomeAgente = (index, novoNome) => {
        setCabecalho(prev => {
            const novaLista = [...prev.agentes];
            novaLista[index] = novoNome;
            return { ...prev, agentes: novaLista };
        });
    };

    const handleFixarCabecalho = () => {
        if (!cabecalho.regional || !cabecalho.bairro || !cabecalho.ciclo || !cabecalho.semana) {
            alert('Preencha Regional, Bairro, Ciclo e Semana Epidemiológica antes de continuar.');
            return;
        }
        setHeaderMinimizado(true);
    };

    const handleLarvicidaChange = (valorTexto) => {
        const gramas = parseFloat(valorTexto) || 0;
        setImovelAtual(prev => ({
            ...prev,
            larvicidaGrama: gramas,
            depositosTratados: gramas > 0
                ? (prev.depositosTratados > 0 ? prev.depositosTratados : (prev.a2 > 0 ? prev.a2 : 1))
                : 0
        }));
    };

    const handleAdicionarImovel = (e) => {
        e.preventDefault();
        if (!cabecalho.regional || !cabecalho.bairro) {
            alert('Selecione a Regional e o Bairro no cabeçalho antes de registrar imóveis.');
            setHeaderMinimizado(false);
            return;
        }
        if (!imovelAtual.endereco || !imovelAtual.numero || !imovelAtual.quarteirao) {
            alert('Preencha Quarteirão, Endereço e Número do imóvel!');
            return;
        }
        if (imovelAtual.teveColeta && imovelAtual.coletas.length === 0) {
            alert('Você marcou que houve coleta de larvas, mas não adicionou nenhum tubo na lista.');
            return;
        }

        const semGps = imovelAtual.latitude === null || imovelAtual.longitude === null;
        if (semGps) {
            if (EXIGIR_GPS_OBRIGATORIO) {
                alert('Capture a localização GPS do imóvel antes de salvá-lo na ficha.');
                return;
            }
            const prosseguirSemGps = window.confirm(
                'A localização GPS ainda não foi capturada para este imóvel.\nDeseja salvar mesmo sem as coordenadas?'
            );
            if (!prosseguirSemGps) return;
        }

        if (listaImoveis.length === 0) {
            setHeaderMinimizado(true);
        }

        const depTratadosFinal = imovelAtual.larvicidaGrama > 0
            ? Math.max(1, parseInt(imovelAtual.depositosTratados, 10) || 1)
            : 0;

        // Foco positivo só pode ser confirmado pelo laboratório após análise do tubo
        const imovelParaSalvar = {
            ...imovelAtual,
            depositosTratados: depTratadosFinal,
            focoEncontrado: false,
            a2_elim: imovelAtual.teveDepositoEliminado ? imovelAtual.a2_elim : 0,
            b_elim: imovelAtual.teveDepositoEliminado ? imovelAtual.b_elim : 0,
            c_elim: imovelAtual.teveDepositoEliminado ? imovelAtual.c_elim : 0,
            d1_elim: imovelAtual.teveDepositoEliminado ? imovelAtual.d1_elim : 0,
            d2_elim: imovelAtual.teveDepositoEliminado ? imovelAtual.d2_elim : 0,
            e_elim: imovelAtual.teveDepositoEliminado ? imovelAtual.e_elim : 0
        };

        setListaImoveis([...listaImoveis, imovelParaSalvar]);
        setErroGps('');

        // Reset mantendo dados repetitivos da rua (quarteirão, endereço, tipo) e ZERANDO o GPS para o próximo imóvel
        setImovelAtual(prev => ({
            ...prev,
            numero: '',
            complemento: '',
            latitude: null,
            longitude: null,
            precisaoGps: null,
            dataHoraGps: null,
            pendencia: 'NAO',
            a2: 0, b: 0, c: 0, d1: 0, d2: 0, e: 0,
            teveDepositoEliminado: false,
            a2_elim: 0, b_elim: 0, c_elim: 0, d1_elim: 0, d2_elim: 0, e_elim: 0,
            observacao: '',
            depositosTratados: 0,
            larvicidaGrama: 0,
            coletas: [],
            teveColeta: false
        }));
    };

    const handleRemoverImovel = (indexParaRemover) => {
        const confirmacao = window.confirm('Tem certeza que deseja apagar este imóvel da ficha?');
        if (!confirmacao) return;

        const novaLista = listaImoveis.filter((_, index) => index !== indexParaRemover);
        setListaImoveis(novaLista);

        if (novaLista.length === 0) {
            setModalRevisaoAberto(false);
        }
    };

    const handleFinalizarEEnviar = async () => {
        if (listaImoveis.length === 0) {
            alert('Adicione pelo menos um imóvel antes de finalizar o boletim!');
            return;
        }
        if (!cabecalho.regional || !cabecalho.bairro || !cabecalho.ciclo || !cabecalho.semana) {
            alert('Confira Regional, Bairro, Ciclo e Semana Epidemiológica no cabeçalho antes de finalizar.');
            setModalRevisaoAberto(false);
            setHeaderMinimizado(false);
            return;
        }

        const equipeComMatriculas = cabecalho.agentes.map(nomeDigitado => {
            if (!nomeDigitado || nomeDigitado.trim() === '') return null;
            const correspondente = listaAgentesOficiais.find(a =>
                a.nome.toLowerCase() === nomeDigitado.trim().toLowerCase() &&
                a.regional.toLowerCase() === cabecalho.regional?.toLowerCase()
            );
            return {
                nome: nomeDigitado.trim(),
                matricula: correspondente ? correspondente.matricula : 'MATRICULA_NAO_ENCONTRADA'
            };
        }).filter(Boolean);

        const semanaFormatada = String(cabecalho.semana).replace(/\D/g, '').padStart(2, '0');
        const estratoFormatado = (isLira && cabecalho.estrato)
            ? String(cabecalho.estrato).replace(/\D/g, '').padStart(2, '0')
            : null;

        let maiorNestaFicha = maiorNumeroHistorico;
        listaImoveis.forEach((imv) => {
            (imv.coletas || []).forEach((col) => {
                const num = extrairNumeroInteiro(col.numeroTubo);
                if (num > maiorNestaFicha) maiorNestaFicha = num;
            });
        });
        localStorage.setItem(chaveCacheAmostra, String(maiorNestaFicha));

        const payloadOffline = {
            ...cabecalho,
            zona: String(cabecalho.zona || '').trim(),
            estrato: estratoFormatado,
            semana: semanaFormatada,
            ciclo: String(cabecalho.ciclo).trim(),
            solicitacao_id: tipoBoletim === 'BLOQUEIO' ? solicitacaoId : null,
            tipo_boletim: tipoBoletim,
            imoveis: listaImoveis,
            total_imoveis: listaImoveis.length,
            titular_matricula: matriculaLogada,
            equipe_parceiros: equipeComMatriculas,
            sincronizado: false,
            data_registro: new Date().toISOString()
        };

        try {
            await db.fichas_soltas.add(payloadOffline);
            alert('Ficha guardada na gaveta local do tablet com sucesso! Vá em "Resumo Semanal" para alocar e sincronizar.');
            setListaImoveis([]);
            if (typeof setTelaAtual === 'function') {
                setTelaAtual('campo_menu');
            }
        } catch (error) {
            console.error('Erro ao salvar no Dexie:', error);
            alert('Erro crítico ao armazenar os dados locais no tablet.');
        }
    };

    const traduzirVisita = (status) => {
        if (!status) return 'Desconhecido';
        const s = status.trim().toUpperCase();
        if (s === 'NAO' || s === 'NÃO') return 'Normal';
        if (s === 'RECUSADO') return 'Recusada';
        if (s === 'FECHADO') return 'Fechada';
        return status;
    };

    // ==========================================
    // FILTROS E PREPARAÇÃO PARA O REACT-SELECT
    // ==========================================
    const bairrosFiltrados = tabelaBairros.filter(b => b.regional === cabecalho.regional);
    const agentesFiltrados = listaAgentesOficiais.filter(a => a.regional === cabecalho.regional);
    const qtdAgentesValidos = cabecalho.agentes.filter(a => a && a.trim() !== '').length;

    const opcoesBairros = bairrosFiltrados.map(b => ({
        value: b.nome,
        label: (isLira && b.estrato) ? `${b.nome} (Est. ${b.estrato})` : b.nome,
        estrato: b.estrato || ''
    }));

    const opcoesAgentes = agentesFiltrados.map(a => ({
        value: a.nome,
        label: `${a.nome} - ${a.matricula}`
    }));

    const mobileSelectStyles = {
        control: (base) => ({
            ...base,
            minHeight: '40px',
            fontSize: '16px'
        }),
        menu: (base) => ({
            ...base,
            zIndex: 9999
        })
    };

    // ==========================================
    // MANIPULAÇÃO DE TUBOS E COLETAS
    // ==========================================
    const handleAdicionarTubo = (e) => {
        e.preventDefault();
        const numeroGerado = proximoNumeroAmostra;

        setImovelAtual(prev => ({
            ...prev,
            coletas: [...prev.coletas, {
                numeroTubo: numeroGerado,
                deposito: tipoDepositoTubo,
                larvas: larvasInput === '' ? 0 : parseInt(larvasInput, 10),
                pupas: pupasInput === '' ? 0 : parseInt(pupasInput, 10)
            }]
        }));

        setLarvasInput('');
        setPupasInput('');
    };

    const handleRemoverTubo = (indexParaRemover) => {
        setImovelAtual(prev => ({
            ...prev,
            coletas: prev.coletas.filter((_, idx) => idx !== indexParaRemover)
        }));
    };

    const gpsCapturado = imovelAtual.latitude !== null && imovelAtual.longitude !== null;

    return (
        <div className="br-container-lg p-3 fundo-claro-gov">

            {/* BOTÃO VOLTAR */}
            <button className="br-button secondary mb-3" type="button" onClick={() => setTelaAtual('campo_menu')}>
                <i className="fas fa-arrow-left mr-1"></i> Voltar
            </button>

            {/* TÍTULO CORPORATIVO */}
            <div className="mb-4 p-3 bg-white shadow-sm rounded titulo-boletim-base">
                <h1 className="text-up-03 text-weight-bold text-primary-default mb-2">{titulo}</h1>
                <p className="text-base text-secondary-08 text-weight-medium mb-0">{subtitulo}</p>
            </div>

            {/* ================= BLOCÃO 1: CABEÇALHO LOGÍSTICO ================= */}
            {!headerMinimizado ? (
                <div className="br-card p-3 mb-4">
                    <div className="text-weight-semi-bold text-up-01 text-primary-default mb-3">
                        <i className="fas fa-map-marked-alt mr-2"></i> 1. Localidade, Ciclo e Parcerias
                    </div>

                    <div className="row">
                        <div className="col-12 col-sm-3 mb-3">
                            <div className="br-select w-100">
                                <label>Regional *</label>
                                <select
                                    value={cabecalho.regional}
                                    onChange={(e) => setCabecalho({ ...cabecalho, regional: e.target.value, bairro: '', estrato: '' })}
                                >
                                    <option value="">Selecione...</option>
                                    <option value="Norte">Norte</option>
                                    <option value="Sul">Sul</option>
                                    <option value="Leste">Leste</option>
                                    <option value="Oeste">Oeste</option>
                                </select>
                            </div>
                        </div>

                        <div className={isLira ? 'col-12 col-sm-5 mb-3' : 'col-12 col-sm-6 mb-3'}>
                            <div className="br-input w-100">
                                <label style={{ display: 'block', marginBottom: '4px' }}>Bairro *</label>
                                <Select
                                    options={opcoesBairros}
                                    value={opcoesBairros.find(opt => opt.value === cabecalho.bairro) || null}
                                    onChange={(selectedOption) => {
                                        setCabecalho({
                                            ...cabecalho,
                                            bairro: selectedOption ? selectedOption.value : '',
                                            estrato: (isLira && selectedOption) ? selectedOption.estrato : ''
                                        });
                                    }}
                                    isDisabled={!cabecalho.regional}
                                    placeholder={cabecalho.regional ? 'Buscar bairro...' : 'Escolha a Regional'}
                                    isClearable={true}
                                    isSearchable={true}
                                    styles={mobileSelectStyles}
                                    noOptionsMessage={() => 'Nenhum bairro encontrado'}
                                />
                            </div>
                        </div>

                        {/* ESTRATO: EXCLUSIVO DO LIRAa */}
                        {isLira && (
                            <div className="col-6 col-sm-2 mb-3">
                                <div className="br-input">
                                    <label>Estrato</label>
                                    <input
                                        type="number"
                                        min="1"
                                        max="27"
                                        placeholder="Ex: 21"
                                        value={cabecalho.estrato}
                                        onChange={e => setCabecalho({ ...cabecalho, estrato: e.target.value })}
                                    />
                                </div>
                            </div>
                        )}

                        <div className={isLira ? 'col-6 col-sm-2 mb-3' : 'col-12 col-sm-3 mb-3'}>
                            <div className="br-input">
                                <label>Zona (Nº)</label>
                                <input
                                    type="number"
                                    min="0"
                                    placeholder="Ex: 200"
                                    value={cabecalho.zona}
                                    onChange={e => setCabecalho({ ...cabecalho, zona: e.target.value })}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="row mb-3">
                        <div className="col-6 col-sm-3 mb-2">
                            <div className="br-input">
                                <label>Ciclo *</label>
                                <input
                                    type="number"
                                    min="1"
                                    max="12"
                                    placeholder="Ex: 1"
                                    value={cabecalho.ciclo}
                                    onChange={e => setCabecalho({ ...cabecalho, ciclo: e.target.value })}
                                />
                            </div>
                        </div>
                        <div className="col-6 col-sm-3 mb-2">
                            <div className="br-input">
                                <label>Sem. Epidem. *</label>
                                <input
                                    type="number"
                                    min="1"
                                    max="53"
                                    placeholder="Ex: 48"
                                    value={cabecalho.semana}
                                    onChange={e => setCabecalho({ ...cabecalho, semana: e.target.value })}
                                />
                            </div>
                        </div>
                        <div className="col-6 col-sm-3 mb-2">
                            <div className="br-input">
                                <label>Código</label>
                                <input
                                    type="text"
                                    placeholder="Ex: 282"
                                    value={cabecalho.codigo}
                                    onChange={e => setCabecalho({ ...cabecalho, codigo: e.target.value })}
                                />
                            </div>
                        </div>
                        <div className="col-6 col-sm-3 mb-2">
                            <div className="br-input">
                                <label>Desmembramento</label>
                                <input
                                    type="text"
                                    placeholder="Ex: *"
                                    value={cabecalho.desmembramento}
                                    onChange={e => setCabecalho({ ...cabecalho, desmembramento: e.target.value })}
                                />
                            </div>
                        </div>
                    </div>

                    {/* SEÇÃO DINÂMICA DE PARCEIROS */}
                    <div className="p-3 bg-secondary-02 border rounded mb-3">
                        <div className="text-weight-medium text-down-01 text-secondary-08 mb-3">
                            Agentes em Campo (Titular: <strong>{titularPadronizado || 'Logado'}</strong>)
                        </div>

                        {cabecalho.agentes.map((agente, index) => {
                            if (index === 0) return null;
                            return (
                                <div key={index} className="d-flex align-items-center mb-2" style={{ gap: '8px' }}>
                                    <div className="flex-grow-1">
                                        <Select
                                            options={opcoesAgentes}
                                            value={opcoesAgentes.find(opt => opt.value === agente) || null}
                                            onChange={(selectedOption) => {
                                                handleNomeAgente(index, selectedOption ? selectedOption.value : '');
                                            }}
                                            placeholder="Nome do ACE Parceiro"
                                            isClearable={true}
                                            isSearchable={true}
                                            styles={mobileSelectStyles}
                                            noOptionsMessage={() => 'Agente não encontrado'}
                                        />
                                    </div>
                                    <button className="br-button circle small" type="button" onClick={(e) => removerAgente(index, e)}>
                                        <i className="fas fa-times text-danger"></i>
                                    </button>
                                </div>
                            );
                        })}

                        <button className="br-button secondary small block mt-2" type="button" onClick={adicionarAgente}>
                            <i className="fas fa-user-plus mr-1"></i> Vincular Colega à Equipe
                        </button>

                        {qtdAgentesValidos > 1 && listaImoveis.length > 0 && (
                            <div className="mt-3 p-2 bg-success-pastel text-center rounded border border-success">
                                <span className="text-down-01 text-secondary-09">
                                    Produção compartilhada ({qtdAgentesValidos} agentes): <strong>{listaImoveis.length}</strong> imóveis &divide; <strong>{qtdAgentesValidos}</strong> = <strong>{(listaImoveis.length / qtdAgentesValidos).toFixed(1)}</strong> imóveis/cada.
                                </span>
                            </div>
                        )}
                    </div>

                    <button className="br-button primary block" type="button" onClick={handleFixarCabecalho}>
                        Fixar Localização e Mapear Visitas <i className="fas fa-chevron-up ml-1"></i>
                    </button>
                </div>
            ) : (
                <div
                    className="br-card p-3 mb-4 d-flex justify-content-between align-items-center shadow-sm cabecalho-minimizado"
                    onClick={() => setHeaderMinimizado(false)}
                >
                    <span className="text-weight-semi-bold cabecalho-minimizado-texto">
                        <i className="fas fa-map-pin mr-2 cabecalho-minimizado-destaque"></i>
                        {cabecalho.bairro || 'Sem Bairro'}
                        {cabecalho.zona ? ` • Zona ${cabecalho.zona}` : ''}
                        {isLira && cabecalho.estrato ? ` (Est. ${cabecalho.estrato})` : ''}
                        {' '}| Ciclo {cabecalho.ciclo} &bull; SE {cabecalho.semana} | ACEs: {qtdAgentesValidos}
                    </span>
                    <span className="text-weight-bold cabecalho-minimizado-acao">
                        Alterar <i className="fas fa-edit ml-1"></i>
                    </span>
                </div>
            )}

            {/* ================= BLOCÃO 2: ENTRADA DE IMÓVEIS ================= */}
            <div className="br-card p-3 mb-4">
                <div className="text-weight-semi-bold text-up-01 text-warning mb-3">
                    <i className="fas fa-home mr-2"></i> 2. Registro do Imóvel
                </div>

                <div className="row">
                    <div className="col-4 mb-3">
                        <div className="br-input">
                            <label>Quarteirão *</label>
                            <input type="text" placeholder="Ex: 12A" value={imovelAtual.quarteirao} onChange={e => setImovelAtual({ ...imovelAtual, quarteirao: e.target.value })} />
                        </div>
                    </div>
                    <div className="col-8 mb-3">
                        <div className="br-input">
                            <label>Endereço *</label>
                            <input type="text" placeholder="Ex: Rua Cuiabá" value={imovelAtual.endereco} onChange={e => setImovelAtual({ ...imovelAtual, endereco: e.target.value })} />
                        </div>
                    </div>
                </div>

                <div className="row mb-3">
                    <div className="col-6">
                        <div className="br-input">
                            <label>Número *</label>
                            <input type="text" placeholder="Ex: 450" value={imovelAtual.numero} onChange={e => setImovelAtual({ ...imovelAtual, numero: e.target.value })} />
                        </div>
                    </div>
                    <div className="col-6">
                        <div className="br-input">
                            <label>Complemento</label>
                            <input type="text" placeholder="Ex: Fundos" value={imovelAtual.complemento} onChange={e => setImovelAtual({ ...imovelAtual, complemento: e.target.value })} />
                        </div>
                    </div>
                </div>

                {/* ================= CONFIRMAÇÃO DE PRESENÇA VIA GPS ================= */}
                <div
                    className="p-3 border rounded mb-4"
                    style={{
                        borderLeft: `4px solid ${gpsCapturado ? '#168821' : '#1351b4'}`,
                        backgroundColor: gpsCapturado ? '#f0fdf4' : '#f8fafc'
                    }}
                >
                    <div className="d-flex justify-content-between align-items-center flex-wrap" style={{ gap: '10px' }}>
                        <div>
                            <div
                                className="text-weight-bold text-down-01"
                                style={{ color: gpsCapturado ? '#166534' : '#1351b4' }}
                            >
                                <i className="fas fa-satellite-dish mr-1"></i>
                                Confirmação de Localização (GPS)
                            </div>
                            {gpsCapturado ? (
                                <div className="text-down-02 text-secondary-08 mt-1">
                                    <strong>Lat:</strong> {imovelAtual.latitude.toFixed(6)} &bull;{' '}
                                    <strong>Lng:</strong> {imovelAtual.longitude.toFixed(6)}
                                    {imovelAtual.precisaoGps !== null && (
                                        <> &bull; <strong>Precisão:</strong> &plusmn;{imovelAtual.precisaoGps}m</>
                                    )}
                                </div>
                            ) : (
                                <div className="text-down-02 text-secondary-07 mt-1">
                                    Toque no botão ao lado em frente ao imóvel para registrar as coordenadas.
                                </div>
                            )}
                        </div>

                        <button
                            type="button"
                            className={`br-button small ${gpsCapturado ? 'secondary' : 'primary'}`}
                            onClick={handleCapturarGps}
                            disabled={capturandoGps}
                        >
                            <i className={`fas ${capturandoGps ? 'fa-spinner fa-spin' : 'fa-map-marker-alt'} mr-1`}></i>
                            {capturandoGps
                                ? 'Obtendo GPS...'
                                : (gpsCapturado ? 'Atualizar GPS' : 'Capturar GPS')}
                        </button>
                    </div>

                    {erroGps && (
                        <div className="text-down-02 text-danger text-weight-medium mt-2">
                            <i className="fas fa-exclamation-triangle mr-1"></i> {erroGps}
                        </div>
                    )}
                </div>

                <div className="row mb-4">
                    <div className="col-6">
                        <div className="br-select w-100">
                            <label>Tipo de Imóvel</label>
                            <select value={imovelAtual.tipo} onChange={e => setImovelAtual({ ...imovelAtual, tipo: e.target.value })}>
                                {opcoesCategoriasCustomizadas ? opcoesCategoriasCustomizadas.map(opt => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                )) : (
                                    <>
                                        <option value="CASA">Casa (C)</option>
                                        <option value="KITNET">Kitnet (KIT)</option>
                                        <option value="APARTAMENTO">Apartamento (AP)</option>
                                        <option value="COMERCIO">Comércio (CG)</option>
                                        <option value="IGREJA">Igreja (I)</option>
                                        <option value="TERRENO">Terreno Baldio (TB)</option>
                                        <option value="PE">Ponto Estratégico (PE)</option>
                                        <option value="ORGAO_PUBLICO">Órgão Público (OP)</option>
                                    </>
                                )}
                            </select>
                        </div>
                    </div>
                    <div className="col-6">
                        <div className="br-select w-100">
                            <label>Situação da Visita</label>
                            <select value={imovelAtual.pendencia} onChange={e => setImovelAtual({ ...imovelAtual, pendencia: e.target.value })}>
                                <option value="NAO">Normal (Trabalhado)</option>
                                <option value="RECUSADO">Recusado (REC)</option>
                                <option value="FECHADO">Fechado (FEC)</option>
                            </select>
                        </div>
                    </div>
                </div>

                {/* CONTADORES BIOLÓGICOS (INSPEÇÃO) */}
                <div className="mb-4">
                    <div className="text-weight-medium text-down-01 text-success mb-2">
                        <i className="fas fa-search-dollar mr-1"></i> Depósitos Inspecionados por Categoria:
                    </div>
                    <div className="grid-contadores-motor p-2 border rounded bg-secondary-01">
                        {['a2', 'b', 'c', 'd1', 'd2', 'e'].map(dep => (
                            <div key={dep} className="item-contador-bloco">
                                <span className="text-weight-bold text-uppercase text-secondary-08">{dep}:</span>
                                <div className="d-flex align-items-center botoes-contador-gap">
                                    <button className="br-button circle secondary small" type="button" onClick={() => alterarContador(dep, '-')}><i className="fas fa-minus"></i></button>
                                    <span className="text-weight-bold text-center px-2" style={{ minWidth: '24px' }}>{imovelAtual[dep]}</span>
                                    <button className="br-button circle secondary small" type="button" onClick={() => alterarContador(dep, '+')}><i className="fas fa-plus"></i></button>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* TRATAMENTO QUÍMICO (LARVICIDA + QTD. DEPÓSITOS TRATADOS) */}
                <div className="br-card p-3 mb-3 bg-warning-pastel border border-warning card-larvicida">
                    <div className="text-weight-bold text-down-01 text-warning mb-1">
                        <i className="fas fa-flask mr-1"></i> Tratamento Focal (Larvicida)
                    </div>
                    <p className="text-down-02 text-secondary-07 mb-2">
                        Informe a quantidade de gramas aplicadas e o número exato de depósitos tratados neste imóvel:
                    </p>
                    <div className="row">
                        <div className="col-6">
                            <div className="br-input">
                                <label>Larvicida (g)</label>
                                <input
                                    type="number"
                                    step="0.1"
                                    min="0"
                                    placeholder="Ex: 2.5"
                                    value={imovelAtual.larvicidaGrama || ''}
                                    onChange={e => handleLarvicidaChange(e.target.value)}
                                />
                            </div>
                        </div>
                        <div className="col-6">
                            <div className="br-input">
                                <label>Nº Dep. Tratados</label>
                                <input
                                    type="number"
                                    min="0"
                                    placeholder="Ex: 2"
                                    value={imovelAtual.depositosTratados || ''}
                                    disabled={!(imovelAtual.larvicidaGrama > 0)}
                                    onChange={e => setImovelAtual({
                                        ...imovelAtual,
                                        depositosTratados: Math.max(0, parseInt(e.target.value, 10) || 0)
                                    })}
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {/* SEÇÃO DE ELIMINAÇÃO FÍSICA */}
                <div className="p-3 border rounded mb-3 bg-danger-pastel border-danger card-eliminacao">
                    <div className="br-checkbox">
                        <input
                            id="check-eliminados" type="checkbox"
                            checked={imovelAtual.teveDepositoEliminado}
                            onChange={(e) => setImovelAtual({ ...imovelAtual, teveDepositoEliminado: e.target.checked })}
                        />
                        <label htmlFor="check-eliminados" className="text-weight-bold text-danger">Houve Depósitos Eliminados na Visita?</label>
                    </div>

                    {imovelAtual.teveDepositoEliminado && (
                        <div className="grid-contadores-motor mt-3 p-2 bg-white rounded border">
                            {['a2', 'b', 'c', 'd1', 'd2', 'e'].map(dep => {
                                const depElim = `${dep}_elim`;
                                return (
                                    <div key={depElim} className="item-contador-bloco text-danger">
                                        <span className="text-weight-bold text-uppercase">{dep}:</span>
                                        <div className="d-flex align-items-center botoes-contador-gap">
                                            <button className="br-button circle secondary small text-danger" type="button" onClick={() => alterarContador(depElim, '-')}><i className="fas fa-minus"></i></button>
                                            <span className="text-weight-bold text-center px-2" style={{ minWidth: '24px' }}>{imovelAtual[depElim]}</span>
                                            <button className="br-button circle secondary small text-danger" type="button" onClick={() => alterarContador(depElim, '+')}><i className="fas fa-plus"></i></button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* ================= SEÇÃO: COLETA DE LARVAS / PUPAS (TUBO) ================= */}
                <div
                    className="p-3 border rounded mb-3"
                    style={{
                        borderLeft: '4px solid #1351b4',
                        backgroundColor: imovelAtual.teveColeta ? '#f4f9ff' : '#ffffff'
                    }}
                >
                    <div className="br-checkbox">
                        <input
                            id="checkbox-teve-coleta"
                            type="checkbox"
                            checked={imovelAtual.teveColeta}
                            onChange={e => {
                                const marcado = e.target.checked;
                                setImovelAtual(prev => ({
                                    ...prev,
                                    teveColeta: marcado,
                                    coletas: marcado ? prev.coletas : []
                                }));
                            }}
                        />
                        <label
                            htmlFor="checkbox-teve-coleta"
                            className="text-weight-bold m-0"
                            style={{ color: '#1351b4', cursor: 'pointer' }}
                        >
                            Houve Coleta de Larvas / Pupas (Tubo) na Visita?
                        </label>
                    </div>

                    {imovelAtual.teveColeta && (
                        <div className="mt-3 pt-3 animate__animated animate__fadeInFast" style={{ borderTop: '1px solid #bbdefb' }}>
                            <div className="d-flex justify-content-between align-items-center flex-wrap mb-2" style={{ gap: '8px' }}>
                                <div className="text-weight-bold" style={{ color: '#1351b4' }}>
                                    <i className="fas fa-vial mr-1"></i> Coleta de Amostra (Encaminhamento ao Laboratório)
                                </div>
                                <span className="text-down-02 text-secondary-07">
                                    Sequência anual {anoAtual} &bull; Matrícula {matriculaLogada}
                                </span>
                            </div>

                            <div className="row align-items-end mb-3">
                                <div className="col-sm-3 col-6 mb-2">
                                    <div className="br-input small">
                                        <label>Nº Amostra (Auto)</label>
                                        <input
                                            type="text"
                                            value={proximoNumeroAmostra}
                                            readOnly
                                            style={{ backgroundColor: '#e9f2ff', fontWeight: 'bold', color: '#1351b4', cursor: 'default' }}
                                        />
                                    </div>
                                </div>
                                <div className="col-sm-3 col-6 mb-2">
                                    <div className="br-select w-100 small">
                                        <label>Depósito</label>
                                        <select value={tipoDepositoTubo} onChange={e => setTipoDepositoTubo(e.target.value)}>
                                            <option value="A2">A2</option>
                                            <option value="B">B</option>
                                            <option value="C">C</option>
                                            <option value="D1">D1</option>
                                            <option value="D2">D2</option>
                                            <option value="E">E</option>
                                        </select>
                                    </div>
                                </div>
                                <div className="col-sm-2 col-4 mb-2">
                                    <div className="br-input small">
                                        <label>Larvas</label>
                                        <input
                                            type="number"
                                            min="0"
                                            placeholder="0"
                                            value={larvasInput}
                                            onChange={e => setLarvasInput(e.target.value)}
                                        />
                                    </div>
                                </div>
                                <div className="col-sm-2 col-4 mb-2">
                                    <div className="br-input small">
                                        <label>Pupas</label>
                                        <input
                                            type="number"
                                            min="0"
                                            placeholder="0"
                                            value={pupasInput}
                                            onChange={e => setPupasInput(e.target.value)}
                                        />
                                    </div>
                                </div>
                                <div className="col-sm-2 col-4 mb-2 pl-0">
                                    <button className="br-button primary circle small block w-100" type="button" onClick={handleAdicionarTubo} title="Adicionar amostra">
                                        <i className="fas fa-plus"></i>
                                    </button>
                                </div>
                            </div>

                            {imovelAtual.coletas.length > 0 ? (
                                <div className="p-2 border rounded bg-white">
                                    <div className="text-down-02 text-secondary-06 text-weight-medium mb-1">Amostras vinculadas a este imóvel:</div>
                                    <div className="d-flex flex-wrap" style={{ gap: '6px' }}>
                                        {imovelAtual.coletas.map((col, idx) => (
                                            <span key={idx} className="br-tag small tag-tubo-lira d-flex align-items-center">
                                                Amostra: {col.numeroTubo} | Dep: {col.deposito} | L: {col.larvas} | P: {col.pupas}
                                                <i className="fas fa-times ml-2 text-danger" style={{ cursor: 'pointer' }} onClick={() => handleRemoverTubo(idx)}></i>
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            ) : (
                                <p className="text-down-02 text-danger text-weight-medium m-0">
                                    <i className="fas fa-exclamation-triangle mr-1"></i> Clique no botão "+" para vincular a amostra #{proximoNumeroAmostra} a este imóvel.
                                </p>
                            )}
                        </div>
                    )}
                </div>

                {/* OBSERVAÇÕES */}
                <div className="br-input mb-3">
                    <label>Observações do Imóvel (Opcional)</label>
                    <textarea
                        className="textarea-observacao"
                        rows="2"
                        placeholder="Ex: Cão bravo, imóvel fechado para imobiliária..."
                        value={imovelAtual.observacao}
                        onChange={e => setImovelAtual({ ...imovelAtual, observacao: e.target.value })}
                    />
                </div>

                <button className="br-button secondary block text-weight-bold btn-salvar-imovel" type="button" onClick={handleAdicionarImovel}>
                    <i className="fas fa-plus-circle mr-1"></i> Salvar Imóvel na Ficha
                </button>
            </div>

            {/* ================= BLOCÃO 3: ÚLTIMO IMÓVEL SALVO ================= */}
            {listaImoveis.length > 0 && (
                <div className="br-card p-3 mb-4 border-success card-resumo-sucesso">
                    <div className="d-flex justify-content-between align-items-center mb-3">
                        <div className="text-weight-bold text-up-01 text-success">
                            <i className="fas fa-check-circle mr-2"></i> Último Imóvel Salvo
                        </div>
                        <div className="br-tag bg-success text-white text-weight-bold">
                            Total: {listaImoveis.length}
                        </div>
                    </div>

                    <div className="p-3 border rounded mb-3 card-ultimo-imovel">
                        {(() => {
                            const ultimoIndex = listaImoveis.length - 1;
                            const ultimo = listaImoveis[ultimoIndex];
                            const temGps = ultimo.latitude !== null && ultimo.longitude !== null;
                            return (
                                <div className="d-flex justify-content-between align-items-start">
                                    <div className="text-secondary-08">
                                        <div className="text-weight-bold text-up-01 mb-1">
                                            Qrt {ultimo.quarteirao} - {ultimo.endereco}, Nº {ultimo.numero}
                                        </div>
                                        <div className="text-down-01 d-flex flex-wrap container-tags-revisao">
                                            <span><i className="fas fa-home mr-1 text-primary-default"></i> {ultimo.tipo}</span>
                                            <span>
                                                <i className="fas fa-clipboard-check mr-1 text-success"></i>
                                                Visita: {traduzirVisita(ultimo.pendencia)}
                                            </span>
                                            <span><i className="fas fa-search mr-1 text-warning"></i> Inspecionados: {ultimo.a2 + ultimo.b + ultimo.c + ultimo.d1 + ultimo.d2 + ultimo.e}</span>
                                            <span style={{ color: temGps ? '#168821' : '#b45309', fontWeight: 600 }}>
                                                <i className="fas fa-map-marker-alt mr-1"></i>
                                                {temGps ? `GPS (${ultimo.latitude.toFixed(4)}, ${ultimo.longitude.toFixed(4)})` : 'Sem GPS'}
                                            </span>
                                            {ultimo.coletas && ultimo.coletas.length > 0 && (
                                                <span><i className="fas fa-vial mr-1 text-primary-default"></i> Tubos: {ultimo.coletas.map(c => c.numeroTubo).join(', ')}</span>
                                            )}
                                        </div>
                                    </div>
                                    <button
                                        className="br-button circle small bg-white border ml-2"
                                        type="button"
                                        title="Apagar este imóvel"
                                        onClick={() => handleRemoverImovel(ultimoIndex)}
                                    >
                                        <i className="fas fa-trash-alt text-danger"></i>
                                    </button>
                                </div>
                            );
                        })()}
                    </div>

                    <button
                        className="br-button primary block bg-success text-white border-success text-weight-bold"
                        type="button"
                        onClick={() => setModalRevisaoAberto(true)}
                    >
                        <i className="fas fa-list-ol mr-2"></i> REVISAR E FINALIZAR
                    </button>
                </div>
            )}

            {/* ================= MODAL GOV.BR PARA REVISÃO ================= */}
            {modalRevisaoAberto && (
                <div className="br-scrim is-active" onClick={() => setModalRevisaoAberto(false)}>
                    <div className="br-modal modal-revisao-gov" onClick={e => e.stopPropagation()}>

                        <div className="br-modal-header border-bottom">
                            <div className="br-modal-title text-up-02 text-weight-semi-bold text-success">
                                <i className="fas fa-clipboard-list mr-2"></i> Revisão do Boletim
                            </div>
                        </div>

                        <div className="br-modal-body pt-3 pb-3">
                            <p className="text-secondary-07 text-down-01 mb-3">
                                Confira a lista dos <strong>{listaImoveis.length}</strong> imóveis registrados (Ciclo {cabecalho.ciclo} &bull; SE {cabecalho.semana}) antes de fechar a folha da rua.
                            </p>

                            <div className="br-list lista-modal-scroll">
                                {listaImoveis.map((imv, idx) => {
                                    const temGps = imv.latitude !== null && imv.longitude !== null;
                                    return (
                                        <div key={idx} className="br-item py-2 border-bottom">
                                            <div className="row align-items-center w-100 m-0">
                                                <div className="col-auto pl-0">
                                                    <span className="br-tag bg-secondary-03 text-weight-bold text-secondary-08">{idx + 1}</span>
                                                </div>
                                                <div className="col pl-0 pr-1">
                                                    <div className="text-weight-semi-bold text-primary-default text-down-01">
                                                        Qrt {imv.quarteirao} &bull; {imv.endereco}, Nº {imv.numero}
                                                    </div>
                                                    <div className="text-down-02 mt-1 d-flex flex-wrap container-tags-revisao">
                                                        <span className="br-tag small tag-revisao-clara">{imv.tipo}</span>
                                                        <span className="br-tag small tag-revisao-clara">
                                                            Visita: {traduzirVisita(imv.pendencia)}
                                                        </span>
                                                        <span className="br-tag small tag-revisao-clara">
                                                            Insp: {imv.a2 + imv.b + imv.c + imv.d1 + imv.d2 + imv.e}
                                                        </span>
                                                        <span
                                                            className="br-tag small"
                                                            style={{
                                                                backgroundColor: temGps ? '#dcfce7' : '#fef3c7',
                                                                color: temGps ? '#166534' : '#92400e',
                                                                fontWeight: 'bold'
                                                            }}
                                                        >
                                                            {temGps ? 'GPS OK' : 'Sem GPS'}
                                                        </span>
                                                        {imv.larvicidaGrama > 0 && (
                                                            <span className="br-tag small tag-revisao-clara">
                                                                Trat: {imv.depositosTratados} dep. ({imv.larvicidaGrama}g)
                                                            </span>
                                                        )}
                                                    </div>

                                                    {imv.coletas && imv.coletas.length > 0 && (
                                                        <div className="mt-1 d-flex flex-wrap" style={{ gap: '4px', paddingLeft: '2px' }}>
                                                            {imv.coletas.map((c, tIdx) => (
                                                                <span key={tIdx} className="br-tag small bg-primary-lighten text-white text-weight-bold" style={{ fontSize: '10px', backgroundColor: '#1351b4' }}>
                                                                    Tubo: {c.numeroTubo} ({c.deposito})
                                                                </span>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="col-auto px-0">
                                                    <button
                                                        className="br-button circle small"
                                                        type="button"
                                                        title="Excluir imóvel"
                                                        onClick={() => handleRemoverImovel(idx)}
                                                    >
                                                        <i className="fas fa-trash-alt text-danger"></i>
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        <div
                            className="br-modal-footer d-flex flex-wrap justify-content-between pt-3 border-top"
                            style={{ gap: '12px' }}
                        >
                            <button
                                className="br-button secondary flex-grow-1"
                                type="button"
                                onClick={() => setModalRevisaoAberto(false)}
                            >
                                <i className="fas fa-arrow-left mr-1"></i> Voltar
                            </button>

                            <button
                                className="br-button primary bg-success text-white border-success text-weight-bold flex-grow-1"
                                type="button"
                                onClick={handleFinalizarEEnviar}
                            >
                                <i className="fas fa-check-circle mr-1"></i> Confirmar e Guardar
                            </button>
                        </div>

                    </div>
                </div>
            )}
        </div>
    );
}