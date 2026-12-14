import { useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Float, Lightformer, MeshDistortMaterial, Sparkles } from "@react-three/drei";
import * as THREE from "three";

// Scroll progress of the page, 0 at the top and 1 at the bottom.
const scrollProgress = () => {
  const max = document.documentElement.scrollHeight - window.innerHeight;
  return max > 0 ? Math.min(1, window.scrollY / max) : 0;
};

/* A "PDF page" texture drawn on a canvas: title bar, text lines and a small chart. */
function usePageTexture(seed) {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 330;
    const g = c.getContext("2d");
    g.fillStyle = "#f8fafc";
    g.fillRect(0, 0, 256, 330);
    g.fillStyle = ["#14b8a6", "#6366f1", "#f43f5e"][seed % 3];
    g.fillRect(0, 0, 256, 34);
    g.fillStyle = "#fff";
    g.font = "bold 16px sans-serif";
    g.fillText("PDF", 14, 23);
    g.fillStyle = "#cbd5e1";
    for (let i = 0; i < 7; i++) g.fillRect(18, 56 + i * 18, 220 - ((i * 37 + seed * 13) % 80), 7);
    const bars = [40, 70, 55, 90, 65, 100].map((b) => b * (0.7 + ((seed * 7) % 5) / 10));
    bars.forEach((b, i) => {
      g.fillStyle = i % 2 ? "#5eead4" : "#93c5fd";
      g.fillRect(24 + i * 36, 300 - b, 24, b);
    });
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
  }, [seed]);
}

function Page({ index, total, radius }) {
  const ref = useRef();
  const tex = usePageTexture(index);
  const angle = (index / total) * Math.PI * 2;
  useFrame((state) => {
    const t = state.clock.elapsedTime;
    ref.current.position.y = Math.sin(t * 0.8 + index) * 0.25 + (index % 2 ? 0.6 : -0.5);
    ref.current.rotation.z = Math.sin(t * 0.5 + index) * 0.12;
  });
  return (
    <group rotation={[0, angle, 0]}>
      <mesh ref={ref} position={[radius, 0, 0]} rotation={[0, -Math.PI / 2 + 0.35, 0]}>
        <boxGeometry args={[0.9, 1.16, 0.02]} />
        <meshStandardMaterial attach="material-0" color="#e2e8f0" />
        <meshStandardMaterial attach="material-1" color="#e2e8f0" />
        <meshStandardMaterial attach="material-2" color="#e2e8f0" />
        <meshStandardMaterial attach="material-3" color="#e2e8f0" />
        <meshStandardMaterial attach="material-4" map={tex} roughness={0.4} />
        <meshStandardMaterial attach="material-5" map={tex} roughness={0.4} />
      </mesh>
    </group>
  );
}

/* Liquid AI core: a morphing glass blob with a glowing heart and orbiting data particles. */
function Core() {
  const blob = useRef();
  const mat = useRef();
  const heart = useRef();
  const dust = useRef();
  const hover = useRef(0);

  // particles on a tilted ring around the core
  const positions = useMemo(() => {
    const n = 700;
    const arr = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 1.75 + (Math.random() - 0.5) * 0.5;
      arr[i * 3] = Math.cos(a) * r;
      arr[i * 3 + 1] = (Math.random() - 0.5) * 0.18;
      arr[i * 3 + 2] = Math.sin(a) * r;
    }
    return arr;
  }, []);

  useFrame((state, dt) => {
    const { pointer, clock } = state;
    const t = clock.elapsedTime;
    blob.current.rotation.y = THREE.MathUtils.lerp(blob.current.rotation.y, pointer.x * 0.8 + t * 0.15, 0.05);
    blob.current.rotation.x = THREE.MathUtils.lerp(blob.current.rotation.x, -pointer.y * 0.5, 0.05);
    // more liquid when the mouse is near the centre
    const near = 1 - Math.min(1, Math.hypot(pointer.x - 0.35, pointer.y) * 1.4);
    hover.current = THREE.MathUtils.lerp(hover.current, near, 0.05);
    mat.current.distort = 0.32 + hover.current * 0.25;
    heart.current.scale.setScalar(0.62 + Math.sin(t * 2.2) * 0.04);
    heart.current.rotation.y = t * 0.6;
    heart.current.rotation.z = t * 0.3;
    dust.current.rotation.y += dt * 0.25;
  });

  return (
    <group>
      <mesh ref={blob}>
        <icosahedronGeometry args={[1.15, 64]} />
        <MeshDistortMaterial
          ref={mat}
          color="#a5f3fc"
          transmission={0.92}
          thickness={1.4}
          ior={1.35}
          metalness={0.05}
          roughness={0.12}
          envMapIntensity={1.4}
          clearcoat={1}
          clearcoatRoughness={0.1}
          iridescence={1}
          iridescenceIOR={1.4}
          iridescenceThicknessRange={[200, 900]}
          distort={0.32}
          speed={1.6}
        />
      </mesh>
      <group ref={heart}>
        <mesh>
          <sphereGeometry args={[1, 48, 48]} />
          <meshStandardMaterial color="#22d3ee" emissive="#14b8a6" emissiveIntensity={1.6} roughness={0.4} />
        </mesh>
        <mesh position={[0.35, -0.3, 0.2]} scale={0.55}>
          <sphereGeometry args={[1, 32, 32]} />
          <meshStandardMaterial color="#c084fc" emissive="#a855f7" emissiveIntensity={1.4} roughness={0.4} />
        </mesh>
        <mesh position={[-0.35, 0.35, -0.1]} scale={0.45}>
          <sphereGeometry args={[1, 32, 32]} />
          <meshStandardMaterial color="#f472b6" emissive="#ec4899" emissiveIntensity={1.2} roughness={0.4} />
        </mesh>
      </group>
      <group rotation={[0.45, 0, 0.18]}>
        <points ref={dust}>
          <bufferGeometry>
            <bufferAttribute attach="attributes-position" count={positions.length / 3} array={positions} itemSize={3} />
          </bufferGeometry>
          <pointsMaterial size={0.025} color="#bae6fd" transparent opacity={0.85} depthWrite={false} blending={THREE.AdditiveBlending} />
        </points>
      </group>
    </group>
  );
}

