import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/** Studio reflections generated in the browser, so no external HDR file is needed. */
function Studio() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    return () => { scene.environment = null; env.dispose(); pmrem.dispose(); };
  }, [gl, scene]);
  return null;
}

/** Height map for one coin face: light = raised. */
function faceTexture(back: boolean) {
  const s = 1024, c = document.createElement('canvas');
  c.width = c.height = s;
  const x = c.getContext('2d')!;
  x.fillStyle = '#777'; x.fillRect(0, 0, s, s);
  x.translate(s / 2, s / 2);
  x.strokeStyle = x.fillStyle = '#fff';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  const ring = (r: number, w: number) => { x.lineWidth = w; x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.stroke(); };
  ring(488, 30); ring(455, 6); ring(330, 8);
  for (let i = 0; i < 120; i++) { const a = (i / 120) * Math.PI * 2; x.beginPath(); x.arc(Math.cos(a) * 436, Math.sin(a) * 436, 6, 0, Math.PI * 2); x.fill(); }
  const arc = (text: string, mid: number, bottom: boolean) => {
    x.font = '600 52px Georgia, serif';
    const step = 0.108, chars = [...text];
    chars.forEach((ch, i) => {
      const off = (i - (chars.length - 1) / 2) * step;
      const a = bottom ? mid - off : mid + off;
      x.save(); x.translate(Math.cos(a) * 383, Math.sin(a) * 383); x.rotate(a + (bottom ? -Math.PI / 2 : Math.PI / 2)); x.fillText(ch, 0, 0); x.restore();
    });
  };
  if (back) {
    arc('AUREXIA GOLD', -Math.PI / 2, false); arc('DIGITAL GOLD', Math.PI / 2, true);
    x.font = '700 250px Georgia, serif'; x.fillText('A', 0, 10);
    x.lineWidth = 10; x.beginPath(); x.moveTo(-170, 170); x.lineTo(170, 170); x.stroke();
  } else {
    arc('AUREXIA', -Math.PI / 2, false); arc('CONCEPT DESIGN', Math.PI / 2, true);
    x.font = '700 172px Georgia, serif'; x.fillText('AURG', 0, 0);
    x.font = '600 40px Georgia, serif'; x.fillText('✦  ✦  ✦', 0, 140); x.fillText('✦', 0, -150);
  }
  const t = new THREE.CanvasTexture(c);
  t.anisotropy = 8;
  return t;
}

function Coin({ still }: { still: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const [front, back] = useMemo(() => [faceTexture(false), faceTexture(true)], []);
  const edge = useMemo(() => {
    const shape = new THREE.Shape(), teeth = 180;
    for (let i = 0; i <= teeth * 2; i++) {
      const a = (i / (teeth * 2)) * Math.PI * 2, r = i % 2 ? 2 : 1.965;
      if (i) shape.lineTo(Math.cos(a) * r, Math.sin(a) * r); else shape.moveTo(r, 0);
    }
    const g = new THREE.ExtrudeGeometry(shape, { depth: 0.26, bevelEnabled: true, bevelSize: 0.025, bevelThickness: 0.025, bevelSegments: 2 });
    g.translate(0, 0, -0.13);
    return g;
  }, []);
  useFrame(({ clock, pointer }) => {
    if (!ref.current) return;
    const t = still ? 0 : clock.elapsedTime;
    ref.current.rotation.y = Math.sin(t * 0.45) * 0.75 + (still ? 0.35 : pointer.x * 0.35);
    ref.current.rotation.x = -0.08 - (still ? 0 : pointer.y * 0.2);
    ref.current.position.y = Math.sin(t * 0.9) * 0.07;
  });
  const face = (map: THREE.Texture, z: number, ry: number) => (
    <mesh position={[0, 0, z]} rotation={[0, ry, 0]}>
      <circleGeometry args={[1.94, 128]} />
      <meshStandardMaterial color="#e2b655" metalness={1} roughness={0.27} bumpMap={map} bumpScale={4} roughnessMap={map} />
    </mesh>
  );
  return (
    <group ref={ref}>
      <mesh geometry={edge}><meshStandardMaterial color="#c99a3b" metalness={1} roughness={0.3} /></mesh>
      {face(front, 0.158, 0)}
      {face(back, -0.158, Math.PI)}
    </group>
  );
}

export default function CoinScene() {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  return (
    <Canvas camera={{ position: [0, 0, 6.4], fov: 40 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }} aria-label="3D concept rendering of the AURG coin">
      <Studio />
      <directionalLight position={[4, 5, 6]} intensity={1.6} color="#fff1cf" />
      <pointLight position={[-5, -2, 3]} intensity={25} color="#d99a2b" />
      <Coin still={still} />
    </Canvas>
  );
}
