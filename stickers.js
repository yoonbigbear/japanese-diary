const page = document.getElementById('sticker-page');
const source = document.getElementById('sticker-source');
const remove = document.getElementById('sticker-remove');
const imagePath = './chiikawa-sticker.png';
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
    button.setAttribute('aria-label', '치이카와 스티커 ' + (index + 1));
    const image = new Image();
    image.src = imagePath;
    image.alt = '';
    image.draggable = false;
    button.append(image);
    place(button, point);
    button.onclick = () => {
      if (!suppressClick) select(index);
    };
    button.onpointerdown = event => startDrag(event, button, index);
    return button;
  }));
  select(selected);
}

function add(point) {
  if (stickers.length >= stickerLimit) return;
  stickers.push(point);
  selected = stickers.length - 1;
  render();
}

function startDrag(event, handle, index = null) {
  if (drag || event.button !== 0 || source.disabled) return;
  suppressClick = false;
  drag = { handle, index, id: event.pointerId, x: event.clientX, y: event.clientY };
  handle.setPointerCapture(event.pointerId);
}

function endDrag(event, commit) {
  if (drag?.id !== event.pointerId) return;
  const { ghost, index } = drag;
  drag = null;
  if (!ghost) return;
  ghost.remove();
  suppressClick = true;
  setTimeout(() => { suppressClick = false; }, 0);
  if (!commit || source.disabled) return;
  const rect = page.getBoundingClientRect();
  const x = (event.clientX - rect.left) / rect.width;
  const y = (event.clientY - rect.top) / rect.height;
  if (x < 0 || x > 1 || y < 0 || y > 1) return;
  const point = {
    x: Math.max(10, Math.min(90, x * 100)),
    y: Math.max(18, Math.min(82, y * 100))
  };
  if (index === null) add(point);
  else {
    stickers[index] = point;
    place(page.children[index], point);
    select(index);
  }
}

source.onpointerdown = event => startDrag(event, source);
source.onclick = () => {
  if (suppressClick) return;
  const offset = stickers.length % 5;
  add({ x: 42 + offset * 5, y: 48 + offset * 3 });
};
remove.onclick = () => {
  if (selected === null) return;
  stickers.splice(selected, 1);
  selected = null;
  render();
  source.focus();
};
document.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) return;
  if (!drag.ghost) {
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return;
    drag.ghost = new Image();
    drag.ghost.src = imagePath;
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
      point.x >= 10 && point.x <= 90 && point.y >= 18 && point.y <= 82
    ).slice(0, stickerLimit) : [];
    selected = null;
    render();
  },
  read() {
    return stickers.map(point => ({ ...point }));
  }
};

