import { Engine } from './scene/sceneManager'


let engine: Engine | null = null;

export function buildScene(rootDiv: HTMLDivElement) {

  Engine.create(rootDiv, 'resources/models/Xbot.glb').then((e) => {
    engine = e
    engine.start();
  });

}

// HMR dispose hook
if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    if (engine) {
      // free GPU resources
      engine.dispose();
      engine = null;


    }
  });
}
