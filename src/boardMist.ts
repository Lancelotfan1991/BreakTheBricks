// 舞台特效：消费可见的雾遮罩，不接管点击、数字、散雾条件或存档。
function mistPath(cells: readonly boolean[], cols: number) {
  let path = '';
  for (let i = 0; i < cells.length;) {
    if (!cells[i]) { i++; continue; }
    const x = i % cols, y = Math.floor(i / cols);
    let width = 1;
    while (x + width < cols && cells[i + width]) width++;
    path += `M${x} ${y}h${width}v1H${x}Z`;
    i += width;
  }
  return path;
}

export function createBoardMist(board: HTMLElement, cols: number, rows: number) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'board-mist');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('viewBox', `0 0 ${cols} ${rows}`);
  const padded = `x="-2" y="-2" width="${cols + 4}" height="${rows + 4}"`;
  const texture = (id: string, frequency: string, seed: number) => `
    <filter id="${id}" ${padded} filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
      <feTurbulence type="fractalNoise" baseFrequency="${frequency}" numOctaves="4" seed="${seed}"/>
      <feColorMatrix type="matrix" values="0 0 0 0 .83  0 0 0 0 .9  0 0 0 0 .94  2.7 0 0 0 -1.03"/>
    </filter>`;
  svg.innerHTML = `
    <defs>
      <filter id="board-mist-edge" ${padded} filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
        <feTurbulence type="fractalNoise" baseFrequency=".86" numOctaves="2" seed="17" result="ripples"/>
        <feDisplacementMap in="SourceGraphic" in2="ripples" scale=".75" xChannelSelector="R" yChannelSelector="G"/>
        <feGaussianBlur stdDeviation=".23"/>
      </filter>
      ${texture('board-mist-body', '.37 .61', 29)}
      ${texture('board-mist-wisp', '.25 .89', 61)}
      <mask id="board-mist-remaining" ${padded} maskUnits="userSpaceOnUse" style="mask-type:alpha">
        <path data-mist-shape fill="white" filter="url(#board-mist-edge)"/>
      </mask>
      <mask id="board-mist-cleared" ${padded} maskUnits="userSpaceOnUse" style="mask-type:alpha">
        <path data-mist-cleared fill="white" filter="url(#board-mist-edge)"/>
      </mask>
    </defs>
    <g mask="url(#board-mist-remaining)">
      <rect ${padded} fill="#587182" opacity=".58"/>
      <rect class="board-mist-body" ${padded} filter="url(#board-mist-body)"/>
      <rect class="board-mist-wisp" ${padded} filter="url(#board-mist-wisp)"/>
    </g>
    <rect data-mist-retiring ${padded} fill="#c2d8e4" mask="url(#board-mist-cleared)" opacity="0"/>`;
  board.append(svg);
  const remaining = svg.querySelector<SVGPathElement>('[data-mist-shape]')!;
  const cleared = svg.querySelector<SVGPathElement>('[data-mist-cleared]')!;
  const retiring = svg.querySelector<SVGRectElement>('[data-mist-retiring]')!;
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  let previous: readonly boolean[] | undefined;
  let fade: Animation | undefined;

  return (cells: readonly boolean[]) => {
    if (previous?.every((old, i) => old === cells[i])) return;
    const visibleMist = mistPath(cells, cols);
    remaining.setAttribute('d', visibleMist);
    svg.classList.toggle('has-mist', !!visibleMist);
    const dissipated = previous && mistPath(previous.map((old, i) => old && !cells[i]), cols);
    previous = cells;
    if (!dissipated || reducedMotion.matches) return;
    fade?.cancel();
    cleared.setAttribute('d', dissipated);
    fade = retiring.animate([{ opacity: .65 }, { opacity: 0 }], { duration: 660, easing: 'ease-out' });
    fade.onfinish = () => cleared.removeAttribute('d');
  };
}
