// Send edge-triggered actions to the same handler as the keyboard. Keep held
// directions separate so releasing a finger never releases a physical key.
const bindings = {left:'a', right:'d', jump:' ', slash:'j', parry:'k', dash:'l'};
const passages = {w:'↑ Ascend', s:'↓ Descend', e:'↑ Use lift', chapel:'Enter chapel', leave:'Exit chapel'};

export function bindTouchControls(press) {
  const controls = document.querySelector('#touch-controls');
  const passage = controls.querySelector('.touch-passage');
  const parry = controls.querySelector('[data-control="parry"]');
  const move = controls.querySelector('.touch-move');
  const leftButton = move.querySelector('[data-control="left"]');
  const rightButton = move.querySelector('[data-control="right"]');
  const buttons = controls.querySelectorAll('[data-control]');
  const fingers = new Map();
  let available = '';
  let left = false;
  let right = false;

  function updateButtons() {
    const held = new Set(fingers.values());
    for (const button of buttons) {
      button.classList.toggle('pressed', held.has(button));
    }
    left = held.has(leftButton);
    right = held.has(rightButton);
  }

  function activate(button, id) {
    fingers.set(id, button);
    updateButtons();
    if (button) press(button === passage ? (available==='chapel'||available==='leave' ? 'e' : available) : bindings[button.dataset.control]);
  }

  controls.addEventListener('pointerdown', event => {
    const button = event.target.closest('[data-control]');
    if (!button || event.button !== 0) return;
    event.preventDefault();
    controls.setPointerCapture(event.pointerId);
    activate(button, event.pointerId);
  });

  // Slide between arrows without lifting the movement thumb. The second
  // thumb can jump, dash or strike independently of this pointer capture.
  controls.addEventListener('pointermove', event => {
    const previous = fingers.get(event.pointerId);
    if (!fingers.has(event.pointerId) || (previous && !['left','right'].includes(previous.dataset.control))) return;
    const {left, right, top, bottom} = move.getBoundingClientRect();
    const inside = event.clientY >= top-18 && event.clientY <= bottom+18 &&
      event.clientX >= left-18 && event.clientX <= right+18;
    const button = inside ? (event.clientX < (left+right)/2 ? leftButton : rightButton) : null;
    if (button !== previous) activate(button, event.pointerId);
  });

  function release(event) {
    if (fingers.delete(event.pointerId)) updateButtons();
  }
  for (const name of ['pointerup','pointercancel','lostpointercapture']) controls.addEventListener(name, release);
  controls.addEventListener('contextmenu', event => event.preventDefault());
  controls.querySelector('.touch-map').addEventListener('click', () => press('m'));

  return {
    get left() { return left; },
    get right() { return right; },
    reset() {
      fingers.clear();
      updateButtons();
    },
    show(visible, route, recovering=false) {
      parry.classList.toggle('recovering',recovering);
      if (controls.hidden !== !visible) controls.hidden = !visible;
      if (available === route) return;
      available = route;
      passage.hidden = !route;
      passage.textContent = passages[route] || '';
    }
  };
}
