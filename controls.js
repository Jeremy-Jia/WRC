import { clamp } from './stages.js';

const names = { left: '左转', right: '右转', hand: '手刹', brake: '制动', gas: '油门' };
const proportions = {
  left: [1, .99], right: [1, .99], hand: [.76, .65], brake: [.94, 1.02], gas: [1.13, 1.16],
};

function measure(field) {
  const w = field.clientWidth;
  const h = field.clientHeight;
  if (!w || !h) return null;
  const reservedW = clamp(innerWidth * .21, 100, 206) + 20;
  const reservedH = Math.min(h, clamp(innerHeight * .10, 44, 83) + 48);
  const reserved = { x: (w - reservedW) / 2, y: h - reservedH, w: reservedW, h: reservedH };
  const laneWidth = (w - reservedW) / 2;
  const unit = clamp(Math.min((laneWidth - 12) / 2.09, h / 2.09), 50, 104);
  return { w, h, unit, reserved };
}

function size(action, unit, percent) {
  const [width, height] = proportions[action];
  return { w: Math.max(52, width * unit * percent / 100), h: Math.max(52, height * unit * percent / 100) };
}

function defaults(dim) {
  const rects = Object.fromEntries(Object.keys(names).map(action => [action, size(action, dim.unit, 100)]));
  const { left, right, gas, brake, hand } = rects;
  const gap = 16;
  left.x = 0;
  right.x = left.w + gap;
  gas.x = dim.w - gas.w;
  brake.x = gas.x - gap - brake.w;
  hand.x = brake.x + (brake.w - hand.w) / 2;
  for (const rect of Object.values(rects)) rect.y = dim.h - rect.h;
  hand.y -= brake.h + gap;
  return rects;
}

function position(rect, dim, x, y) {
  return { ...rect, x: clamp(x, 0, Math.max(0, dim.w - rect.w)), y: clamp(y, 0, Math.max(0, dim.h - rect.h)) };
}

function intersects(a, b, gap) {
  return a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;
}

function fits(action, rect, rects, dim) {
  return !intersects(rect, dim.reserved, 2) && Object.entries(rects).every(([other, bounds]) => other === action || !intersects(rect, bounds, 5));
}

function arrange(dim, layout) {
  const fallback = defaults(dim);
  const rects = {};
  for (const action of Object.keys(names)) {
    const saved = layout[action];
    if (!saved || ![saved.x, saved.y, saved.percent].every(Number.isFinite)) {
      rects[action] = fallback[action];
      continue;
    }
    const rect = size(action, dim.unit, clamp(saved.percent, 85, 140));
    rects[action] = position(rect, dim, saved.x * (dim.w - rect.w), saved.y * (dim.h - rect.h));
  }
  const valid = Object.entries(rects).every(([action, rect]) => fits(action, rect, rects, dim));
  return { rects: valid ? rects : fallback, fallback: !valid };
}

function applyRect(element, { x, y, w, h }) {
  Object.assign(element.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
}

export function setupTouchLayout({ raceField, editor, editField, backdrop, reserved, slider, label, value, message, cancel, reset, save, persist, initial }) {
  let saved = initial && typeof initial === 'object' ? initial : {};
  let draft = {};
  let selection = 'gas';
  let drag = null;
  let onClose;
  const raceButtons = Array.from(raceField.querySelectorAll('[data-drive]'));
  const pads = Object.fromEntries(raceButtons.map(button => {
    const action = button.dataset.drive;
    const preview = button.cloneNode(true);
    preview.removeAttribute('data-drive');
    preview.dataset.editDrive = action;
    editField.append(preview);
    return [action, preview];
  }));

  function renderRace() {
    const dim = measure(raceField);
    if (!dim) return;
    const { rects } = arrange(dim, saved);
    for (const button of raceButtons) applyRect(button, rects[button.dataset.drive]);
  }

  function renderEditor() {
    const dim = measure(editField);
    if (!dim) return;
    const { rects, fallback } = arrange(dim, draft);
    applyRect(reserved, dim.reserved);
    for (const [action, pad] of Object.entries(pads)) {
      applyRect(pad, rects[action]);
      pad.setAttribute('aria-pressed', String(action === selection));
    }
    const percent = fallback ? 100 : draft[selection]?.percent ?? 100;
    label.textContent = `${names[selection]}大小`;
    value.textContent = `${percent}%`;
    slider.value = percent;
    slider.setAttribute('aria-valuetext', `${percent}%`);
  }

  function change(action, transform) {
    const dim = measure(editField);
    if (!dim) return;
    const { rects, fallback } = arrange(dim, draft);
    const current = rects[action];
    const percent = fallback ? 100 : draft[action]?.percent ?? 100;
    const next = transform(dim, current, percent);
    if (fits(action, next.rect, rects, dim)) {
      draft = {
        ...(fallback ? {} : draft),
        [action]: {
          x: next.rect.x / Math.max(1, dim.w - next.rect.w),
          y: next.rect.y / Math.max(1, dim.h - next.rect.h),
          percent: next.percent,
        },
      };
      message.textContent = '';
    } else {
      message.textContent = '空间不足，先拖开相邻按键。';
    }
    renderEditor();
  }

  function select(action) {
    selection = action;
    message.textContent = '';
    renderEditor();
  }

  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  for (const [action, pad] of Object.entries(pads)) {
    pad.addEventListener('pointerdown', event => {
      if (drag || event.button !== 0) return;
      event.preventDefault();
      select(action);
      pad.setPointerCapture(event.pointerId);
      const bounds = pad.getBoundingClientRect();
      drag = { id: event.pointerId, x: event.clientX - bounds.left, y: event.clientY - bounds.top };
    });
    pad.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      const field = editField.getBoundingClientRect();
      change(action, (dim, current, percent) => ({
        rect: position(current, dim, event.clientX - field.left - drag.x, event.clientY - field.top - drag.y), percent,
      }));
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
      pad.addEventListener(type, event => { if (drag?.id === event.pointerId) drag = null; });
    }
    pad.addEventListener('click', () => select(action));
    pad.addEventListener('keydown', event => {
      const step = arrows[event.code];
      if (!step) return;
      event.preventDefault();
      selection = action;
      change(action, (dim, current, percent) => ({
        rect: position(current, dim, current.x + step[0] * 8, current.y + step[1] * 8), percent,
      }));
    });
  }

  slider.oninput = () => {
    const percent = Number(slider.value);
    change(selection, (dim, current) => {
      const rect = size(selection, dim.unit, percent);
      return { rect: position(rect, dim, current.x + (current.w - rect.w) / 2, current.y + (current.h - rect.h) / 2), percent };
    });
  };

  function close(keep) {
    if (keep) { saved = draft; persist(saved); }
    drag = null;
    editor.hidden = true;
    renderRace();
    onClose?.();
  }

  cancel.onclick = () => close(false);
  save.onclick = () => close(true);
  reset.onclick = () => { draft = {}; select('gas'); };
  for (const field of [raceField, editField]) field.addEventListener('contextmenu', event => event.preventDefault());
  const observer = new ResizeObserver(() => { renderRace(); renderEditor(); });
  observer.observe(raceField);
  observer.observe(editField);

  return {
    open(image, done) {
      draft = { ...saved };
      onClose = done;
      backdrop.style.backgroundImage = `url('${image}')`;
      editor.hidden = false;
      select('gas');
      cancel.focus({ preventScroll: true });
    },
    close: () => close(false),
    renderRace,
    buttonAt(x, y) {
      return document.elementFromPoint(x, y)?.closest('[data-drive]');
    },
  };
}
