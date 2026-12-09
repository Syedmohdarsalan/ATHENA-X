'use client';
import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { Html, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { SERVICES } from '@/lib/sim';
import { useAthena } from '@/lib/store';

const R = 1.6;
const HEALTH_COLOR = { healthy: '#34d399', degraded: '#fbbf24', critical: '#fb7185' } as const;

// Fixed positions for each service on the sphere (lat, lon in degrees).
const PLACEMENT: Record<string, [number, number]> = {
  'api-gateway': [38, -20],
  'checkout-service': [12, 20],
  'payment-service': [-8, -38],
  'catalog-service': [44, 52],
  'database-master-01': [-28, 28],
  'redis-cache': [-4, 72],
  'event-bus': [-46, -12],
};

function toVec(lat: number, lon: number, r = R) {
  // lon 0 faces the camera (+z) so the constellation starts front and centre.
  const phi = THREE.MathUtils.degToRad(90 - lat);
  const theta = THREE.MathUtils.degToRad(lon);
  return new THREE.Vector3(r * Math.sin(phi) * Math.sin(theta), r * Math.cos(phi), r * Math.sin(phi) * Math.cos(theta));
}

function glowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.25, 'rgba(255,255,255,.45)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  return new THREE.CanvasTexture(c);
}

const atmosphereShader = {
  vertexShader: `varying vec3 vNormal; void main(){ vNormal = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `varying vec3 vNormal; void main(){ float i = pow(clamp(0.62 - dot(vNormal, vec3(0.0,0.0,1.0)), 0.0, 1.0), 2.0); gl_FragColor = vec4(0.98, 0.68, 0.18, 1.0) * i * 0.9; }`,
};

function Atmosphere() {
  return (
    <mesh scale={1.18}>
      <sphereGeometry args={[R, 64, 64]} />
      <shaderMaterial args={[atmosphereShader]} side={THREE.BackSide} blending={THREE.AdditiveBlending} transparent depthWrite={false} />
    </mesh>
  );
}

function Starfield() {
  const geo = useMemo(() => {
    const n = 1400;
    const pos = new Float32Array(n * 3);
    const golden = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < n; i++) {
      const y = 1 - (i / (n - 1)) * 2;
      const rad = Math.sqrt(1 - y * y);
      const th = golden * i;
      pos.set([Math.cos(th) * rad * R, y * R, Math.sin(th) * rad * R], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    return g;
  }, []);
  return (
    <points geometry={geo}>
      <pointsMaterial size={0.012} color="#fde68a" transparent opacity={0.45} sizeAttenuation depthWrite={false} />
    </points>
  );
}

function Arc({ from, to, color, speed, tex }: { from: THREE.Vector3; to: THREE.Vector3; color: string; speed: number; tex: THREE.Texture }) {
  const curve = useMemo(() => {
    const mid = from.clone().add(to).multiplyScalar(0.5);
    mid.setLength(R + from.distanceTo(to) * 0.6);
    return new THREE.QuadraticBezierCurve3(from, mid, to);
  }, [from, to]);
  const line = useMemo(() => {
    const g = new THREE.BufferGeometry().setFromPoints(curve.getPoints(64));
    const m = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending });
    return new THREE.Line(g, m);
  }, [curve, color]);
  const pulse = useRef<THREE.Sprite>(null);
  const offset = useMemo(() => Math.random(), []);
  useFrame(({ clock }) => {
    if (!pulse.current) return;
    const t = (clock.elapsedTime * speed + offset) % 1;
    pulse.current.position.copy(curve.getPoint(t));
  });
  return (
    <group>
      <primitive object={line} />
      <sprite ref={pulse} scale={0.16}>
        <spriteMaterial map={tex} color={color} transparent blending={THREE.AdditiveBlending} depthWrite={false} />
      </sprite>
    </group>
  );
}

function Node({ id, pos, health, tex, label }: { id: string; pos: THREE.Vector3; health: keyof typeof HEALTH_COLOR; tex: THREE.Texture; label: boolean }) {
  const halo = useRef<THREE.Sprite>(null);
  const root = useRef<THREE.Group>(null);
  const labelRef = useRef<HTMLDivElement>(null);
  const world = useMemo(() => new THREE.Vector3(), []);
  const color = HEALTH_COLOR[health];
  useFrame(({ clock }) => {
    if (root.current && labelRef.current) {
      root.current.getWorldPosition(world);
      labelRef.current.style.opacity = world.z > 0.2 ? '1' : '0';
    }
    if (!halo.current) return;
    const k = health === 'critical' ? 0.75 + Math.sin(clock.elapsedTime * 5) * 0.22 : 0.5 + Math.sin(clock.elapsedTime * 1.5 + pos.x) * 0.05;
    halo.current.scale.setScalar(k);
  });
  return (
    <group position={pos} ref={root}>
      <mesh>
        <sphereGeometry args={[0.05, 16, 16]} />
        <meshBasicMaterial color={color} />
      </mesh>
      <sprite ref={halo}>
        <spriteMaterial map={tex} color={color} transparent opacity={0.9} blending={THREE.AdditiveBlending} depthWrite={false} />
      </sprite>
      {label && (
        <Html center distanceFactor={5} style={{ pointerEvents: 'none' }} position={[0, 0.16, 0]}>
          <div ref={labelRef} className="px-2 py-0.5 rounded-md text-[10px] font-mono whitespace-nowrap border transition-opacity duration-300" style={{ color, borderColor: `${color}55`, background: 'rgba(5,6,10,.75)' }}>{id}</div>
        </Html>
      )}
    </group>
  );
}

const clockRef = { t: 0 };

function Scene() {
  const group = useRef<THREE.Group>(null);
  const snapshot = useAthena((s) => s.snapshot);
  const tex = useMemo(() => glowTexture(), []);
  const positions = useMemo(() => Object.fromEntries(SERVICES.map((s) => [s.id, toVec(...PLACEMENT[s.id])])), []);
  const health = Object.fromEntries(snapshot.services.map((s) => [s.id, s.health])) as Record<string, keyof typeof HEALTH_COLOR>;

  useFrame((_, dt) => {
    if (group.current) group.current.rotation.y = Math.sin(clockRef.t += dt * 0.12) * 0.9 - 0.35;
  });

  return (
    <group ref={group} rotation={[0.18, -0.35, 0]}>
      <mesh>
        <icosahedronGeometry args={[R * 0.995, 4]} />
        <meshBasicMaterial color="#f59e0b" wireframe transparent opacity={0.07} />
      </mesh>
      <mesh>
        <sphereGeometry args={[R * 0.985, 48, 48]} />
        <meshBasicMaterial color="#07080d" />
      </mesh>
      <Starfield />
      {SERVICES.flatMap((s) =>
        s.dependsOn.map((d) => {
          const hot = health[d] === 'critical' || health[s.id] === 'critical';
          return <Arc key={`${s.id}-${d}`} from={positions[s.id]} to={positions[d]} color={hot ? '#fb7185' : health[d] === 'degraded' ? '#fbbf24' : '#22d3ee'} speed={hot ? 0.9 : 0.35} tex={tex} />;
        }),
      )}
      {SERVICES.map((s) => (
        <Node key={s.id} id={s.id} pos={positions[s.id]} health={health[s.id] ?? 'healthy'} tex={tex} label={health[s.id] !== 'healthy' || s.kind === 'gateway'} />
      ))}
    </group>
  );
}

export default function InfraGlobe() {
  return (
    <Canvas camera={{ position: [0, 0, 4.6], fov: 42 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }}>
      <Atmosphere />
      <Scene />
      <OrbitControls enableZoom={false} enablePan={false} rotateSpeed={0.5} />
    </Canvas>
  );
}
