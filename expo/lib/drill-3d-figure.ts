// A footballer who can stand, run, kick and dive, made of simple shapes. One unit is a metre and he is about 1.8 of them tall.
import * as THREE from "three";

interface Ring {
  y: number;
  /** Half as wide and half as deep as the ring is. */
  w: number;
  d: number;
  z?: number;
}

const ROUND = 20;

/** A skin stretched over rings, one above another: a shirt, a thigh or a boot. */
function loft(rings: Ring[], square = 2.4): THREE.BufferGeometry {
  const points: number[] = [];
  const uvs: number[] = [];
  const faces: number[] = [];
  const low = rings[0]!.y;
  const high = rings[rings.length - 1]!.y;
  rings.forEach((ring) => {
    for (let i = 0; i <= ROUND; i++) {
      // Starts and ends under the arm, so the seam can't be seen.
      const a = (i / ROUND) * Math.PI * 2;
      const bulge = (n: number) => Math.sign(n) * Math.abs(n) ** (2 / square);
      points.push(bulge(Math.cos(a)) * ring.w, ring.y, bulge(Math.sin(a)) * ring.d + (ring.z ?? 0));
      uvs.push(i / ROUND, (ring.y - low) / (high - low));
    }
  });
  const wide = ROUND + 1;
  for (let r = 0; r < rings.length - 1; r++)
    for (let i = 0; i < ROUND; i++) {
      const a = r * wide + i;
      faces.push(a, a + wide, a + 1, a + 1, a + wide, a + wide + 1);
    }
  for (const [r, up] of [[0, false], [rings.length - 1, true]] as const) {
    const ring = rings[r]!;
    const middle = points.length / 3;
    points.push(0, ring.y, ring.z ?? 0);
    uvs.push(0.5, up ? 1 : 0);
    for (let i = 0; i < ROUND; i++) faces.push(...(up ? [middle, r * wide + i + 1, r * wide + i] : [middle, r * wide + i, r * wide + i + 1]));
  }
  const shape = new THREE.BufferGeometry();
  shape.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
  shape.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  shape.setIndex(faces);
  shape.computeVertexNormals();
  const normal = shape.getAttribute("normal");
  for (let r = 0; r < rings.length; r++) {
    const a = r * wide;
    const n = new THREE.Vector3(normal.getX(a) + normal.getX(a + ROUND), normal.getY(a) + normal.getY(a + ROUND), normal.getZ(a) + normal.getZ(a + ROUND)).normalize();
    normal.setXYZ(a, n.x, n.y, n.z);
    normal.setXYZ(a + ROUND, n.x, n.y, n.z);
  }
  return shape;
}

const HIP = 0.92;
const KNEE = 0.43;
const ELBOW = 0.27;

/** Shapes every figure shares. */
export function figureShapes() {
  const hair = new THREE.SphereGeometry(0.137, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.56);
  return {
    shirt: loft([{ y: -0.05, w: 0.166, d: 0.118 }, { y: 0.08, w: 0.157, d: 0.112 }, { y: 0.24, w: 0.168, d: 0.118 }, { y: 0.4, w: 0.196, d: 0.128 }, { y: 0.49, w: 0.2, d: 0.118 }, { y: 0.545, w: 0.165, d: 0.096 }, { y: 0.585, w: 0.09, d: 0.075 }], 2.7),
    collar: new THREE.TorusGeometry(0.073, 0.017, 8, 20),
    seat: loft([{ y: -0.12, w: 0.13, d: 0.105 }, { y: -0.05, w: 0.162, d: 0.122 }, { y: 0.03, w: 0.163, d: 0.117 }], 2.6),
    shorts: loft([{ y: -0.3, w: 0.103, d: 0.112 }, { y: -0.16, w: 0.096, d: 0.108 }, { y: 0.01, w: 0.085, d: 0.103 }], 2.3),
    hem: loft([{ y: -0.302, w: 0.105, d: 0.114 }, { y: -0.278, w: 0.104, d: 0.113 }], 2.3),
    thigh: loft([{ y: -KNEE, w: 0.052, d: 0.056 }, { y: -0.3, w: 0.066, d: 0.07 }, { y: -0.1, w: 0.08, d: 0.085 }], 2),
    knee: new THREE.SphereGeometry(0.054, 14, 10),
    sock: loft([{ y: -0.41, w: 0.036, d: 0.042 }, { y: -0.28, w: 0.045, d: 0.05, z: -0.006 }, { y: -0.13, w: 0.056, d: 0.062, z: -0.012 }, { y: -0.05, w: 0.052, d: 0.056 }], 2),
    band: loft([{ y: -0.09, w: 0.0575, d: 0.063, z: -0.008 }, { y: -0.045, w: 0.0545, d: 0.059, z: -0.002 }], 2),
    boot: (() => {
      const boot = loft([{ y: 0, w: 0.05, d: 0.135, z: 0.055 }, { y: 0.035, w: 0.053, d: 0.13, z: 0.05 }, { y: 0.07, w: 0.045, d: 0.095, z: 0.02 }, { y: 0.11, w: 0.04, d: 0.05, z: -0.01 }], 2.2);
      boot.translate(0, -0.49, 0);
      return boot;
    })(),
    sleeve: loft([{ y: -0.2, w: 0.066, d: 0.07 }, { y: -0.08, w: 0.066, d: 0.07 }, { y: 0.0, w: 0.064, d: 0.07 }, { y: 0.045, w: 0.036, d: 0.045 }], 2.1),
    cuff: loft([{ y: -0.205, w: 0.068, d: 0.072 }, { y: -0.18, w: 0.0675, d: 0.0715 }], 2.1),
    arm: loft([{ y: -ELBOW, w: 0.037, d: 0.039 }, { y: -0.15, w: 0.044, d: 0.047 }], 2),
    forearm: loft([{ y: -0.23, w: 0.026, d: 0.03 }, { y: -0.08, w: 0.039, d: 0.041 }, { y: 0.01, w: 0.036, d: 0.038 }], 2),
    hand: new THREE.SphereGeometry(0.044, 12, 10),
    glove: new THREE.SphereGeometry(0.066, 12, 10),
    neck: new THREE.CylinderGeometry(0.052, 0.06, 0.12, 14),
    head: (() => {
      const head = new THREE.SphereGeometry(0.128, 22, 18);
      head.scale(0.92, 1.1, 1);
      return head;
    })(),
    hair: hair.scale(0.95, 1.1, 1.02).rotateX(-0.42),
    ear: new THREE.SphereGeometry(0.026, 8, 8),
  };
}
export type Shapes = ReturnType<typeof figureShapes>;

