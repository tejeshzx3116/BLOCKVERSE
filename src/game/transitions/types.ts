import * as THREE from 'three';
import type { TravelRenderFrameState } from '../dimensionalTravel';

export interface DimensionTravelController {
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  readonly duration: number;
  resize(aspect: number): void;
  setWorldBehindVisible(visible: boolean, reveal01: number): void;
  update(elapsed: number, dt: number, holdForChunks: boolean): TravelRenderFrameState;
  dispose(): void;
}
