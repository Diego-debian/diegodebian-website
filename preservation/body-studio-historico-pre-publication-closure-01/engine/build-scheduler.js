/* BODY-PERF-02 — Planificador de reconstrucciones.
 * Una reconstrucción activa, como máximo una pendiente (la revisión más reciente) y descarte de obsoletas. */
(function (root) {
  'use strict';

  function createBuildScheduler({ workerUrl, getJob, onResult, onError, onFatal, onStatus, onAnalysis, debounceMs = 180 }) {
    let worker = null, revision = 0, inFlight = null, pending = null, timer = null, dead = false;
    let idleWaiters = [];
    const stats = { requested: 0, started: 0, applied: 0, discarded: 0, failed: 0, lastWorkerMs: null, lastRoundTripMs: null, engine: null };

    const busy = () => Boolean(inFlight || pending);
    const settle = () => {
      onStatus?.(busy());
      if (busy()) return;
      const waiters = idleWaiters; idleWaiters = [];
      waiters.forEach(resolve => resolve());
    };
    const fatal = message => {
      if (dead) return;
      dead = true;
      clearTimeout(timer);
      worker?.terminate();
      inFlight = pending = null;
      onFatal(message);
      settle();
    };

    const flush = () => {
      clearTimeout(timer); timer = null;
      if (dead || inFlight || !pending) return;
      inFlight = { ...pending, ...getJob(), startedAt: performance.now() };
      pending = null;
      stats.started++;
      worker.postMessage({ id: inFlight.revision, stateJSON: inFlight.stateJSON, closureReport: inFlight.closureReport });
    };

    worker = new Worker(workerUrl);
    worker.onerror = e => fatal(e.message || 'error del Worker');
    worker.onmessage = ({ data }) => {
      if (data.type === 'ready') return;
      if (data.type === 'init-error') return fatal(data.message);
      if (data.type === 'legibility') return onAnalysis?.(data);
      const job = inFlight;
      if (!job || data.id !== job.revision) return;
      inFlight = null;
      stats.lastWorkerMs = data.workerMs ?? null;
      stats.lastRoundTripMs = performance.now() - job.startedAt;
      if (data.engine) stats.engine = data.engine;
      if (data.timings) stats.timings = data.timings;
      if (job.revision !== revision) {
        // Resultado obsoleto: hubo ediciones posteriores. No se aplica.
        stats.discarded++;
        if (pending) pending.history = pending.history || job.history;
      } else {
        try {
          if (data.type === 'result') { stats.applied++; onResult(data.payload, job); }
          else { stats.failed++; onError(data.error, job); }
        } catch (err) { console.error('Error al aplicar la reconstrucción:', err); }
      }
      if (pending && !timer) flush();
      settle();
    };

    return {
      request({ key, history, delay = debounceMs }) {
        if (dead) return;
        const current = pending || (inFlight && inFlight.revision === revision ? inFlight : null);
        if (current && current.key === key) { current.history = current.history || history; return; }
        stats.requested++;
        pending = { revision: ++revision, key, history: history || Boolean(pending?.history) };
        if (inFlight) worker.postMessage({ obsolete: revision });
        clearTimeout(timer);
        timer = setTimeout(flush, delay);
        onStatus?.(true);
      },
      // Invalida todo lo pendiente (p. ej. Escape o volver a la geometría ya construida).
      cancel() {
        if (!busy()) return;
        revision++;
        if (inFlight) worker.postMessage({ obsolete: revision });
        pending = null;
        clearTimeout(timer); timer = null;
        settle();
      },
      // Un cálculo ya invalidado no cuenta como trabajo pendiente para exportar.
      busy: () => Boolean(pending || (inFlight && inFlight.revision === revision)),
      whenIdle: () => busy() ? new Promise(resolve => idleWaiters.push(resolve)) : Promise.resolve(),
      stats: () => ({ ...stats, revision, busy: busy() }),
      isDead: () => dead
    };
  }

  root.createBuildScheduler = createBuildScheduler;
})(window);
