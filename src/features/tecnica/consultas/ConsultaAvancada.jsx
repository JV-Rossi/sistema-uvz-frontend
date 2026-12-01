import React, { useState } from 'react';

import FiltroTabelaVisitas from './filtros/FiltroTabelaVisitas';
import FiltroTabelaResumos from './filtros/FiltroTabelaResumos';
import FiltroTabelaOvitrampas from './filtros/FiltroTabelaOvitrampas';
import FiltroTabelaBloqueio from './filtros/FiltroTabelaBloqueio';
import FiltroTabelaMutirao from './filtros/FiltroTabelaMutirao';
import FiltroTabelaConstituicao from './filtros/FiltroTabelaConstituicao';

import './ConsultasExportacoes.css';

const BASES_INTERNAS = [
  { id: 'visitas', label: 'Produção e Visitas (ACE)', icone: 'fa-house-user' },
  { id: 'resumos', label: 'Resumos Semanais (Fechamento)', icone: 'fa-calendar-check' },
  { id: 'ovitrampas', label: 'Ovitrampas', icone: 'fa-bug' },
  { id: 'bloqueio', label: 'Bloqueios de Foco', icone: 'fa-shield-alt' },
  { id: 'mutirao', label: 'Mutirões', icone: 'fa-users' },
  { id: 'constituicao', label: 'Constituição / Pesquisas', icone: 'fa-microscope' }
];

export default function ConsultaAvancada() {
  const [baseAtiva, setBaseAtiva] = useState('visitas');

  return (
    <div className="consultas-container">
      {/* CABEÇALHO */}
      <header className="consultas-header">
        <div>
          <h1>
            <i className="fas fa-sliders-h" aria-hidden="true"></i>
            Consulta Avançada
          </h1>
          <p>
            Pesquisas internas sob demanda por agente, imóvel, período ou atividade específica da unidade.
          </p>
        </div>
      </header>

      {/* NAVEGAÇÃO EM ABAS LIMPAS */}
      <div className="consulta-tabs-bar" role="tablist">
        {BASES_INTERNAS.map((base) => (
          <button
            key={base.id}
            type="button"
            role="tab"
            aria-selected={baseAtiva === base.id}
            className={`consulta-tab-btn ${baseAtiva === base.id ? 'ativo' : ''}`}
            onClick={() => setBaseAtiva(base.id)}
          >
            <i className={`fas ${base.icone}`} aria-hidden="true"></i>
            {base.label}
          </button>
        ))}
      </div>

      {/* CONTEÚDO DA BASE SELECIONADA */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        {baseAtiva === 'visitas' && <FiltroTabelaVisitas />}
        {baseAtiva === 'resumos' && <FiltroTabelaResumos />}
        {baseAtiva === 'ovitrampas' && <FiltroTabelaOvitrampas />}
        {baseAtiva === 'bloqueio' && <FiltroTabelaBloqueio />}
        {baseAtiva === 'mutirao' && <FiltroTabelaMutirao />}
        {baseAtiva === 'constituicao' && <FiltroTabelaConstituicao />}
      </div>
    </div>
  );
}