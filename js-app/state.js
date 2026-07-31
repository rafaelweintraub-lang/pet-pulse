/* ================================================================
   Pet Pulse — Estado compartilhado (Fases 1-3B)
   Vanilla JS, autocontido. Conectado a tutor-app.html e vet-app.html.

   Chaves de localStorage:
     pp_shared_v1        → domínio compartilhado (tutor + vet), __v atual = 3
     pp_vet_private_v1   → dados privados da veterinária
     pp_demo_v1          → progresso do Modo Apresentação (não tocado aqui)

   Contrato de privacidade: vetNotes e internalReportObservations
   nunca existem em pp_shared_v1. A separação é estrutural (chaves
   de storage diferentes), não apenas um filtro de leitura.

   Migração de schema (encadeada em migrateState()):
     __v 1 (Fase 1, grant/report com "period" único)
       → __v 2 (grant com dataWindow + accessDuration separados,
         report com dataWindow)
       → __v 3 (report ganha "scopes" congelado no momento da
         criação — editar grant.scopes depois não afeta relatórios
         já gerados). Relatórios v2 sem "scopes" são migrados
         inferindo os escopos a partir do próprio conteúdo
         congelado do relatório (ver migrateReportV2ToV3).
   ================================================================ */
(function () {
  'use strict';

  var SHARED_KEY = 'pp_shared_v1';
  var VET_PRIVATE_KEY = 'pp_vet_private_v1';
  var SHARED_VERSION = 3; // v3: Report ganha "scopes" (congelado na criação, independente de grant.scopes)
  var LEGACY_SHARED_VERSION_2 = 2; // v2: Grant/Report usam dataWindow + accessDuration separados (v1 usava "period" único)
  var LEGACY_SHARED_VERSION_1 = 1;
  var VET_PRIVATE_VERSION = 1;

  /* ── Utils ─────────────────────────────────────────────────── */
  function isPlainObject(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  }

  function cloneDeep(value) {
    if (value === undefined) return value;
    if (typeof structuredClone === 'function') {
      try { return structuredClone(value); } catch (e) { /* cai no fallback abaixo */ }
    }
    try { return JSON.parse(JSON.stringify(value)); } catch (e) { return value; }
  }

  function nowISO() { return new Date().toISOString(); }

  function daysAgoISO(days, hour, minute) {
    var d = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    d.setHours(hour === undefined ? 9 : hour, minute === undefined ? 0 : minute, 0, 0);
    return d.toISOString();
  }

  function daysFromNowISO(days, hour, minute) {
    var d = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    d.setHours(hour === undefined ? 9 : hour, minute === undefined ? 0 : minute, 0, 0);
    return d.toISOString();
  }

  function genId(prefix) {
    return prefix + '-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 8);
  }

  /* ── Seed — estado de domínio (Max, Helena, Dra. Marina) ─────── */
  function buildSeedShared() {
    return {
      __v: SHARED_VERSION,
      pet: {
        id: 'p1', tutorId: 'u1', name: 'Max', species: 'dog',
        breed: 'Golden Retriever', ageYears: 4, hue: 'cream',
        size: 'grande', energyLevel: 'média',
      },
      healthMetrics: {
        petId: 'p1',
        healthScore: 82,
        heartRateBpm: 88,
        temperatureCelsius: 38.4,
        sleepHours: 11.4, sleepTrend: 'up', sleepChangePct: 25,
        activityMinutes: 43, activityTrend: 'down', activityChangePct: -38,
        restMinutes: 96, restTrend: 'flat', restChangePct: 4,
        behaviorScore: 78, behaviorTrend: 'up', behaviorChangePct: 9,
        lastSyncAt: new Date(Date.now() - 12 * 60 * 1000).toISOString(),
      },
      healthAlerts: [
        {
          id: 'ha1', petId: 'p1', severity: 'attention', metricKey: 'activity',
          title: 'Atividade bem abaixo do padrão',
          reason: 'Atividade física 38% abaixo da média dos últimos 7 dias.',
          comparison: { current: 43, baseline: 69, unit: 'min' },
          recommendation: 'Observe o comportamento do Max nos próximos dias. Se persistir, procure orientação veterinária.',
          createdAt: daysAgoISO(2, 9),
          acknowledgedByTutorAt: null,
          reviewedByVetAt: null,
        },
        {
          id: 'ha2', petId: 'p1', severity: 'observation', metricKey: 'sleep',
          title: 'Sono acima da média',
          reason: 'Max dormiu 25% a mais que o padrão nos últimos 7 dias.',
          comparison: { current: 11.4, baseline: 9.1, unit: 'h' },
          recommendation: 'Aumento pontual de sono costuma ser normal. Se persistir, vale mencionar ao veterinário.',
          createdAt: daysAgoISO(6, 9),
          acknowledgedByTutorAt: daysAgoISO(5, 10),
          reviewedByVetAt: null,
        },
      ],
      checkIns: [
        {
          id: 'ci1', petId: 'p1', tutorId: 'u1',
          photoDataUrl: null, demoPhotoId: 'demo-1',
          mood: 'happy', place: 'Parque Ibirapuera', momentType: 'passeio',
          note: 'Passeio tranquilo à tarde.', isPublic: true,
          pointsEarned: 20, likes: 12, comments: [],
          likedByMe: false, savedByMe: false,
          createdAt: daysAgoISO(1),
        },
        {
          id: 'ci2', petId: 'p1', tutorId: 'u1',
          photoDataUrl: null, demoPhotoId: null,
          mood: 'calm', place: 'Casa', momentType: 'descanso',
          note: '', isPublic: false,
          pointsEarned: 15, likes: 0, comments: [],
          likedByMe: false, savedByMe: false,
          createdAt: daysAgoISO(3),
        },
      ],
      bodyAnalyses: [
        {
          id: 'ba1', petId: 'p1', photoDataUrl: null,
          score: 8.4, rangeLabel: 'Peso ideal',
          observations: ['Condição corporal dentro do padrão para a raça.', 'Pelagem e postura saudáveis.'],
          createdAt: daysAgoISO(5),
        },
      ],
      vets: [
        { id: 'vet-marina', name: 'Dra. Marina', clinic: 'Clínica VetSafe', crmv: 'CRMV-SP 34210', specialty: 'Clínica geral', email: 'marina@vetsafe.demo' },
        { id: 'vet-almeida', name: 'Dr. Almeida', clinic: 'Consultório particular', crmv: 'CRMV-SP 18823', specialty: 'Clínica geral' },
      ],
      grants: [
        {
          id: 'sg1', petId: 'p1', tutorId: 'u1', vetId: 'vet-marina',
          status: 'active',
          scopes: ['healthSummary', 'sleep', 'activity', 'heartRate', 'alerts'],
          dataWindow: { id: '7d', days: 7 },
          accessDuration: { id: '7d', days: 7 },
          createdAt: daysAgoISO(2), expiresAt: daysFromNowISO(5), revokedAt: null,
          shareLink: 'petpulse.app/vet/f2k9dq3n',
          renewalRequestedAt: null,
        },
        {
          id: 'sg2', petId: 'p1', tutorId: 'u1', vetId: 'vet-almeida',
          status: 'revoked',
          scopes: ['healthSummary', 'checkIns'],
          dataWindow: { id: '30d', days: 30 },
          accessDuration: { id: '30d', days: 30 },
          createdAt: daysAgoISO(40), expiresAt: daysAgoISO(10), revokedAt: daysAgoISO(10),
          shareLink: 'petpulse.app/vet/8mrq0zle',
          renewalRequestedAt: null,
        },
      ],
      reports: [
        {
          id: 'vr1', grantId: 'sg1', petId: 'p1', dataWindow: { id: '7d', days: 7 },
          scopes: ['healthSummary', 'sleep', 'activity', 'heartRate', 'alerts'],
          metrics: { healthScore: 82, sleepHours: 11.4, sleepTrend: 'up', sleepChangePct: 25, activityMinutes: 43, activityTrend: 'down', activityChangePct: -38, heartRateBpm: 88 },
          alerts: [
            { id: 'ha1', title: 'Atividade bem abaixo do padrão', severity: 'attention', reason: 'Atividade física 38% abaixo da média dos últimos 7 dias.', createdAt: daysAgoISO(2, 9) },
          ],
          checkIns: [], bodyAnalyses: [],
          createdAt: daysAgoISO(2), reviewedAt: null, reviewStatus: 'pending',
          tutorVisibleMessage: null,
        },
        {
          id: 'vr2', grantId: 'sg2', petId: 'p1', dataWindow: { id: '30d', days: 30 },
          scopes: ['healthSummary', 'checkIns'],
          metrics: { healthScore: 79 },
          alerts: [],
          checkIns: [
            { id: 'ci-seed-1', place: 'parque', momentType: 'passeio', mood: 'feliz', note: 'Passeio de rotina.', createdAt: daysAgoISO(41) },
            { id: 'ci-seed-2', place: 'casa', momentType: 'descanso', mood: 'calmo', note: '', createdAt: daysAgoISO(45) },
          ],
          bodyAnalyses: [],
          createdAt: daysAgoISO(40), reviewedAt: daysAgoISO(38), reviewStatus: 'reviewed',
          tutorVisibleMessage: 'Tudo dentro do esperado. Manter a rotina atual.',
        },
      ],
      shareHistory: [
        { id: 'vh1', grantId: 'sg2', action: 'created', actorRole: 'tutor', timestamp: daysAgoISO(40), summary: 'Acesso criado para Dr. Almeida (30 dias).' },
        { id: 'vh2', grantId: 'sg2', action: 'revoked', actorRole: 'tutor', timestamp: daysAgoISO(10), summary: 'Acesso de Dr. Almeida revogado.' },
        { id: 'vh3', grantId: 'sg1', action: 'created', actorRole: 'tutor', timestamp: daysAgoISO(2), summary: 'Acesso criado para Dra. Marina (7 dias).' },
      ],
    };
  }

  function buildSeedVetPrivate() {
    return {
      __v: VET_PRIVATE_VERSION,
      vetNotes: [],
      internalReportObservations: [],
    };
  }

  /* ── Validação estrutural ─────────────────────────────────────
     Usada tanto para dados lidos do storage quanto para o retorno
     de updaters — nunca confia cegamente em JSON externo. ─────── */
  function isValidSharedShape(s) {
    if (!isPlainObject(s)) return false;
    if (!isPlainObject(s.pet) || typeof s.pet.id !== 'string') return false;
    if (!isPlainObject(s.healthMetrics)) return false;
    if (!Array.isArray(s.healthAlerts)) return false;
    if (!Array.isArray(s.checkIns)) return false;
    if (!Array.isArray(s.bodyAnalyses)) return false;
    if (!Array.isArray(s.vets)) return false;
    if (!Array.isArray(s.grants)) return false;
    if (!Array.isArray(s.reports)) return false;
    if (!Array.isArray(s.shareHistory)) return false;
    return true;
  }

  function isValidVetPrivateShape(s) {
    if (!isPlainObject(s)) return false;
    if (!Array.isArray(s.vetNotes)) return false;
    if (!Array.isArray(s.internalReportObservations)) return false;
    return true;
  }

  // v2/v3: grant precisa já estar no schema canônico atual (dataWindow +
  // accessDuration separados) — esse formato não mudou entre v2 e v3.
  function grantsMatchCurrentShape(grants) {
    return grants.every(function (g) { return isPlainObject(g.dataWindow) && isPlainObject(g.accessDuration); });
  }
  // v2: report tinha dataWindow mas ainda não tinha "scopes" congelado.
  function reportsMatchV2Shape(reports) {
    return reports.every(function (r) { return isPlainObject(r.dataWindow); });
  }
  // v3: report ganha "scopes" (congelado no momento da criação).
  function reportsMatchV3Shape(reports) {
    return reports.every(function (r) { return isPlainObject(r.dataWindow) && Array.isArray(r.scopes); });
  }

  // v1 (Fase 1): grant/report usavam um único campo "period".
  function grantsMatchLegacyShape(grants) {
    return grants.every(function (g) { return isPlainObject(g.period); });
  }
  function reportsMatchLegacyShape(reports) {
    return reports.every(function (r) { return isPlainObject(r.period); });
  }

  // dataWindow = período de dados incluído no relatório (histórico).
  // accessDuration = validade da autorização concedida ao veterinário.
  // Na v1 os dois eram o mesmo valor (period); a migração copia esse
  // valor único para os dois campos novos — não é uma escolha "melhor",
  // é a única correspondência possível para dados que não distinguiam
  // as duas coisas. Registros novos sempre gravam os dois separadamente.
  function migrateGrantV1ToV2(grant) {
    var next = Object.assign({}, grant);
    var period = cloneDeep(grant.period);
    delete next.period;
    next.dataWindow = period;
    next.accessDuration = cloneDeep(period);
    return next;
  }
  function migrateReportV1ToV2(report) {
    var next = Object.assign({}, report);
    var period = cloneDeep(report.period);
    delete next.period;
    next.dataWindow = period;
    return next;
  }

  // ── v2 → v3: report ganha "scopes" congelado ────────────────────
  // IDs reais de VET_DATA_TYPES (definidos em tutor-app.html/vet-app.html;
  // duplicados aqui porque state.js é vanilla JS autocontido, carregado
  // antes desses scripts, sem acesso aos componentes React).
  var VET_DATA_TYPE_IDS = ['healthSummary', 'sleep', 'activity', 'heartRate', 'temperature', 'alerts', 'routine', 'checkIns', 'bodyAnalyses', 'location'];

  // Relatórios criados pelo fluxo real de compartilhamento usam o próprio
  // id do escopo como chave em metrics (ex.: metrics.sleep = {...}).
  // Os relatórios do seed (anteriores aos adapters da Fase 2) usam nomes
  // de campo achatados de um formato mais antigo (ex.: metrics.sleepHours)
  // — este mapa cobre esse formato legado para a inferência não falhar
  // neles.
  var LEGACY_METRIC_KEY_TO_SCOPE = {
    healthScore: 'healthSummary',
    sleepHours: 'sleep', sleepTrend: 'sleep', sleepChangePct: 'sleep',
    activityMinutes: 'activity', activityTrend: 'activity', activityChangePct: 'activity',
    heartRateBpm: 'heartRate',
    temperatureCelsius: 'temperature',
  };

  // "routine" e "location" não deixam nenhum traço no conteúdo congelado
  // do relatório (não existem como campo no schema de report) — não há
  // como inferi-los a partir de metrics/alerts/checkIns/bodyAnalyses. Só
  // o grant associado pode indicar que estavam autorizados na criação.
  var SCOPES_NOT_INFERABLE_FROM_CONTENT = ['routine', 'location'];

  function inferReportScopesFromContent(report) {
    var ids = [];
    var metrics = isPlainObject(report.metrics) ? report.metrics : {};
    Object.keys(metrics).forEach(function (key) {
      var scopeId = VET_DATA_TYPE_IDS.indexOf(key) !== -1 ? key : LEGACY_METRIC_KEY_TO_SCOPE[key];
      if (scopeId && ids.indexOf(scopeId) === -1) ids.push(scopeId);
    });
    if (Array.isArray(report.alerts) && report.alerts.length > 0 && ids.indexOf('alerts') === -1) ids.push('alerts');
    if (Array.isArray(report.checkIns) && report.checkIns.length > 0 && ids.indexOf('checkIns') === -1) ids.push('checkIns');
    if (Array.isArray(report.bodyAnalyses) && report.bodyAnalyses.length > 0 && ids.indexOf('bodyAnalyses') === -1) ids.push('bodyAnalyses');
    return ids;
  }

  // Nunca altera metrics/alerts/checkIns/bodyAnalyses/dataWindow — só
  // adiciona "scopes", inferido do conteúdo congelado do próprio relatório.
  // Quando a inferência não cobre tudo (ids sem representação no conteúdo,
  // como "routine"/"location"; ou nenhum sinal encontrado), usa
  // grant.scopes como fallback para completar.
  function migrateReportV2ToV3(report, grants) {
    var inferred = inferReportScopesFromContent(report);
    var grant = grants.filter(function (g) { return g.id === report.grantId; })[0];
    var scopes = inferred.slice();
    if (grant && Array.isArray(grant.scopes)) {
      SCOPES_NOT_INFERABLE_FROM_CONTENT.forEach(function (id) {
        if (grant.scopes.indexOf(id) !== -1 && scopes.indexOf(id) === -1) scopes.push(id);
      });
      if (scopes.length === 0) scopes = grant.scopes.slice();
    }
    var next = Object.assign({}, report);
    next.scopes = scopes;
    return next;
  }

  function migrateReportsV2ToV3(reports, grants) {
    return reports.map(function (r) { return migrateReportV2ToV3(r, grants); });
  }

  function migrateState(raw) {
    if (!isPlainObject(raw)) return null;
    if (!isValidSharedShape(raw)) return null;

    if (raw.__v === SHARED_VERSION) {
      if (!grantsMatchCurrentShape(raw.grants) || !reportsMatchV3Shape(raw.reports)) return null;
      var out = cloneDeep(raw);
      out.__v = SHARED_VERSION;
      return out;
    }

    if (raw.__v === LEGACY_SHARED_VERSION_2) {
      if (!grantsMatchCurrentShape(raw.grants) || !reportsMatchV2Shape(raw.reports)) return null;
      var migratedV3 = cloneDeep(raw);
      migratedV3.reports = migrateReportsV2ToV3(migratedV3.reports, migratedV3.grants);
      migratedV3.__v = SHARED_VERSION;
      if (!reportsMatchV3Shape(migratedV3.reports)) return null;
      return migratedV3;
    }

    if (raw.__v === LEGACY_SHARED_VERSION_1) {
      if (!grantsMatchLegacyShape(raw.grants) || !reportsMatchLegacyShape(raw.reports)) return null;
      var migrated = cloneDeep(raw);
      migrated.grants = migrated.grants.map(migrateGrantV1ToV2);
      migrated.reports = migrated.reports.map(migrateReportV1ToV2);
      if (!grantsMatchCurrentShape(migrated.grants) || !reportsMatchV2Shape(migrated.reports)) return null;
      migrated.reports = migrateReportsV2ToV3(migrated.reports, migrated.grants);
      migrated.__v = SHARED_VERSION;
      if (!reportsMatchV3Shape(migrated.reports)) return null;
      return migrated;
    }

    return null; // versão desconhecida/futura — cai no seed, não tenta adivinhar
  }

  function migrateVetPrivateState(raw) {
    if (!isPlainObject(raw)) return null;
    if (raw.__v !== VET_PRIVATE_VERSION) return null;
    if (!isValidVetPrivateShape(raw)) return null;
    var out = cloneDeep(raw);
    out.__v = VET_PRIVATE_VERSION;
    return out;
  }

  /* ── Storage IO — sempre defensiva, nunca lança ──────────────── */
  function readShared() {
    try {
      var raw = window.localStorage.getItem(SHARED_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      var migrated = migrateState(parsed);
      // Migração de versão antiga bem-sucedida: persiste já no schema
      // novo imediatamente, para o storage nunca ficar "preso" na v1.
      if (migrated && isPlainObject(parsed) && parsed.__v !== SHARED_VERSION) {
        writeShared(migrated);
      }
      return migrated;
    } catch (e) {
      return null;
    }
  }

  function writeShared(state) {
    try {
      window.localStorage.setItem(SHARED_KEY, JSON.stringify(state));
    } catch (e) {
      /* localStorage indisponível/cheio — segue só em memória */
    }
  }

  function readVetPrivate() {
    try {
      var raw = window.localStorage.getItem(VET_PRIVATE_KEY);
      if (!raw) return null;
      return migrateVetPrivateState(JSON.parse(raw));
    } catch (e) {
      return null;
    }
  }

  function writeVetPrivate(state) {
    try {
      window.localStorage.setItem(VET_PRIVATE_KEY, JSON.stringify(state));
    } catch (e) {
      /* idem */
    }
  }

  /* ── Estado em memória ─────────────────────────────────────── */
  var memoryState = readShared() || cloneDeep(buildSeedShared());
  var memoryVetPrivate = readVetPrivate() || cloneDeep(buildSeedVetPrivate());
  var listeners = new Set();

  function notifyListeners() {
    var snapshot = cloneDeep(memoryState);
    listeners.forEach(function (fn) {
      try { fn(snapshot); } catch (e) { console.error('[PetPulseState] listener lançou erro', e); }
    });
  }

  /* ── API pública — domínio compartilhado ─────────────────────── */
  function getState() {
    return cloneDeep(memoryState);
  }

  function getTutorView() {
    // Nada privado jamais entra em pp_shared_v1 — a view do tutor
    // é o próprio domínio compartilhado. Mantida como função própria
    // para o contrato de API não mudar se regras de escopo por
    // relatório forem adicionadas depois.
    return cloneDeep(memoryState);
  }

  function getVetView() {
    var view = cloneDeep(memoryState);
    view.vetNotes = cloneDeep(memoryVetPrivate.vetNotes);
    view.internalReportObservations = cloneDeep(memoryVetPrivate.internalReportObservations);
    return view;
  }

  function setState(updater) {
    if (typeof updater !== 'function') {
      throw new TypeError('PetPulseState.setState requer uma função updater.');
    }
    var persisted = readShared();
    var base = persisted || memoryState;
    var baseCopy = cloneDeep(base);

    var candidate;
    try {
      candidate = updater(baseCopy);
    } catch (e) {
      console.error('[PetPulseState] updater lançou erro — mantendo estado anterior.', e);
      return cloneDeep(memoryState);
    }

    if (!isValidSharedShape(candidate)) {
      console.error('[PetPulseState] updater retornou estrutura inválida — mantendo estado anterior.');
      return cloneDeep(memoryState);
    }

    var next = cloneDeep(candidate);
    next.__v = SHARED_VERSION;
    memoryState = next;
    writeShared(next);
    notifyListeners();
    return cloneDeep(memoryState);
  }

  function subscribe(listener) {
    if (typeof listener !== 'function') {
      throw new TypeError('PetPulseState.subscribe requer uma função listener.');
    }
    listeners.add(listener); // Set — mesma referência inscrita duas vezes não duplica
    return function unsubscribe() {
      listeners.delete(listener);
    };
  }

  function resetState() {
    memoryState = cloneDeep(buildSeedShared());
    memoryVetPrivate = cloneDeep(buildSeedVetPrivate());
    writeShared(memoryState);
    writeVetPrivate(memoryVetPrivate);
    // pp_demo_v1 não é lida nem escrita em nenhum ponto deste módulo.
    notifyListeners();
    return cloneDeep(memoryState);
  }

  /* ── API pública — dados privados da veterinária ─────────────── */
  function persistVetPrivate() {
    memoryVetPrivate.__v = VET_PRIVATE_VERSION;
    writeVetPrivate(memoryVetPrivate);
    notifyListeners(); // sinaliza quem observa getVetView() para reler
  }

  var privateVet = {
    getNotes: function () {
      return cloneDeep(memoryVetPrivate.vetNotes);
    },
    addNote: function (grantId, vetId, text) {
      if (typeof grantId !== 'string' || typeof vetId !== 'string' || typeof text !== 'string') {
        throw new TypeError('privateVet.addNote requer (grantId, vetId, text) como strings.');
      }
      var note = { id: genId('note'), grantId: grantId, vetId: vetId, text: text, createdAt: nowISO(), updatedAt: null };
      memoryVetPrivate = cloneDeep(memoryVetPrivate);
      memoryVetPrivate.vetNotes = [note].concat(memoryVetPrivate.vetNotes);
      persistVetPrivate();
      return cloneDeep(note);
    },
    updateNote: function (id, text) {
      memoryVetPrivate = cloneDeep(memoryVetPrivate);
      var found = false;
      memoryVetPrivate.vetNotes = memoryVetPrivate.vetNotes.map(function (n) {
        if (n.id !== id) return n;
        found = true;
        return Object.assign({}, n, { text: text, updatedAt: nowISO() });
      });
      if (!found) return null;
      persistVetPrivate();
      return cloneDeep(memoryVetPrivate.vetNotes.filter(function (n) { return n.id === id; })[0]);
    },
    removeNote: function (id) {
      memoryVetPrivate = cloneDeep(memoryVetPrivate);
      var before = memoryVetPrivate.vetNotes.length;
      memoryVetPrivate.vetNotes = memoryVetPrivate.vetNotes.filter(function (n) { return n.id !== id; });
      var removed = memoryVetPrivate.vetNotes.length < before;
      if (removed) persistVetPrivate();
      return removed;
    },
    getReportObservations: function () {
      return cloneDeep(memoryVetPrivate.internalReportObservations);
    },
    setReportObservation: function (reportId, vetId, text) {
      if (typeof reportId !== 'string' || typeof vetId !== 'string' || typeof text !== 'string') {
        throw new TypeError('privateVet.setReportObservation requer (reportId, vetId, text) como strings.');
      }
      memoryVetPrivate = cloneDeep(memoryVetPrivate);
      var now = nowISO();
      var exists = memoryVetPrivate.internalReportObservations.some(function (o) { return o.reportId === reportId; });
      if (exists) {
        memoryVetPrivate.internalReportObservations = memoryVetPrivate.internalReportObservations.map(function (o) {
          return o.reportId === reportId ? Object.assign({}, o, { vetId: vetId, text: text, updatedAt: now }) : o;
        });
      } else {
        memoryVetPrivate.internalReportObservations = [{ reportId: reportId, vetId: vetId, text: text, createdAt: now, updatedAt: null }].concat(memoryVetPrivate.internalReportObservations);
      }
      persistVetPrivate();
      return cloneDeep(memoryVetPrivate.internalReportObservations.filter(function (o) { return o.reportId === reportId; })[0]);
    },
    removeReportObservation: function (reportId) {
      memoryVetPrivate = cloneDeep(memoryVetPrivate);
      var before = memoryVetPrivate.internalReportObservations.length;
      memoryVetPrivate.internalReportObservations = memoryVetPrivate.internalReportObservations.filter(function (o) { return o.reportId !== reportId; });
      var removed = memoryVetPrivate.internalReportObservations.length < before;
      if (removed) persistVetPrivate();
      return removed;
    },
  };

  /* ── Sincronização multi-aba ──────────────────────────────────
     Reage a pp_shared_v1 e pp_vet_private_v1; conteúdo inválido é
     ignorado. Fase 3C-1: pp_vet_private_v1 passou a notificar
     subscribers também entre abas (antes só disparava notifyListeners()
     na própria aba, via persistVetPrivate()) — sem isso, notas e
     observações internas editadas numa aba do portal não apareciam em
     outra aba aberta do mesmo portal. ─────────────────────────────── */
  window.addEventListener('storage', function (e) {
    if (e.key === SHARED_KEY) {
      if (!e.newValue) return;
      var migrated;
      try {
        migrated = migrateState(JSON.parse(e.newValue));
      } catch (err) {
        return;
      }
      if (!migrated) return;
      memoryState = migrated;
      notifyListeners();
      return;
    }
    if (e.key === VET_PRIVATE_KEY) {
      if (!e.newValue) return;
      var migratedPrivate;
      try {
        migratedPrivate = migrateVetPrivateState(JSON.parse(e.newValue));
      } catch (err) {
        return;
      }
      if (!migratedPrivate) return;
      memoryVetPrivate = migratedPrivate;
      notifyListeners();
    }
  });

  window.PetPulseState = {
    getState: getState,
    getTutorView: getTutorView,
    getVetView: getVetView,
    setState: setState,
    subscribe: subscribe,
    resetState: resetState,
    migrateState: migrateState,
    privateVet: privateVet,
  };
})();
