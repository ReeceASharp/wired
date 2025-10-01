import './style.css';
import { buildScene } from './render.ts';

document.querySelector<HTMLDivElement>('#app')!.innerHTML = `
  <div>
    <h2>2D -> 3D Model Projection</h2>
    <div id="scene"></div>
  </div>
`;

await buildScene(document.querySelector<HTMLDivElement>('#scene')!);
