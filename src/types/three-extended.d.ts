import * as THREE from 'three';

export interface ExtendedUserData {
    index?: number;
    edgeIdx?: number;
    id?: number;
}

export interface ExtendedMesh extends THREE.Mesh {
    userData: ExtendedUserData;
}

export interface ExtendedLine extends THREE.Line {
    userData: ExtendedUserData;
    material: THREE.LineBasicMaterial;
}

export interface TweenTask {
    /** Oggetto animato (materiale, scala…): proprietà numeriche lette e scritte per nome */
    obj: Record<string, number>;
    prop: string;
    start: number;
    target: number;
    duration: number;
    delay: number;
    elapsed: number;
}
