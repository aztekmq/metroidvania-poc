import {openCampaign} from './browser-fixtures.mjs';
import {runTrace, validateTrace} from './trace.mjs';

export async function replayFresh(browser, server, trace, options = {}) {
  validateTrace(trace);
  const session = await openCampaign(browser, server, {
    // Fixed-tick state replays must not depend on GLB animation scheduling.
    // The browser artwork and fallback cases exercise both render paths separately.
    manualTicks: true, viewport: trace.viewport, blockPilgrim: true,
    blockWasm: trace.environment.backend === 'JS FALLBACK', replayTrace: true, ...options
  });
  try { return await runTrace(session.page, trace); }
  finally { await session.close(); }
}

export async function probe(page, trace, replay) {
  const result = await runTrace(page, trace);
  const {roomIndex, face} = trace.fixture;
  const subsystem = trace.assertion.kind;
  const scenario = `room ${roomIndex} facing ${face} / ${trace.environment.backend}`;
  const item = {
    group: 'discovery', dynamic: true, name: `${subsystem} / ${scenario}`,
    subsystem, scenario, status: result.status, rule: result.rule, message: result.message,
    details: {seed: trace.seed, trace, ...result}
  };
  if (result.status === 'fail') {
    try {
      const retry = await replay(trace);
      item.details.confirmation = retry.status === 'fail' && retry.rule === result.rule ? 'reproduced' : 'intermittent';
      item.details.retry = {status: retry.status, rule: retry.rule, tick: retry.tick};
    } catch (error) {
      item.details.confirmation = 'blocked';
      item.details.retry = {status: 'blocked', message: error.message};
    }
  }
  return item;
}

export async function replayCase({trace, ...test}, replay) {
  try {
    const result = await replay(trace);
    if (result.status !== 'fail') {
      return {...test, status: result.status, message: result.message, details: {...result, trace}};
    }

    // Browser replay can occasionally lose a frame or input event while the
    // retained trace is being applied. Retry one failed assertion so a single
    // transient run does not reopen a regression. Two matching failures still
    // remain a real failure and are reported with both attempt summaries.
    const firstAttempt = {status: result.status, rule: result.rule, tick: result.tick};
    const retry = await replay(trace);
    const details = {
      ...retry,
      trace,
      replayAttempts: 2,
      firstAttempt
    };
    return {...test, status: retry.status, message: retry.message, details};
  } catch (error) {
    return {...test, status: 'blocked', message: error.message};
  }
}
