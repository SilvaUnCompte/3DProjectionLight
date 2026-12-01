import { NumberController } from 'lil-gui';

/**
 * Adds up/down arrow buttons next to every number field of `gui`.
 * @param {import('lil-gui').GUI} gui
 * @param {Record<string, number>} steps Arrow step per parameter name (falls back to the field's own step).
 */
export function addSteppers(gui, steps) {
  for (const controller of gui.controllersRecursive()) {
    if (!(controller instanceof NumberController)) continue;
    const step = steps[controller.property] ?? controller._step;
    const box = Object.assign(document.createElement('div'), { className: 'stepper' });
    for (const [label, direction] of [['▲', 1], ['▼', -1]]) {
      const button = Object.assign(document.createElement('button'), { type: 'button', textContent: label, title: `${direction > 0 ? '+' : '−'}${step}` });
      button.addEventListener('click', () => nudge(controller, direction * step));
      box.appendChild(button);
    }
    controller.$widget.appendChild(box);
  }
}

function nudge(controller, delta) {
  // toFixed avoids floating point drift such as 0.30000000000000004.
  const value = Number((controller.getValue() + delta).toFixed(6));
  controller.setValue(Math.min(controller._max ?? Infinity, Math.max(controller._min ?? -Infinity, value)));
  controller._callOnFinishChange();
}
