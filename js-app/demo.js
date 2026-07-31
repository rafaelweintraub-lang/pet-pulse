/* ================================================================
   Pet Pulse — Modo Apresentação (motor de demonstração)
   Vanilla JS. Cada host (tutor/vet) chama mount(host, ctx) e recebe
   um controller para dirigir sua própria UI. Só o progresso
   ({scenarioKey, stepIndex}) é persistido — nenhum dado de conteúdo
   do app passa por aqui.
   ================================================================ */
(function () {
  'use strict';

  var KEY = 'pp_demo_v1';

  function isPlainObject(v) {
    return v !== null && typeof v === 'object' && !Array.isArray(v);
  }

  // refs é opcional e cai para {} em registros antigos/inválidos — só
  // chaves conhecidas (grantId/reportId/noteId) sobrevivem à normalização.
  function normalizeRefs(refs) {
    if (!isPlainObject(refs)) return {};
    var out = {};
    if (typeof refs.grantId === 'string') out.grantId = refs.grantId;
    if (typeof refs.reportId === 'string') out.reportId = refs.reportId;
    if (typeof refs.noteId === 'string') out.noteId = refs.noteId;
    return out;
  }

  function readProgress() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.scenarioKey !== 'string' || typeof parsed.stepIndex !== 'number') return null;
      if (!SCENARIOS[parsed.scenarioKey]) return null;
      return { scenarioKey: parsed.scenarioKey, stepIndex: parsed.stepIndex, refs: normalizeRefs(parsed.refs) };
    } catch (e) {
      return null;
    }
  }

  function writeProgress(p) {
    try {
      localStorage.setItem(KEY, JSON.stringify({
        scenarioKey: p.scenarioKey,
        stepIndex: p.stepIndex,
        refs: normalizeRefs(p.refs),
      }));
    } catch (e) {}
  }

  function clearProgress() {
    try { localStorage.removeItem(KEY); } catch (e) {}
  }

  /* ── Referências reais (grant/report/note) do cenário ativo ──── */
  function getRefs() {
    var p = readProgress();
    return p ? p.refs : {};
  }

  // Merge com refs existentes; não mexe em scenarioKey/stepIndex.
  // Sem cenário ativo, é no-op (nada para gravar).
  function setRefs(patch) {
    var p = readProgress();
    if (!p) return;
    writeProgress({
      scenarioKey: p.scenarioKey,
      stepIndex: p.stepIndex,
      refs: Object.assign({}, p.refs, normalizeRefs(patch)),
    });
  }

  function clearRefs() {
    var p = readProgress();
    if (!p) return;
    writeProgress({ scenarioKey: p.scenarioKey, stepIndex: p.stepIndex, refs: {} });
  }

  // Remove somente o que está registrado em refs — nunca reseta o estado
  // inteiro (resetState() apagaria ações manuais não relacionadas à demo).
  // Idempotente: refs ausentes/já removidas não geram erro.
  function cleanupDemoArtifacts() {
    var refs = getRefs();
    if (!refs.grantId && !refs.reportId && !refs.noteId) return;
    if (!window.PetPulseState) return; // nada a limpar sem o estado compartilhado

    if (refs.grantId || refs.reportId) {
      window.PetPulseState.setState(function (shared) {
        return Object.assign({}, shared, {
          grants: shared.grants.filter(function (g) { return g.id !== refs.grantId; }),
          reports: shared.reports.filter(function (r) { return r.id !== refs.reportId; }),
          shareHistory: shared.shareHistory.filter(function (h) {
            var matchesGrant = !!refs.grantId && h.grantId === refs.grantId;
            var matchesReport = !!refs.reportId && h.reportId === refs.reportId;
            return !(matchesGrant || matchesReport);
          }),
        });
      });
    }

    if (refs.noteId && window.PetPulseState.privateVet && typeof window.PetPulseState.privateVet.removeNote === 'function') {
      window.PetPulseState.privateVet.removeNote(refs.noteId);
    }
  }

  /* ── Roteiros ──────────────────────────────────────────────── */
  var PICKER_STEPS = [
    { host: 'tutor', label: 'Entrar como Helena', narration: 'Entrando como Helena…',
      run: function (ctx) { ctx.goHome(); ctx.toast('Entrando como Helena…'); } },
    { host: 'tutor', label: 'Painel de Max', narration: 'Este é o painel de Max — pontuação de saúde 82.',
      run: function (ctx) { ctx.goHome(); ctx.resetHealthBaseline(); } },
    { host: 'tutor', label: 'Escolher cenário', narration: 'Escolha um cenário para simular.',
      run: function (ctx) { ctx.goHome(); }, isPicker: true },
  ];

  var SCENARIOS = {
    sono: {
      label: 'Soneca longa demais',
      steps: PICKER_STEPS.concat([
        { host: 'tutor', label: 'Sono e atividade mudam', narration: 'Max dormiu demais e ficou pouco ativo — o score cai para 74.',
          run: function (ctx) { ctx.goToHealth(); ctx.applySonoAlert(); } },
        { host: 'tutor', label: 'Abrir o alerta', narration: 'O alerta explica o que mudou e por quê.',
          run: function (ctx) { ctx.goToHealthAlerts(); } },
        { host: 'tutor', label: 'Compartilhar com a Dra. Marina', narration: 'Compartilhando os últimos 7 dias com a Dra. Marina.',
          run: function (ctx) { ctx.openSharePrefilled(); } },
        { host: 'tutor', label: 'Confirmação', narration: 'Dados compartilhados! Toque "Confirmar compartilhamento" na tela.',
          run: function (ctx) {} },
        { host: 'tutor', label: 'Trocar para o veterinário', narration: 'Alternando para o portal da Dra. Marina…',
          run: function (ctx) { ctx.closeShare(); } },
        { host: 'vet', label: 'Novo relatório recebido', narration: 'Um novo relatório de Helena sobre o Max acabou de chegar.',
          run: function (ctx) { ctx.goHome(); ctx.confirmDemoReport(); } },
        { host: 'vet', label: 'Abrir o paciente', narration: 'Abrindo a ficha do Max.',
          run: function (ctx) { ctx.openDemoPatient(); } },
        { host: 'vet', label: 'Tendências e alerta', narration: 'O alerta mostra a comparação com a média do Max.',
          run: function (ctx) { ctx.showDemoAlert(); } },
        { host: 'vet', label: 'Anotação clínica', narration: 'A Dra. Marina registra uma anotação.',
          run: function (ctx) { ctx.addDemoNote(); } },
        { host: 'vet', label: 'Marcar como revisado', narration: 'Relatório revisado — voltando para Helena.',
          run: function (ctx) { ctx.markDemoReviewed(); } },
        { host: 'tutor', label: 'Relatório revisado', narration: 'De volta com Helena — o relatório já foi revisado pela Dra. Marina.',
          run: function (ctx) { ctx.viewReviewedReport(); } },
      ]),
    },
    passeio: {
      label: 'Passeio no parque',
      steps: PICKER_STEPS.concat([
        { host: 'tutor', label: 'Passeio registrado', narration: 'Um passeio real: atividade sobe, tudo certo.',
          run: function (ctx) { ctx.goToHealth(); ctx.applyPasseioBoost(); } },
      ]),
    },
    zona: {
      label: 'Saiu da zona segura',
      steps: PICKER_STEPS.concat([
        { host: 'tutor', label: 'Max saiu da zona segura', narration: 'Notificação imediata: Max saiu da zona segura.',
          run: function (ctx) { ctx.goToLocation(); ctx.applyZoneExit(); } },
        { host: 'tutor', label: 'De volta à zona segura', narration: 'Tudo certo — susto encerrado em 4 min.',
          run: function (ctx) { ctx.applyZoneReturn(); } },
      ]),
    },
    checkin: {
      label: 'Check-in com foto',
      steps: PICKER_STEPS.concat([
        { host: 'tutor', label: 'Check-in com foto', narration: '+15 pontos, humor feliz.',
          run: function (ctx) { ctx.goToHealth(); ctx.applyCheckInBoost(); } },
      ]),
    },
  };

  /* ── Motor ─────────────────────────────────────────────────── */
  function mount(host, ctx) {
    function getState() {
      var p = readProgress();
      if (!p) return { active: false };
      var scenario = SCENARIOS[p.scenarioKey];
      var step = scenario.steps[p.stepIndex];
      if (step.host !== host) return { active: false };
      return {
        active: true,
        scenarioKey: p.scenarioKey,
        scenarioLabel: scenario.label,
        stepIndex: p.stepIndex,
        total: scenario.steps.length,
        step: step,
        isPicker: !!step.isPicker,
        isFirst: p.stepIndex === 0,
        isLast: p.stepIndex === scenario.steps.length - 1,
      };
    }

    function runCurrent() {
      var p = readProgress();
      if (!p) return;
      var step = SCENARIOS[p.scenarioKey].steps[p.stepIndex];
      if (step.host === host) step.run(ctx);
    }

    function goToIndex(scenarioKey, index) {
      var scenario = SCENARIOS[scenarioKey];
      if (!scenario || index < 0 || index >= scenario.steps.length) return;
      var step = scenario.steps[index];
      // Preserva refs ao mudar de passo dentro do mesmo cenário; trocar de
      // cenário começa com refs limpas.
      var current = readProgress();
      var refs = (current && current.scenarioKey === scenarioKey) ? current.refs : {};
      writeProgress({ scenarioKey: scenarioKey, stepIndex: index, refs: refs });
      if (step.host !== host) {
        window.location.href = step.host === 'vet' ? 'vet-app.html' : 'tutor-app.html';
        return;
      }
      step.run(ctx);
    }

    return {
      start: function (scenarioKey) {
        cleanupDemoArtifacts();
        clearRefs();
        goToIndex(scenarioKey, 0);
      },
      next: function () { var p = readProgress(); if (p) goToIndex(p.scenarioKey, p.stepIndex + 1); },
      prev: function () { var p = readProgress(); if (p) goToIndex(p.scenarioKey, p.stepIndex - 1); },
      skip: function () { var p = readProgress(); if (p) goToIndex(p.scenarioKey, p.stepIndex + 2); },
      restart: function () {
        var p = readProgress();
        if (!p) return;
        cleanupDemoArtifacts();
        clearRefs();
        goToIndex(p.scenarioKey, 0);
      },
      pick: function (scenarioKey) { var p = readProgress(); if (p) goToIndex(scenarioKey, p.stepIndex + 1); },
      exit: function () {
        cleanupDemoArtifacts();
        clearProgress();
      },
      resumeIfPending: function () {
        var p = readProgress();
        if (p && SCENARIOS[p.scenarioKey].steps[p.stepIndex].host === host) runCurrent();
      },
      getState: getState,
    };
  }

  window.PetPulseDemo = {
    SCENARIOS: SCENARIOS,
    readProgress: readProgress,
    writeProgress: writeProgress,
    clearProgress: clearProgress,
    getRefs: getRefs,
    setRefs: setRefs,
    clearRefs: clearRefs,
    cleanupDemoArtifacts: cleanupDemoArtifacts,
    mount: mount,
  };
})();
