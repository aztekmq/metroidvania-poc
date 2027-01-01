export const jsFallback = {
  backend: 'JS FALLBACK',
  stepHorizontal(velocity, input, dt, maxSpeed) {
    const target = input * maxSpeed;
    const response = Math.min(1, dt * 14);
    return velocity + (target - velocity) * response;
  },
  stepVertical(velocity, gravity, dt) { return velocity + gravity * dt; },
  canHit(distance, facing, range) { return Math.abs(distance) <= range && Math.sign(distance) === facing; }
};

export async function loadVantaCore() {
  try {
    const module = await import('./echoes_core.js');
    const factory = module.default || module;
    const wasm = await factory();
    return {
      backend: 'C++ WASM',
      stepHorizontal: (velocity, input, dt, maxSpeed) => wasm._vanta_step_horizontal(velocity, input, dt, maxSpeed),
      stepVertical: (velocity, gravity, dt) => wasm._vanta_step_vertical(velocity, gravity, dt),
      canHit: (distance, facing, range) => Boolean(wasm._vanta_attack_hits(distance, facing, range))
    };
  } catch (error) {
    console.info('Echoes WASM core unavailable; using deterministic JS fallback.', error);
    return jsFallback;
  }
}
