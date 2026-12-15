const page = document.getElementById('sticker-page');
const picker = document.getElementById('sticker-character');
const palette = document.getElementById('sticker-palette');
const remove = document.getElementById('sticker-remove');
const characters = [
  ['chiikawa', '치이카와', './chiikawa-moods.png'],
  ['hachiware', '하치와레', './hachiware-moods.png'],
  ['usagi', '우사기', './usagi-moods.png'],
  ['momonga', '모몽가', './momonga-moods.png'],
  ['kurimanju', '쿠리만쥬', './kurimanju-moods.png'],
  ['shisa', '시사', './shisa-moods.png'],
  ['rakko', '랏코', './rakko-moods.png?v=stickers-v5'],
  ['kani', '카니', './kani-moods.png']
];
const moods = [
  ['happy', '기쁨'], ['sad', '슬픔'], ['angry', '화남'],
  ['surprised', '놀람'], ['sleepy', '졸림']
];
const decoPacks = [
  ['deco-daily', '일상 · 음식', './deco-daily.png', [
    ['coffee', '커피', 'float'], ['ramen', '라멘', 'float'], ['cake', '케이크', 'pop'],
    ['onigiri', '주먹밥', 'pop'], ['beer', '맥주', 'sway'], ['dango', '당고', 'sway']
  ]],
  ['deco-weather', '날씨 · 계절', './deco-weather.png', [
    ['sun', '맑음', 'twinkle'], ['cloud', '흐림', 'float'], ['rain', '비', 'sway'],
    ['moon', '밤', 'twinkle'], ['sakura', '벚꽃', 'sway'], ['snow', '눈', 'float']
  ]],
  ['deco-vibe', '감성 · 포인트', './deco-vibe.png', [
    ['heart', '하트', 'pulse'], ['star', '별', 'twinkle'], ['sparkle', '반짝', 'twinkle'],
    ['ribbon', '리본', 'sway'], ['music', '음표', 'pop'], ['clover', '클로버', 'sway']
  ]]
];

const variants = new Map();
const paletteGroups = new Map();

const characterGroup = document.createElement('optgroup');
characterGroup.label = '캐릭터';
for (const [character, name, image] of characters) {
  characterGroup.append(new Option(name, character));
  const items = [];
  for (const [index, [mood, label]] of moods.entries()) {
    const kind = character + '-' + mood;
    variants.set(kind, { image, label: name + ' · ' + label, index, motion: mood });
    items.push([kind, label]);
  }
  paletteGroups.set(character, items);
}
for (const [id, label] of characters.slice(0, 3)) {
  variants.set(id, { image: './' + id + '-sticker.png', label, motion: 'happy' });
}

const decoGroup = document.createElement('optgroup');
decoGroup.label = '꾸미기 스티커';
for (const [packId, packName, image, entries] of decoPacks) {
  decoGroup.append(new Option(packName, packId));
  const items = [];
  for (const [index, [itemId, label, motion]] of entries.entries()) {
    const kind = packId + '-' + itemId;
    variants.set(kind, { image, label: packName + ' · ' + label, index, motion });
    items.push([kind, label]);
  }
  paletteGroups.set(packId, items);
}

picker.append(characterGroup, decoGroup);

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
  const items = paletteGroups.get(picker.value) ?? [];
  palette.replaceChildren(...items.map(([kind, label]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'sticker-source';
    button.setAttribute('aria-label', variants.get(kind).label + ' 스티커 추가');
    button.append(artwork(kind), label);
    button.ondragstart = () => false;
    button.onpointerdown = event => startDrag(event, button, kind);
    button.onclick = () => {
      if (suppressClick || picker.disabled) return;
      const offset = stickers.length % 4;
      add(kind, { x: 83 - offset * 11, y: 7 });
    };
    return button;
  }));
}
const stickerLimit = 36;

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
  art.dataset.motion = variants.get(kind)?.motion ?? 'happy';
  return art;
}

