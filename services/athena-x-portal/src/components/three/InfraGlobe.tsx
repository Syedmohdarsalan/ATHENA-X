'use client';
import { useMemo, useRef } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { OrbitControls } from '@react-three/drei';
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

const atmosphereShader = {
  vertexShader: `varying vec3 vNormal; void main(){ vNormal = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
  fragmentShader: `varying vec3 vNormal; void main(){ float i = pow(clamp(0.62 - dot(vNormal, vec3(0.0,0.0,1.0)), 0.0, 1.0), 2.0); gl_FragColor = vec4(0.98, 0.68, 0.18, 1.0) * i * 0.35; }`,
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
      <pointsMaterial size={0.01} color="#a1a1aa" transparent opacity={0.35} sizeAttenuation depthWrite={false} />
    </points>
  );
}

function Arc({ from, to, color, speed }: { from: THREE.Vector3; to: THREE.Vector3; color: string; speed: number }) {
  const curve = useMemo(() => {
    const mid = from.clone().add(to).multiplyScalar(0.5);
    mid.setLength(R + from.distanceTo(to) * 0.35);
    return new THREE.QuadraticBezierCurve3(from, mid, to);
  }, [from, to]);
  const line = useMemo(() => {
    const g = new THREE.BufferGeometry().setFromPoints(curve.getPoints(64));
    const m = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.55 });
    return new THREE.Line(g, m);
  }, [curve, color]);
  const pulse = useRef<THREE.Mesh>(null);
  const offset = useMemo(() => Math.random(), []);
  useFrame(({ clock }) => {
    if (!pulse.current) return;
    const t = (clock.elapsedTime * speed + offset) % 1;
    pulse.current.position.copy(curve.getPoint(t));
  });
  return (
    <group>
      <primitive object={line} />
      <mesh ref={pulse}>
        <sphereGeometry args={[0.014, 8, 8]} />
        <meshBasicMaterial color={color} />
      </mesh>
    </group>
  );
}

function Node({ pos, health }: { pos: THREE.Vector3; health: keyof typeof HEALTH_COLOR }) {
  const ring = useRef<THREE.Mesh>(null);
  const color = HEALTH_COLOR[health];
  const normal = useMemo(() => pos.clone().normalize(), [pos]);
  const quat = useMemo(() => new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal), [normal]);
  useFrame(({ clock }) => {
    if (!ring.current) return;
    // Critical nodes get one slow expanding ring; everything else stays still.
    const t = health === 'critical' ? (clock.elapsedTime * 0.6) % 1 : 0;
    ring.current.scale.setScalar(1 + t * 1.6);
    (ring.current.material as THREE.MeshBasicMaterial).opacity = health === 'critical' ? 0.7 * (1 - t) : 0.35;
  });
  return (
    <group position={pos} quaternion={quat}>
      <mesh>
        <circleGeometry args={[0.032, 24]} />
        <meshBasicMaterial color={color} side={THREE.DoubleSide} />
      </mesh>
      <mesh ref={ring}>
        <ringGeometry args={[0.05, 0.058, 32]} />
        <meshBasicMaterial color={color} transparent opacity={0.35} side={THREE.DoubleSide} depthWrite={false} />
      </mesh>
    </group>
  );
}

const clockRef = { t: 0 };

function Scene() {
  const group = useRef<THREE.Group>(null);
  const snapshot = useAthena((s) => s.snapshot);
  const positions = useMemo(() => Object.fromEntries(SERVICES.map((s) => [s.id, toVec(...PLACEMENT[s.id])])), []);
  const health = Object.fromEntries(snapshot.services.map((s) => [s.id, s.health])) as Record<string, keyof typeof HEALTH_COLOR>;

  useFrame((_, dt) => {
    if (group.current) group.current.rotation.y = Math.sin(clockRef.t += dt * 0.12) * 0.9 - 0.35;
  });

  return (
    <group ref={group} rotation={[0.18, -0.35, 0]}>
      <mesh>
        <icosahedronGeometry args={[R * 0.995, 4]} />
        <meshBasicMaterial color="#a1a1aa" wireframe transparent opacity={0.06} />
      </mesh>
      <mesh>
        <sphereGeometry args={[R * 0.985, 48, 48]} />
        <meshBasicMaterial color="#07080d" />
      </mesh>
      <Starfield />
      {SERVICES.flatMap((s) =>
        s.dependsOn.map((d) => {
          const hot = health[d] === 'critical' || health[s.id] === 'critical';
          return <Arc key={`${s.id}-${d}`} from={positions[s.id]} to={positions[d]} color={hot ? '#fb7185' : health[d] === 'degraded' ? '#fbbf24' : '#22d3ee'} speed={hot ? 0.6 : 0.25} />;
        }),
      )}
      {SERVICES.map((s) => (
        <Node key={s.id} pos={positions[s.id]} health={health[s.id] ?? 'healthy'} />
      ))}
    </group>
  );
}

export default function InfraGlobe() {
  return (
    <Canvas camera={{ position: [0, 0, 4.1], fov: 42 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }}>
      <Atmosphere />
      <Scene />
      <OrbitControls enableZoom={false} enablePan={false} rotateSpeed={0.5} />
    </Canvas>
  );
}
