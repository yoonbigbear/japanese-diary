const page = document.getElementById('sticker-page');
const sources = [...document.querySelectorAll('[data-sticker]')];
const remove = document.getElementById('sticker-remove');
const variants = new Map(sources.map(button => [
  button.dataset.sticker, { image: button.querySelector('img').getAttribute('src'), label: button.dataset.label }
]));
const stickerLimit = 24;

let stickers = [];
let selected = null;
let drag = null;
let suppressClick = false;

function select(index) {
  selected = index;
  remove.hidden = index === null;
  [...page.children].forEach((button, i) => {
    button.setAttribute('aria-pressed', i === selected);
  });
}

function place(button, point) {
  button.style.left = point.x + '%';
  button.style.top = point.y + '%';
}

function render() {
  page.replaceChildren(...stickers.map((point, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'placed-sticker';
    const variant = variants.get(point.kind);
    button.setAttribute('aria-label', variant.label + ' 스티커 ' + (index + 1));
    const image = new Image();
    image.src = variant.image;
    image.alt = '';
    image.draggable = false;
    button.append(image);
    place(button, point);
    button.onclick = () => {
      if (!suppressClick) select(index);
    };
    button.onpointerdown = event => startDrag(event, button, point.kind, index);
    return button;
  }));
  select(selected);
}

function add(kind, point) {
  if (stickers.length >= stickerLimit) return;
  stickers.push({ ...point, kind });
  selected = stickers.length - 1;
  render();
}

function startDrag(event, handle, kind, index = null) {
  if (drag || event.button !== 0 || sources[0].disabled) return;
  suppressClick = false;
  drag = { kind, index, id: event.pointerId, x: event.clientX, y: event.clientY };
  handle.setPointerCapture(event.pointerId);
}

function endDrag(event, commit) {
  if (drag?.id !== event.pointerId) return;
  const { ghost, index, kind } = drag;
  drag = null;
  if (!ghost) return;
  ghost.remove();
  suppressClick = true;
  setTimeout(() => { suppressClick = false; }, 0);
  if (!commit || sources[0].disabled) return;
  const rect = page.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width;
  const y = (event.clientY - rect.top) / rect.height;
  if (x < 0 || x > 1 || y < 0 || y > 1) return;
  const marginX = Math.min(50, 28 / rect.width * 100);
  const marginY = Math.min(50, 28 / rect.height * 100);
  const point = {
    x: Math.max(marginX, Math.min(100 - marginX, x * 100)),
    y: Math.max(marginY, Math.min(100 - marginY, y * 100))
  };
  if (index === null) add(kind, point);
  else {
    stickers[index] = { ...point, kind };
    place(page.children[index], point);
    select(index);
  }
}

for (const source of sources) {
  const kind = source.dataset.sticker;
  source.onpointerdown = event => startDrag(event, source, kind);
  source.onclick = () => {
    if (suppressClick) return;
    const offset = stickers.length % 4;
    add(kind, { x: 83 - offset * 11, y: 7 });
  };
}
remove.onclick = () => {
  if (selected === null) return;
  stickers.splice(selected, 1);
  selected = null;
  render();
  sources[0].focus();
};
document.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) return;
  if (!drag.ghost) {
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return;
    drag.ghost = new Image();
    drag.ghost.src = variants.get(drag.kind).image;
    drag.ghost.alt = '';
    drag.ghost.className = 'sticker-drag-preview';
    document.body.append(drag.ghost);
  }
  drag.ghost.style.left = event.clientX + 'px';
  drag.ghost.style.top = event.clientY + 'px';
});
document.addEventListener('pointerup', event => endDrag(event, true));
document.addEventListener('pointercancel', event => endDrag(event, false));

export const stickerEditor = {
  load(saved) {
    stickers = Array.isArray(saved) ? saved.filter(point =>
      point && Number.isFinite(point.x) && Number.isFinite(point.y) &&
      point.x >= 0 && point.x <= 100 && point.y >= 0 && point.y <= 100
    ).slice(0, stickerLimit).map(point => ({
      x: point.x, y: point.y, kind: variants.has(point.kind) ? point.kind : 'chiikawa'
    })) : [];
    selected = null;
    render();
  },
  read() {
    return stickers.map(point => ({ ...point }));
  }
};
