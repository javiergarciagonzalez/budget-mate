import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, type ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { BoardPiece } from '../types/chess';
import { SculptedChessPiece } from './ChessPieces3D';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

function squareToWorld(square: string): [number, number] {
  const fIdx = FILES.indexOf(square[0] as (typeof FILES)[number]);
  const rIdx = RANKS.indexOf(square[1] as (typeof RANKS)[number]);
  return [fIdx - 3.5, rIdx - 3.5];
}

/**
 * Attaches a procedural Three.js RoomEnvironment HDR softbox map
 * so ceramic and anodized materials have authentic studio reflections
 * with zero external CDN requests.
 */
const StudioEnvironment: React.FC = () => {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const envScene = new RoomEnvironment();
    const renderTarget = pmrem.fromScene(envScene, 0.04);
    scene.environment = renderTarget.texture;
    scene.environmentIntensity = 0.65;
    return () => {
      scene.environment = null;
      renderTarget.dispose();
      envScene.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
};

interface AnimatedPieceProps {
  piece: BoardPiece;
  isSelected: boolean;
  onSelect: (square: string) => void;
  pointerDownRef: React.MutableRefObject<{ x: number; y: number }>;
}

const AnimatedPiece: React.FC<AnimatedPieceProps> = ({
  piece,
  isSelected,
  onSelect,
  pointerDownRef,
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const [targetX, targetZ] = squareToWorld(piece.square);
  const targetY = isSelected ? 0.28 : 0.04;
  const initialized = useRef(false);

  useFrame((_, delta) => {
    const g = groupRef.current;
    if (!g) return;
    if (!initialized.current) {
      g.position.set(targetX, piece.fixed ? 0.04 : 0.38, targetZ);
      initialized.current = true;
      return;
    }
    const speed = Math.min(1, delta * 15);
    g.position.x = THREE.MathUtils.lerp(g.position.x, targetX, speed);
    g.position.y = THREE.MathUtils.lerp(g.position.y, targetY, speed);
    g.position.z = THREE.MathUtils.lerp(g.position.z, targetZ, speed);
  });

  const handlePointerDown = (e: ThreeEvent<PointerEvent>) => {
    pointerDownRef.current = { x: e.clientX, y: e.clientY };
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    const dx = e.clientX - pointerDownRef.current.x;
    const dy = e.clientY - pointerDownRef.current.y;
    if (Math.hypot(dx, dy) < 8) {
      onSelect(piece.square);
    }
  };

  return (
    <group ref={groupRef} onPointerDown={handlePointerDown} onClick={handleClick}>
      <SculptedChessPiece
        type={piece.type}
        color={piece.color}
        isPurchased={!piece.fixed && piece.color === 'w'}
        isSelected={isSelected}
      />
    </group>
  );
};

function createModernMonolithRimTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Matte anodized graphite rim
  ctx.fillStyle = '#1E222A';
  ctx.fillRect(0, 0, size, size);

  // Board is 8.0 inside 8.56 rim -> margin = 0.28 / 8.56 * 1024 ≈ 33.5px
  const margin = (0.28 / 8.56) * size;
  const inner = size - margin * 2;
  const cell = inner / 8;

  ctx.fillStyle = '#94A3B8';
  ctx.font = '600 18px system-ui, -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < 8; i++) {
    const fileX = margin + cell * (i + 0.5);
    ctx.fillText(FILES[i].toUpperCase(), fileX, size - margin * 0.48);
    const rankY = margin + cell * (i + 0.5);
    ctx.fillText(RANKS[i], margin * 0.48, rankY);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

interface CameraRigProps {
  viewMode: '3d' | 'top';
  controlsRef: React.RefObject<OrbitControlsImpl | null>;
}

const CameraRig: React.FC<CameraRigProps> = ({ viewMode, controlsRef }) => {
  const { camera, size } = useThree();
  const prevState = useRef<string>('');
  const transitioning = useRef(true);

  const aspect = size.width / Math.max(1, size.height);
  // Mathematically verified telephoto distance so all 4 corners have crisp breathing room
  const fitScale = aspect < 1.0 ? 1.0 / Math.max(0.72, aspect) : 1.0;

  const stateKey = `${viewMode}-${fitScale.toFixed(2)}`;
  useEffect(() => {
    if (prevState.current !== stateKey) {
      prevState.current = stateKey;
      transitioning.current = true;
    }
  }, [stateKey]);

  useFrame((_, delta) => {
    if (!transitioning.current) return;

    const targetPos =
      viewMode === 'top'
        ? new THREE.Vector3(0, 20.8 * fitScale, 0.25)
        : new THREE.Vector3(0, 16.4 * fitScale, 13.0 * fitScale);
    const lookTarget = new THREE.Vector3(0, 0.05, viewMode === 'top' ? 0 : 0.22);

    camera.position.lerp(targetPos, Math.min(1, delta * 8));
    if (controlsRef.current) {
      controlsRef.current.target.lerp(lookTarget, Math.min(1, delta * 8));
      controlsRef.current.update();
    }

    if (camera.position.distanceTo(targetPos) < 0.05) {
      camera.position.copy(targetPos);
      if (controlsRef.current) {
        controlsRef.current.target.copy(lookTarget);
        controlsRef.current.update();
      }
      transitioning.current = false;
    }
  });

  return null;
};

export interface ChessScene3DProps {
  pieces: BoardPiece[];
  forbiddenSquares?: string[];
  selectedSquare: string | null;
  legalTargetSquares: Set<string>;
  lastMove: { from: string; to: string } | null;
  checkSquare: string | null;
  mode: 'setup' | 'playing' | 'won' | 'lost';
  viewMode: '3d' | 'top';
  onToggleViewMode: () => void;
  onSquareClick: (square: string) => void;
}

export const ChessScene3D: React.FC<ChessScene3DProps> = ({
  pieces,
  forbiddenSquares = [],
  selectedSquare,
  legalTargetSquares,
  lastMove,
  checkSquare,
  mode,
  viewMode,
  onToggleViewMode,
  onSquareClick,
}) => {
  const pointerDownRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  const rimTexture = useMemo(() => createModernMonolithRimTexture(), []);
  const forbiddenSet = useMemo(() => new Set(forbiddenSquares), [forbiddenSquares]);
  const occupiedMap = useMemo(() => {
    const m = new Map<string, BoardPiece>();
    for (const p of pieces) m.set(p.square, p);
    return m;
  }, [pieces]);

  const squares = useMemo(() => {
    const list: Array<{
      square: string;
      x: number;
      z: number;
      isLight: boolean;
    }> = [];
    RANKS.forEach((rank, rIdx) => {
      FILES.forEach((file, fIdx) => {
        list.push({
          square: `${file}${rank}`,
          x: fIdx - 3.5,
          z: rIdx - 3.5,
          isLight: (rIdx + fIdx) % 2 === 0,
        });
      });
    });
    return list;
  }, []);

  return (
    <div className="relative w-full aspect-square sm:aspect-[11/10] max-w-[520px] mx-auto rounded-3xl overflow-hidden bg-gradient-to-b from-[#E8ECF2] to-[#DFE4EC] border border-[#D5DCE6] shadow-[0_12px_36px_rgba(15,23,42,0.08)]">
      {/* Floating View Switcher Pill inside Viewport */}
      <button
        type="button"
        onClick={onToggleViewMode}
        className="absolute top-3 right-3 z-10 px-3 py-1.5 rounded-full bg-white/90 hover:bg-white backdrop-blur-md border border-slate-200/80 shadow-sm text-xs font-semibold text-slate-800 transition cursor-pointer"
      >
        {viewMode === '3d' ? 'Vista 2D' : 'Vista 3D'}
      </button>

      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 16.4, 13.0], fov: 30, near: 0.5, far: 90 }}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.04,
        }}
      >
        <color attach="background" args={['#E6EAF1']} />
        <StudioEnvironment />

        {/* Soft daylight architectural lighting */}
        <ambientLight intensity={0.45} color="#ffffff" />
        <directionalLight
          position={[6, 14, 8]}
          intensity={1.35}
          color="#fffcf7"
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-camera-near={2}
          shadow-camera-far={34}
          shadow-camera-left={-5.5}
          shadow-camera-right={5.5}
          shadow-camera-top={5.5}
          shadow-camera-bottom={-5.5}
          shadow-bias={-0.0004}
        />
        <directionalLight position={[-6, 9, -6]} intensity={0.5} color="#dce6ff" />

        <CameraRig viewMode={viewMode} controlsRef={controlsRef} />

        {/* Zoom disabled so touch/wheel never warps framing; smooth subtle tilt enabled */}
        <OrbitControls
          ref={controlsRef}
          enablePan={false}
          enableZoom={false}
          minPolarAngle={0.05}
          maxPolarAngle={0.98}
          minAzimuthAngle={-0.42}
          maxAzimuthAngle={0.42}
          rotateSpeed={0.45}
          dampingFactor={0.1}
          enableDamping
        />

        {/* Sleek Anodized Graphite Board Monolith */}
        <mesh position={[0, -0.15, 0]} receiveShadow castShadow>
          <boxGeometry args={[8.56, 0.28, 8.56]} />
          <meshStandardMaterial map={rimTexture} roughness={0.38} metalness={0.15} />
        </mesh>

        {/* 64 Precision Architectural Stone Tiles */}
        <group>
          {squares.map(({ square, x, z, isLight }) => {
            const isSelected = selectedSquare === square;
            const isLegal = legalTargetSquares.has(square);
            const isLast =
              lastMove && (lastMove.from === square || lastMove.to === square);
            const isCheck = checkSquare === square;
            const isForbidden = mode === 'setup' && forbiddenSet.has(square);
            const hasPiece = occupiedMap.has(square);

            // Clean glacier alabaster & cool Nordic slate
            let tileColor = isLight ? '#F5F7FA' : '#94A0B4';
            if (isLast) {
              tileColor = isLight ? '#DBE4FF' : '#748FFC';
            }
            if (isSelected) {
              tileColor = '#4C6EF5';
            }
            if (isCheck) {
              tileColor = '#E5484D';
            }

            return (
              <group key={square} position={[x, 0, z]}>
                <mesh
                  receiveShadow
                  onPointerDown={(e) => {
                    pointerDownRef.current = { x: e.clientX, y: e.clientY };
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    const dx = e.clientX - pointerDownRef.current.x;
                    const dy = e.clientY - pointerDownRef.current.y;
                    if (Math.hypot(dx, dy) < 8) {
                      onSquareClick(square);
                    }
                  }}
                >
                  <boxGeometry args={[0.982, 0.08, 0.982]} />
                  <meshPhysicalMaterial
                    color={tileColor}
                    roughness={isLight ? 0.3 : 0.36}
                    metalness={0.04}
                    clearcoat={0.12}
                  />
                </mesh>

                {/* Guarded square subtle coral cross during setup */}
                {isForbidden && !hasPiece && (
                  <group position={[0, 0.044, 0]}>
                    <mesh rotation={[0, Math.PI / 4, 0]}>
                      <boxGeometry args={[0.44, 0.008, 0.048]} />
                      <meshBasicMaterial color="#E5484D" />
                    </mesh>
                    <mesh rotation={[0, -Math.PI / 4, 0]}>
                      <boxGeometry args={[0.44, 0.008, 0.048]} />
                      <meshBasicMaterial color="#E5484D" />
                    </mesh>
                  </group>
                )}

                {/* Legal target dot */}
                {isLegal && !hasPiece && (
                  <mesh position={[0, 0.05, 0]}>
                    <cylinderGeometry args={[0.13, 0.13, 0.018, 28]} />
                    <meshBasicMaterial color="#2B4ACB" />
                  </mesh>
                )}

                {/* Legal capture ring */}
                {isLegal && hasPiece && (
                  <mesh position={[0, 0.048, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[0.37, 0.44, 32]} />
                    <meshBasicMaterial color="#2B4ACB" side={THREE.DoubleSide} />
                  </mesh>
                )}
              </group>
            );
          })}
        </group>

        {/* Sculpted Ceramic & Graphite Pieces */}
        <group>
          {pieces.map((p) => (
            <AnimatedPiece
              key={`${p.color}-${p.type}-${p.fixed ? 'fix' : 'buy'}-${p.square}`}
              piece={p}
              isSelected={selectedSquare === p.square}
              onSelect={onSquareClick}
              pointerDownRef={pointerDownRef}
            />
          ))}
        </group>

        {/* Soft ambient shadow under monolith */}
        <ContactShadows
          position={[0, -0.29, 0]}
          opacity={0.28}
          scale={11.5}
          blur={2.4}
          far={3.5}
        />
      </Canvas>
    </div>
  );
};
