const Relics = (() => {
  const masks = ['primary', 'secondary', 'tertiary'];
  const sources = new Map(), tiles = new Map();
  let size = 0;

  function picture(src) {
    const img = new Image();
    img.src = src;
    return img.decode().then(() => img);
  }

  async function decode(key) {
    const probe = document.createElement('i');
    probe.className = key;
    document.body.append(probe);
    const uri = getComputedStyle(probe).getPropertyValue('--img').split('base64,')[1].split(/["')]/)[0];
    probe.remove();
    const raw = atob(uri);
    const root = new DOMParser().parseFromString(raw, 'image/svg+xml').documentElement;
    const parts = [];
    const defs = root.querySelector('defs').outerHTML;
    const save = (id, body) => {
      if (!body) return;
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256">${defs}${body}</svg>`;
      parts.push(picture('data:image/svg+xml,' + encodeURIComponent(svg)).then(img => [id, img]));
    };
    const moving = masks.map(id => `.${id}`).join(',');
    function split(group) {
      const layers = [];
      function append(id, el) {
        const last = layers[layers.length - 1];
        if (id === 'base' && last && last[0] === id) last[1].push(el);
        else layers.push([id, [el]]);
      }
      for (const el of group.children) {
        if (el.localName === 'defs') continue;
        const id = masks.find(name => el.classList.contains(name));
        if (!id && el.querySelector(moving)) {
          for (const [layer, nodes] of split(el)) {
            const wrapper = el.cloneNode(false);
            wrapper.append(...nodes);
            append(layer, wrapper);
          }
        } else append(id || 'base', el.cloneNode(true));
      }
      return layers;
    }
    for (const [id, nodes] of split(root)) save(id, nodes.map(el => el.outerHTML).join(''));
    sources.set(key, await Promise.all(parts));
  }

  function tile(name, width) {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = width;
    canvas.className = name;
    return canvas;
  }

  function bake(key, width) {
    const face = tile('face', width), trail = tile('trail', width);
    const ink = face.getContext('2d'), blur = trail.getContext('2d');
    const parts = sources.get(key).map(([id, img]) => {
      const layer = tile(id, width);
      layer.getContext('2d').drawImage(img, 0, 0, width, width);
      ink.drawImage(layer, 0, 0);
      return layer;
    });
    blur.globalCompositeOperation = 'lighter';
    for (let n = -6; n <= 6; n++) {
      blur.globalAlpha = (7 - Math.abs(n)) / 49;
      blur.drawImage(face, 0, n * width * .032);
    }
    tiles.set(key, { parts, face, trail });
  }

  function apply(el, key, mode) {
    const set = tiles.get(key);
    if (!set) return;
    const layers = mode ? [set[mode]] : set.parts;
    const existing = el.children;
    const count = layers.length;
    while (existing.length > count) el.lastElementChild.remove();
    for (let i = 0; i < count; i++) {
      const part = layers[i];
      let copy = existing[i];
      if (!copy || copy.tagName !== 'CANVAS') {
        copy = tile(part.className, part.width);
        if (existing[i]) existing[i].replaceWith(copy);
        else el.append(copy);
      } else {
        if (copy.className !== part.className) copy.className = part.className;
        if (copy.width !== part.width || copy.height !== part.width) {
          copy.width = copy.height = part.width;
        }
      }
      const ink = copy.getContext('2d');
      ink.clearRect(0, 0, copy.width, copy.height);
      ink.drawImage(part, 0, 0);
    }
    el.classList.add('painted');
  }

  function refresh() {
    const glyph = document.querySelector('#grid .cell .glyph');
    if (!glyph || sources.size !== 6) return;
    const box = getComputedStyle(glyph);
    const next = Math.ceil(Math.min(parseFloat(box.width), parseFloat(box.height)) * (devicePixelRatio || 1));
    if (!next || size === next) return;
    size = next;
    for (const key of sources.keys()) bake(key, size);
    for (const cell of document.querySelectorAll('#grid .cell')) apply(cell.firstElementChild, cell.dataset.relic);
  }

  Promise.all([...'KSOCET'].map(decode)).then(refresh).catch(() => tiles.clear());
  new ResizeObserver(refresh).observe(document.getElementById('grid'));
  return { apply, refresh };
})();
