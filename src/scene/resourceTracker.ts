import * as THREE from 'three';

export class ResourceTracker {
  /**
   * Keeps track of Resources in order to clean them up when we're done with them
   */

  private resources = new Set<unknown>();

  track<T>(resource: T): T {
    if (!resource) return resource;

    if (resource instanceof Array) {
      // Handle the children, no reason to track the array itself
      resource.forEach((r) => this.track(r));
      return resource;
    }

    // Object3D doesn't have dispose(), but everything extending it and using GPU resources will. Additionally if an object has the ability to hold memory we care
    // about keeping track of it
    if ((resource as any).dispose || resource instanceof THREE.Object3D)
      this.resources.add(resource);

    return resource;
  }

  public untrack(resource: any) {
    this.resources.delete(resource);
  }

  public dispose() {
    for (const r of this.resources) {
      // Clean graph nodes
      if (r instanceof THREE.Object3D && r.parent) {
        r.parent.remove(r);
      }

      // Try to free GPU resources
      if (typeof (r as any).dispose === 'function') {
        (r as any).dispose();
      }
    }
    this.resources.clear();
  }
}
