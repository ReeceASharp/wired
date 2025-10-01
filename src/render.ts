import { RawImage } from '@huggingface/transformers';
import { Engine } from '@scene/sceneManager';
import { PoseExtractor } from '@transformer/poseExtractor';

let engine: Engine | null = null;

export async function buildScene(rootDiv: HTMLDivElement) {
  Engine.create(rootDiv, 'resources/models/Xbot.glb').then((e) => {
    engine = e;
    engine.start();
  });

  // Testing in the browser. Not great at the moment ~100ms per pass assuming the input is handy
  const loaded_image = await RawImage.read(
    'https://huggingface.co/datasets/Xenova/transformers.js-docs/resolve/main/football-match.jpg'
  );
  const pose = await PoseExtractor.build('Xenova/yolov8n-pose');

  let results;
  for (let i = 0; i < 20; i++) {
    const startTime = performance.now();
    results = await pose.process(loaded_image);
    const endTime = performance.now();

    console.log(`Processing time: ${endTime - startTime}ms`);
  }

  console.log(results);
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
