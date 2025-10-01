import * as THREE from 'three';

import Stats from 'three/addons/libs/stats.module.js';
import { GUI } from 'three/addons/libs/lil-gui.module.min.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

import { ResourceTracker } from '@scene/resourceTracker';
import { sinOscillate } from '@scene/utility';

export class Engine {
  scene: THREE.Scene;
  clock: THREE.Clock;

  infoPanel!: GUI;
  subBoneFolders: Record<string, { x: number; y: number; z: number }> = {};

  stats!: Stats;

  private rootDiv!: HTMLDivElement;

  private renderer!: THREE.WebGLRenderer;
  private camera!: THREE.PerspectiveCamera;
  private controls!: OrbitControls;

  private tracker: ResourceTracker;

  // Singular Model
  skeleton: THREE.SkeletonHelper | null = null;

  private constructor(rootDiv: HTMLDivElement) {
    this.scene = new THREE.Scene();
    this.clock = new THREE.Clock();

    this.rootDiv = rootDiv;

    this.tracker = new ResourceTracker();
  }

  public start() {
    this.renderer.setAnimationLoop(() => this.animateLoop());
  }

  private animateLoop() {
    const offset = sinOscillate();

    this.skeleton?.bones.forEach((bone, index) => {
      bone.position.x += offset;
      // bone.position.y += offset;
      // bone.position.z += offset;

      const boneData = this.subBoneFolders[`bone${index}`];
      boneData.x = bone.position.x;
      boneData.y = bone.position.y;
      boneData.z = bone.position.z;
    });

    this.renderer.render(this.scene, this.camera);
    this.stats.update();
  }

  public dispose() {
    /**
     * Clean up all of the objects, free GPU resources, event listeners, and removes any resources from the rootDiv
     */

    // dispose attached scene resources
    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry?.dispose();

        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material?.dispose();
        }
      }
    });

    // dispose explicitly tracked off-screen / non-scene resources
    this.tracker.dispose();

    // Clear all appended children
    this.rootDiv.replaceChildren();
  }

  static async create(
    rootDiv: HTMLDivElement,
    modelPath: string
  ): Promise<Engine> {
    const engine = new Engine(rootDiv);

    engine.skeleton = await loadModel(engine.scene, modelPath);

    // Trick to cleanly wrap random non-scene allocations
    const track = engine.tracker.track.bind(engine.tracker);

    engine.renderer = track(engine.initRenderer());
    engine.camera = track(engine.initCamera());
    engine.controls = track(
      engine.initControls(engine.camera, engine.renderer)
    );
    engine.infoPanel = track(engine.initGUI());
    engine.stats = track(new Stats());

    engine.populateEnvironment(engine.scene);

    engine.rootDiv.appendChild(engine.renderer.domElement);
    engine.rootDiv.appendChild(engine.stats.dom);

    return engine;
  }

  private initGUI() {
    const gui = new GUI({ width: 300 });
    const boneFolder = gui.addFolder('Skeleton');

    this.subBoneFolders = {};

    // Watch skeleton state
    this.skeleton?.bones.forEach((bone, index) => {
      const boneData = {
        x: bone.position.x,
        y: bone.position.y,
        z: bone.position.z,
      };

      this.subBoneFolders[`bone${index}`] = boneData;

      const folder = boneFolder.addFolder(bone.name || `bone${index}`);
      folder.add(boneData, 'x').listen();
      folder.add(boneData, 'y').listen();
      folder.add(boneData, 'z').listen();
    });

    return gui;
  }

  private initRenderer() {
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(500, 500);
    renderer.shadowMap.enabled = true;

    return renderer;
  }

  private initCamera() {
    const camera = new THREE.PerspectiveCamera(90, 1, 1, 100);
    camera.position.set(-1, 2, 3);

    return camera;
  }

  private initControls(camera: THREE.Camera, renderer: THREE.WebGLRenderer) {
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = true;
    controls.enableZoom = true;
    controls.target.set(0, 1, 0);
    controls.update();

    return controls;
  }

  private populateEnvironment(scene: THREE.Scene) {
    scene.background = new THREE.Color(0x0000ff);
    scene.fog = new THREE.Fog(0x0a0a0a, 10, 50);

    // Light
    const hemiLight = new THREE.HemisphereLight(0xffffff, 0x8d8d8d, 3);
    hemiLight.position.set(0, 20, 0);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight(0xababff, 3);
    dirLight.position.set(3, 10, 10);
    dirLight.castShadow = true;
    dirLight.shadow.camera.top = 2;
    dirLight.shadow.camera.bottom = -2;
    dirLight.shadow.camera.left = -2;
    dirLight.shadow.camera.right = 2;
    dirLight.shadow.camera.near = 0.1;
    dirLight.shadow.camera.far = 40;
    scene.add(dirLight);

    // Ground
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(100, 100),
      new THREE.MeshPhongMaterial({ color: 0xcbcbcb, depthWrite: false })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.receiveShadow = true;
    scene.add(mesh);
  }
}

async function loadModel(
  scene: THREE.Scene,
  path: string
): Promise<THREE.SkeletonHelper> {
  const loader = new GLTFLoader();

  return new Promise<THREE.SkeletonHelper>((resolve, reject) => {
    loader.load(
      path,
      (gltf) => {
        const model = gltf.scene;
        scene.add(model);

        model.traverse((obj) => {
          if (obj instanceof THREE.Mesh) obj.castShadow = true;
        });

        const skeleton = new THREE.SkeletonHelper(model);
        skeleton.visible = true;
        scene.add(skeleton);

        resolve(skeleton);
      },
      undefined,
      reject
    );
  });
}