function clampPoint(clientX, clientY, rect) {
  if (!rect.width || !rect.height) return { x: 50, y: 50, inside: false };
  const rawX = (clientX - rect.left) / rect.width;
  const rawY = (clientY - rect.top) / rect.height;
  const inside = rawX >= 0 && rawX <= 1 && rawY >= 0 && rawY <= 1;
  const marginX = Math.min(50, 28 / rect.width * 100);
  const marginY = Math.min(50, 28 / rect.height * 100);
  return {
    x: Math.max(marginX, Math.min(100 - marginX, rawX * 100)),
    y: Math.max(marginY, Math.min(100 - marginY, rawY * 100)),
    inside
  };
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
    button.ondragstart = () => false;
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
  let offsetX = 0;
  let offsetY = 0;
  let originalPoint = null;
  let currentPoint = null;
  if (index !== null) {
    const rect = handle.getBoundingClientRect();
    offsetX = event.clientX - (rect.left + rect.width / 2);
    offsetY = event.clientY - (rect.top + rect.height / 2);
    originalPoint = { x: stickers[index].x, y: stickers[index].y };
    currentPoint = { ...originalPoint };
  }
  drag = {
    kind, index, handle,
    id: event.pointerId,
    startX: event.clientX, startY: event.clientY,
    offsetX, offsetY, originalPoint, currentPoint,
    started: false, ghost: null
  };
  try {
    handle.setPointerCapture(event.pointerId);
  } catch {
    // Ignore pointer capture errors on synthetic or unsupported events.
  }
}

function endDrag(event, commit) {
  if (drag?.id !== event.pointerId) return;
  const active = drag;
  drag = null;
  document.body.classList.remove('sticker-dragging');
  page.classList.remove('is-drop-active');
  try {
    if (active.handle.hasPointerCapture?.(event.pointerId)) {
      active.handle.releasePointerCapture(event.pointerId);
    }
  } catch {
    // Ignore release errors.
  }
  if (!active.started) return;
  suppressClick = true;
  setTimeout(() => { suppressClick = false; }, 0);

  if (active.index !== null) {
    active.handle.classList.remove('is-dragging');
    if (commit && !picker.disabled) {
      stickers[active.index] = { ...stickers[active.index], ...active.currentPoint };
      select(active.index);
    } else {
      place(active.handle, active.originalPoint);
    }
    return;
  }

  active.ghost?.remove();
  if (!commit || picker.disabled) return;
  const pt = clampPoint(event.clientX, event.clientY, page.getBoundingClientRect());
  if (pt.inside) add(active.kind, { x: pt.x, y: pt.y });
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
document.addEventListener('pointerdown', event => {
  if (selected === null || drag) return;
  if (event.target.closest?.('.placed-sticker, #sticker-remove')) return;
  select(null);
});
document.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) return;
  if (!drag.started) {
    if (Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY) < 4) return;
    drag.started = true;
    document.body.classList.add('sticker-dragging');
    if (drag.index !== null) {
      drag.handle.classList.add('is-dragging');
      select(drag.index);
    } else {
      const rect = page.getBoundingClientRect();
      drag.ghost = artwork(drag.kind);
      drag.ghost.classList.add('sticker-drag-preview');
      drag.ghost.style.width = Math.max(41.6, Math.min(56, rect.width * 0.09)) + 'px';
      document.body.append(drag.ghost);
      page.classList.add('is-drop-active');
    }
  }
  const rect = page.getBoundingClientRect();
  if (drag.index !== null) {
    const pt = clampPoint(event.clientX - drag.offsetX, event.clientY - drag.offsetY, rect);
    drag.currentPoint = { x: pt.x, y: pt.y };
    place(drag.handle, drag.currentPoint);
  } else if (drag.ghost) {
    drag.ghost.style.left = event.clientX + 'px';
    drag.ghost.style.top = event.clientY + 'px';
    const pt = clampPoint(event.clientX, event.clientY, rect);
    drag.ghost.classList.toggle('is-outside', !pt.inside);
  }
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
