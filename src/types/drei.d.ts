declare module '@react-three/drei' {
  export const OrbitControls: React.FC<any>;
  export const Environment: React.FC<any>;
  export const useGLTF: any;
  export const Html: React.FC<any>;
  export const Float: React.FC<any>;
}

declare module 'three/examples/jsm/loaders/FBXLoader.js' {
  import { Group, Loader, LoadingManager } from 'three';
  export class FBXLoader extends Loader {
    constructor(manager?: LoadingManager);
    load(
      url: string,
      onLoad: (object: Group) => void,
      onProgress?: (event: ProgressEvent) => void,
      onError?: (event: ErrorEvent) => void
    ): void;
    parse(FBXBuffer: ArrayBuffer | string, path: string): Group;
  }
}
