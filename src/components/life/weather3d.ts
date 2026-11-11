import * as THREE from 'three';
import type { Season, Weather } from './lifeSystems';

// Falling particles around the camera: rain streaks, snow flakes, cherry petals (spring), autumn leaves.
export type Fall = 'rain' | 'snow' | 'petals' | 'leaves' | null;
export const fallFor = (season: Season, weather: Weather): Fall =>
  weather === 'rain' ? 'rain' : weather === 'snow' ? 'snow' : season === 'spring' ? 'petals' : season === 'autumn' ? 'leaves' : null;

export function makeFall(kind: Exclude<Fall, null>, half: number, height: number) {
  const n = kind === 'rain' ? 900 : kind === 'snow' ? 1600 : 260;
  const speed = kind === 'rain' ? 24 : kind === 'snow' ? 1.6 : 1.1;
  const pos = new Float32Array(n * (kind === 'rain' ? 6 : 3)), seed = new Float32Array(n);
  const put = (i: number, x: number, y: number, z: number) => {
    if (kind === 'rain') { pos.set([x, y, z, x + 0.05, y - 0.7, z], i * 6); } else pos.set([x, y, z], i * 3);
  };
  for (let i = 0; i < n; i++) { seed[i] = Math.random() * 10; put(i, (Math.random() - 0.5) * 2 * half, Math.random() * height, (Math.random() - 0.5) * 2 * half); }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const obj = kind === 'rain'
    ? new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#a9bccd', transparent: true, opacity: 0.28, depthWrite: false }))
    : new THREE.Points(geo, new THREE.PointsMaterial({ color: kind === 'snow' ? '#ffffff' : kind === 'petals' ? '#f4b8c8' : '#d9822b', size: kind === 'snow' ? 0.16 : 0.14, transparent: true, opacity: 0.9, depthWrite: false }));
  obj.frustumCulled = false; obj.renderOrder = 2;
  /** Move flakes; the box follows `center` so it is always around the camera's target. */
  const update = (dt: number, t: number, center: THREE.Vector3) => {
    obj.position.set(center.x, 0, center.z);
    const stride = kind === 'rain' ? 6 : 3;
    for (let i = 0; i < n; i++) {
      const k = i * stride; let y = pos[k + 1] - speed * dt;
      const sway = kind === 'rain' ? 0 : Math.sin(t * 1.3 + seed[i]) * dt * (kind === 'snow' ? 0.5 : 0.9);
      if (y < 0) y += height;
      if (kind === 'rain') { pos[k + 1] = y; pos[k + 4] = y - 0.7; } else { pos[k] += sway; pos[k + 1] = y; pos[k + 2] += sway * 0.6; }
    }
    geo.attributes.position.needsUpdate = true;
  };
  return { obj, update };
}