export interface Kit {
  shirt: THREE.Material;
  sleeve: THREE.Material;
  trim: THREE.Material;
  shorts: THREE.Material;
  sock: THREE.Material;
  skin: THREE.Material;
  hair: THREE.Material;
  boot: THREE.Material;
  glove?: THREE.Material;
}

export interface Pose {
  /** Where the legs are in their stride, in radians. */
  stride: number;
  /** 0 standing still, about 1 at a jog and 2 flat out. */
  pace: number;
  /** -1 leg drawn back, 0 as the ball is struck, 1 followed through; null when not kicking. */
  kick: number | null;
  /** How much of the kick to show, 0 to 1. */
  kicking: number;
  /** Throwing with the arms: 0 hands back, 1 let go. Null when not throwing. */
  throwing: { part: number; much: number; both: boolean } | null;
  /** A ball held to the chest, 0 to 1. */
  holding: number;
  /** Set low with hands out, as keepers and defenders stand, 0 to 1. */
  ready: number;
  /** Down to the left (below 0) or the right (above 0), up to 1. */
  dive: number;
  /** Seconds, for breathing and shifting weight. */
  now: number;
}

export interface Figure {
  body: THREE.Group;
  pose: (how: Pose) => void;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

export function makeFigure(shapes: Shapes, kit: Kit): Figure {
  const body = new THREE.Group();
  const add = (to: THREE.Object3D, shape: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) => {
    const mesh = new THREE.Mesh(shape, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    to.add(mesh);
    return mesh;
  };
  const joint = (to: THREE.Object3D, x: number, y: number, z = 0) => {
    const at = new THREE.Group();
    at.position.set(x, y, z);
    to.add(at);
    return at;
  };
  const hips = joint(body, 0, HIP);
  add(hips, shapes.seat, kit.shorts);
  const chest = joint(hips, 0, 0.02);
  add(chest, shapes.shirt, kit.shirt).receiveShadow = true;
  add(chest, shapes.collar, kit.trim, 0, 0.578).rotation.x = Math.PI / 2;
  add(chest, shapes.neck, kit.skin, 0, 0.61);
  const head = joint(chest, 0, 0.755);
  add(head, shapes.head, kit.skin);
  add(head, shapes.hair, kit.hair, 0, 0.012, -0.006);
  add(head, shapes.ear, kit.skin, -0.118, -0.01);
  add(head, shapes.ear, kit.skin, 0.118, -0.01);

  const leg = (side: number) => {
    const thigh = joint(hips, side * 0.088, -0.04);
    add(thigh, shapes.shorts, kit.shorts);
    add(thigh, shapes.hem, kit.trim);
    add(thigh, shapes.thigh, kit.skin);
    add(thigh, shapes.knee, kit.skin, 0, -KNEE);
    const shin = joint(thigh, 0, -KNEE);
    add(shin, shapes.sock, kit.sock);
    add(shin, shapes.band, kit.trim);
    const foot = joint(shin, 0, 0);
    add(foot, shapes.boot, kit.boot, 0, 0.045);
    return { thigh, shin };
  };
  const arm = (side: number) => {
    const shoulder = joint(chest, side * 0.205, 0.485);
    add(shoulder, shapes.sleeve, kit.sleeve);
    add(shoulder, shapes.cuff, kit.trim);
    add(shoulder, shapes.arm, kit.glove ? kit.sleeve : kit.skin);
    const elbow = joint(shoulder, 0, -ELBOW);
    add(elbow, shapes.forearm, kit.glove ? kit.sleeve : kit.skin);
    add(elbow, kit.glove ? shapes.glove : shapes.hand, kit.glove ?? kit.skin, 0, -0.27);
    return { shoulder, elbow };
  };
  // His right is on the left when he faces us.
  const legs = [leg(-1), leg(1)] as const;
  const arms = [arm(-1), arm(1)] as const;

  const pose = ({ stride, pace, kick, kicking, throwing, holding, ready, dive, now }: Pose) => {
    const going = Math.min(1, pace * 1.6);
    const swing = Math.min(0.95, 0.2 + pace * 0.42) * going;
    const still = 1 - going;
    const breath = Math.sin(now * 1.9) * 0.012 * still;
    const set = ready * mix(1, 0.35, going);
    let drop = set * 0.09;
    legs.forEach(({ thigh, shin }, i) => {
      const p = stride + (i ? Math.PI : 0);
      const side = i ? 1 : -1;
      let hip = -Math.sin(p) * swing - set * 0.5 - 0.05 * still;
      let knee = 0.1 + going * (0.22 + Math.max(0, Math.cos(p)) * Math.min(1.75, 0.5 + pace * 0.75)) + set * 0.85;
      let out = side * (0.05 + set * 0.22);
      if (i === 0 && kick !== null) {
        // Drawn back with the knee bent, then whipped through straight.
        const back = Math.max(0, -kick);
        const through = Math.max(0, kick);
        const struck = kick < 0 ? mix(-0.25, 0.85, back) : mix(-0.25, -1.05, Math.sin(through * Math.PI * 0.75));
        hip = mix(hip, struck, kicking);
        knee = mix(knee, kick < 0 ? mix(0.25, 1.35, back) : 0.12, kicking);
      }
      if (i === 1 && kick !== null) {
        hip = mix(hip, 0.05, kicking);
        knee = mix(knee, 0.28, kicking);
      }
      if (dive) {
        const near = dive * side > 0;
        hip = mix(hip, near ? -0.75 : -0.1, Math.abs(dive));
        knee = mix(knee, near ? 1.2 : 0.25, Math.abs(dive));
        out = mix(out, side * (near ? 0.15 : 0.35), Math.abs(dive));
      }
      thigh.rotation.set(hip, 0, out);
      shin.rotation.x = knee;
    });
    arms.forEach(({ shoulder, elbow }, i) => {
      const p = stride + (i ? 0 : Math.PI);
      const side = i ? 1 : -1;
      let fore = -Math.sin(p) * swing * 0.95 - set * 0.45 + 0.05 * still;
      let bend = -(0.18 + going * 1.25 + set * 0.7);
      let out = side * (0.13 + set * 0.55 + going * 0.06) + side * breath * 2;
      if (kick !== null) {
        fore = mix(fore, i ? -0.75 : 0.55, kicking);
        out = mix(out, side * 0.75, kicking);
        bend = mix(bend, -0.4, kicking);
      }
      if (holding) {
        fore = mix(fore, -0.75, holding);
        out = mix(out, side * -0.12, holding);
        bend = mix(bend, -1.15, holding);
      }
      if (throwing && (throwing.both || i === 0)) {
        // Over the top, from behind the head to straight out in front.
        fore = mix(fore, mix(-3.5, -1.0, throwing.part), throwing.much);
        out = mix(out, side * 0.1, throwing.much);
        bend = mix(bend, mix(-1.2, -0.1, throwing.part), throwing.much);
      }
      if (dive) {
        fore = mix(fore, -0.25, Math.abs(dive));
        out = mix(out, side * 2.75, Math.abs(dive));
        bend = mix(bend, -0.12, Math.abs(dive));
      }
      shoulder.rotation.set(fore, 0, out);
      elbow.rotation.x = bend;
    });
    chest.rotation.set(going * Math.min(0.3, 0.07 + pace * 0.09) + set * 0.32 + breath, Math.sin(stride) * swing * 0.22 * (1 - Math.abs(dive)), 0);
    if (kick !== null) chest.rotation.x = mix(chest.rotation.x, kick < 0 ? -0.06 : 0.14, kicking);
    head.rotation.x = -chest.rotation.x * 0.7;
    hips.rotation.set(0, 0, Math.sin(now * 0.8) * 0.015 * still);
    // Low enough for the bent legs, and up and down twice in each stride.
    drop += going * (0.05 - Math.abs(Math.cos(stride)) * 0.055);
    hips.position.set(0, HIP - drop, 0);
    // A dive tips the whole of him over, off the ground, and lands him on his side.
    body.rotation.z = -dive * 1.35;
    body.position.y = Math.abs(dive) * 0.14 + Math.sin(Math.min(1, Math.abs(dive)) * Math.PI) * 0.35;
  };
  return { body, pose };
}
