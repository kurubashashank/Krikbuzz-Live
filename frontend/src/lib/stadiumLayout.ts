export interface StadiumRect {
  dx: number;
  dy: number;
  dw: number;
  dh: number;
  toX: (u: number) => number;
  toY: (v: number) => number;
}

const STADIUM_ASPECT = 16 / 9;
const STADIUM_ZOOM = 1.045;

export function getStadiumCoverRect(vw: number, vh: number, imgAspect = STADIUM_ASPECT): StadiumRect {
  const viewAspect = vw / Math.max(1, vh);
  let dw: number;
  let dh: number;
  if (viewAspect > imgAspect) {
    dw = vw * STADIUM_ZOOM;
    dh = dw / imgAspect;
  } else {
    dh = vh * STADIUM_ZOOM;
    dw = dh * imgAspect;
  }
  const dx = (vw - dw) * 0.5;
  const dy = (vh - dh) * 0.5;
  return {
    dx,
    dy,
    dw,
    dh,
    toX: (u: number) => dx + u * dw,
    toY: (v: number) => dy + v * dh,
  };
}