function Rig() {
  const world = useRef();
  const finSpot = useRef();
  const { viewport, camera } = useThree();
  const wide = viewport.width > 7;
  useFrame((state, dt) => {
    const p = scrollProgress();
    world.current.rotation.y += dt * 0.12;
    world.current.rotation.x = THREE.MathUtils.lerp(world.current.rotation.x, p * 0.6, 0.05);
    // right of the hero + features, left of "how it works", centre at the end
    const targetX = !wide ? 0 : p < 0.45 ? 1.9 : p < 0.8 ? -2.1 : 0;
    finSpot.current.position.x = THREE.MathUtils.lerp(finSpot.current.position.x, targetX, 0.05);
    finSpot.current.position.y = THREE.MathUtils.lerp(finSpot.current.position.y, wide ? 0 : 1.2 - p * 1.5, 0.05);
    camera.position.z = THREE.MathUtils.lerp(camera.position.z, 7.5 - p * 1.5, 0.05);
  });
  return (
    <group ref={finSpot} position={[wide ? 1.9 : 0, 0, 0]}>
      <Float speed={1.6} rotationIntensity={0.25} floatIntensity={0.8}>
        <Core />
      </Float>
      <group ref={world}>
        {Array.from({ length: 6 }, (_, i) => <Page key={i} index={i} total={6} radius={2.6} />)}
        <mesh rotation={[Math.PI / 2.3, 0, 0]}>
          <torusGeometry args={[2.1, 0.012, 16, 128]} />
          <meshStandardMaterial color="#5eead4" emissive="#5eead4" emissiveIntensity={2} />
        </mesh>
        <mesh rotation={[Math.PI / 1.7, 0.4, 0]}>
          <torusGeometry args={[1.75, 0.008, 16, 128]} />
          <meshStandardMaterial color="#a78bfa" emissive="#a78bfa" emissiveIntensity={2} />
        </mesh>
      </group>
    </group>
  );
}

export default function Scene3D() {
  return (
    <div className="scene3d" aria-hidden="true">
      <Canvas dpr={[1, 1.6]} camera={{ position: [0, 0, 7.5], fov: 45 }} gl={{ antialias: true, alpha: true }}>
        <ambientLight intensity={0.5} />
        <directionalLight position={[4, 5, 6]} intensity={1.4} />
        <pointLight position={[-4, -2, 3]} intensity={30} color="#a78bfa" />
        <pointLight position={[4, 2, 2]} intensity={25} color="#5eead4" />
        <Environment resolution={256}>
          <color attach="background" args={["#0b1026"]} />
          <Lightformer form="circle" intensity={3} color="#5eead4" position={[-4, 6, 3]} scale={7} />
          <Lightformer form="circle" intensity={2.5} color="#a78bfa" position={[-8, -2, -2]} scale={8} />
          <Lightformer form="circle" intensity={2.5} color="#f472b6" position={[6, -5, -3]} scale={7} />
          <Lightformer intensity={1.5} color="#38bdf8" position={[0, 0, -9]} scale={[20, 20, 1]} />
        </Environment>
        <Rig />
        <Sparkles count={90} scale={[14, 8, 6]} size={2.2} speed={0.35} color="#bae6fd" opacity={0.7} />
      </Canvas>
    </div>
  );
}