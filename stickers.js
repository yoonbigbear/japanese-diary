const page = document.getElementById('sticker-page');
const picker = document.getElementById('sticker-character');
const palette = document.getElementById('sticker-palette');
const remove = document.getElementById('sticker-remove');
const characters = [
  ['chiikawa', '치이카와'],
  ['hachiware', '하치와레'],
  ['usagi', '우사기'],
  ['momonga', '모몽가'],
  ['kurimanju', '쿠리만쥬']
];
const moods = [
  ['happy', '기쁨'], ['sad', '슬픔'], ['angry', '화남'],
  ['surprised', '놀람'], ['sleepy', '졸림']
];
const variants = new Map();
for (const [character, name] of characters) {
  picker.add(new Option(name, character));
  for (const [index, [mood, label]] of moods.entries()) {
    variants.set(character + '-' + mood, {
      image: './' + character + '-moods.png', label: name + ' · ' + label, index
    });
  }
}
for (const [id, label] of characters.slice(0, 3)) {
  variants.set(id, { image: './' + id + '-sticker.png', label });
}

function artwork(kind) {
  const { image, index } = variants.get(kind);
  const art = document.createElement('span');
  art.className = 'sticker-art';
  art.setAttribute('aria-hidden', 'true');
  art.style.backgroundImage = 'url("' + image + '")';
  if (index !== undefined) {
    art.style.backgroundSize = '300% 200%';
    art.style.backgroundPosition = (index % 3 * 50) + '% ' + (Math.floor(index / 3) * 100) + '%';
  }
  return art;
}

function renderPalette() {
  palette.replaceChildren(...moods.map(([mood, label]) => {
    const kind = picker.value + '-' + mood;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'sticker-source';
    button.setAttribute('aria-label', variants.get(kind).label + ' 스티커 추가');
    button.append(artwork(kind), label);
    button.onpointerdown = event => startDrag(event, button, kind);
    button.onclick = () => {
      if (suppressClick || picker.disabled) return;
      const offset = stickers.length % 4;
      add(kind, { x: 83 - offset * 11, y: 7 });
    };
    return button;
  }));
}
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

function placedArtwork(kind) {
  const art = artwork(kind);
  art.dataset.motion = kind.split('-')[1] ?? 'happy';
  return art;
}

function render() {
  page.replaceChildren(...stickers.map((point, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'placed-sticker';
    const variant = variants.get(point.kind);
    button.setAttribute('aria-label', variant.label + ' 스티커 ' + (index + 1));
    button.append(placedArtwork(point.kind));
    place(button, point);
    button.onclick = () => {
      if (suppressClick) return;
      select(index);
      button.replaceChildren(placedArtwork(point.kind));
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
  if (drag || event.button !== 0 || picker.disabled) return;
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
  if (!commit || picker.disabled) return;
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

picker.onchange = renderPalette;
renderPalette();
remove.onclick = () => {
  if (selected === null) return;
  stickers.splice(selected, 1);
  selected = null;
  render();
  picker.focus();
};
document.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) return;
  if (!drag.ghost) {
    if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return;
    drag.ghost = artwork(drag.kind);
    drag.ghost.classList.add('sticker-drag-preview');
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
