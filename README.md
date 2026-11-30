# 🦟 SISAM — Sistema Integrado da Vigilância em Saúde Ambiental
> Frontend Web & PWA Offline-First | Coordenadoria de Vigilância em Saúde Ambiental (CVSA) — SMS Cuiabá

![Status](https://img.shields.io/badge/Status-Homologação%20SAETI-blue)
![React](https://img.shields.io/badge/Frontend-React%2018%20%7C%20Vite-61DAFB?logo=react&logoColor=black)
![Design System](https://img.shields.io/badge/UI-Design%20System%20Gov.br%203.7.0-1351B4)
![PWA](https://img.shields.io/badge/Offline--First-Dexie.js%20(IndexedDB)-orange)

---

## 📌 Sobre o Projeto

O **SISAM** é uma plataforma corporativa desenvolvida para digitalizar, padronizar e automatizar o fluxo de trabalho dos Agentes de Combate a Endemias (ACE) e da equipe técnica multidisciplinar (Biólogos, Médicos Veterinários, Técnicos de Laboratório e Gestão) na **Coordenadoria de Vigilância em Saúde Ambiental (CVSA) de Cuiabá - MT**.

O sistema extingue fichas físicas de papel e planilhas avulsas, implementando uma arquitetura **Single Page Application (SPA) / Progressive Web App (PWA)** com controle de acesso baseado em papéis (**RBAC**):

* **Nível 1 (Operacional / Campo):** Interface *mobile-first* com operação **100% offline-first**. Permite o registro contínuo de inspeções de rotina, LIRAa, Pontos Estratégicos (PE), bloqueios focais e amostragem entomológica georreferenciada (Ovitrampas).
* **Nível 2 (Tático / Laboratório e Gestão de O.S.):** Interface *desktop* dedicada à triagem de Ordens de Serviço, laudos de bancada entomológica (contagem de ovos de *Aedes*, identificação de triatomíneos e escorpiões) e controle de estoque de insumos estratégicos.
* **Nível 3 (Estratégico / Coordenação):** Painel executivo de monitoramento de metas em tempo real, cálculo de indicadores epidemiológicos, balanceamento logístico de equipes e compilação automatizada de relatórios semanais.

---

## 🎯 Arquitetura de Resiliência (Offline-First)

Para garantir integridade da coleta em áreas com sombra de sinal GSM em Cuiabá:
1. **Persistência Local Transacional:** Todos os registros de campo são gravados localmente no navegador via **IndexedDB** gerenciado pela biblioteca **Dexie.js**.
2. **Sincronização em Lote:** Ao restabelecer conectividade, o operador aciona a sincronização transacional assíncrona contra a API REST do SISAM Backend.
3. **Ergonomia e Alto Contraste:** Interface desenvolvida com paleta de alto contraste sem espelhamento solar, cumprindo diretrizes de acessibilidade para trabalho sob sol a pino.

---

## 🏛️ Padrão Visual Gov.br & SUS Digital

A camada visual adota rigorosamente as especificações do **Design System Gov.br (v3.7.0)**:
* Tipografia oficial **Rawline**.
* Cor primária interativa `#1351B4` (Azul Gov.br).
* Componentes acessíveis em conformidade com o e-MAG (Modelo de Acessibilidade em Governo Eletrônico).

---

## 🚀 Módulos do Sistema

### 📱 Módulo Operacional (Agente de Campo)
* **Rotina Domiciliar:** Digitalização do boletim de visita e levantamento de índices.
* **Amostragem com Ovitrampas:** Instalação e recolhimento com captura automática de coordenadas GPS.
* **Pontos Estratégicos (PE):** Vistorias quinzenais com registro fotográfico de depósitos críticos.
* **Solicitação de Bloqueio:** Acionamento prioritário para tratamento focal imediato.

### 🖥️ Módulo Tático (Administração e Laboratório)
* **Laboratório de Entomologia:** Lançamento microscópico e geração digital de laudos.
* **Triagem de O.S.:** Classificação de denúncias (Arboviroses, Sinantrópicos e Epizootias).
* **Controle de Insumos:** Rastreabilidade de larvicidas e imunizantes por matrícula funcional.

### 📊 Módulo Estratégico (Gestão)
* **Dashboards de Produtividade:** Acompanhamento de metas do ciclo por regional.
* **Matriz de Mutirões:** Algoritmo de divisão balanceada de quarteirões.
* **Exportação PNCD:** Geração automática das planilhas oficiais do Ministério da Saúde.

---

## 🛠️ Stack Tecnológica

* **Linguagem:** JavaScript (ES2022+)
* **Framework:** React 18
* **Ferramenta de Build:** Vite
* **Banco Local (Cliente):** IndexedDB via Dexie.js
* **Comunicação HTTP:** Axios (com chaveamento dinâmico de baseURL)
* **Servidor Web Produção:** Nginx Alpine (Proxy reverso SPA)

---

## 💻 Execução e Build

### 1. Ambiente de Desenvolvimento Local

```bash
# Instalar dependências
npm install

# Iniciar servidor local Vite
npm run dev