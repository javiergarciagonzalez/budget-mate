import React, { useEffect, useMemo, useRef } from 'react';
import { Canvas, type ThreeEvent, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, OrbitControls } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import type { BoardPiece } from '../types/chess';
import { SculptedChessPiece } from './ChessPieces3D';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

function squareToWorld(square: string): [number, number] {
  const fIdx = FILES.indexOf(square[0] as (typeof FILES)[number]);
  const rIdx = RANKS.indexOf(square[1] as (typeof RANKS)[number]);
  // Center of 8x8 board is (0, 0); a8 is (-3.5, -3.5), h1 is (+3.5, +3.5)
  return [fIdx - 3.5, rIdx - 3.5];
}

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
      g.position.set(targetX, piece.fixed ? 0.04 : 0.42, targetZ);
      initialized.current = true;
      return;
    }
    const speed = Math.min(1, delta * 14);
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
    <group
      ref={groupRef}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
    >
      <SculptedChessPiece
        type={piece.type}
        color={piece.color}
        isPurchased={!piece.fixed && piece.color === 'w'}
        isSelected={isSelected}
      />
    </group>
  );
};

function createCoordinateFrameTexture(): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Rich smoked walnut base
  ctx.fillStyle = '#261810';
  ctx.fillRect(0, 0, size, size);

  // Subtle wood grain lines
  ctx.strokeStyle = 'rgba(255, 225, 185, 0.03)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 90; i++) {
    const y = (i / 90) * size;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(size * 0.33, y + 6, size * 0.66, y - 6, size, y);
    ctx.stroke();
  }

  // Board occupies 8.0 / 9.0 of the frame -> margin = 0.5 / 9.0 * 1024 ≈ 57px
  const margin = (0.5 / 9.0) * size;
  const inner = size - margin * 2;
  const cell = inner / 8;

  ctx.fillStyle = '#C99E52';
  ctx.font = '600 22px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < 8; i++) {
    const fileX = margin + cell * (i + 0.5);
    // Bottom files (a-h)
    ctx.fillText(FILES[i], fileX, size - margin * 0.46);
    // Left ranks (8-1)
    const rankY = margin + cell * (i + 0.5);
    ctx.fillText(RANKS[i], margin * 0.46, rankY);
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
  const prevMode = useRef<'3d' | 'top' | null>(null);
  const transitioning = useRef(true);

  const aspect = size.width / Math.max(1, size.height);
  // Scale distance cleanly on narrow portrait screens so board never clips
  const fitScale = aspect < 0.98 ? Math.min(1.36, 0.98 / Math.max(0.68, aspect)) : 1.0;

  useEffect(() => {
    if (prevMode.current !== viewMode) {
      prevMode.current = viewMode;
      transitioning.current = true;
    }
  }, [viewMode]);

  useFrame((_, delta) => {
    if (!transitioning.current) return;

    const targetPos =
      viewMode === 'top'
        ? new THREE.Vector3(0, 11.4 * fitScale, 0.35)
        : new THREE.Vector3(0, 7.35 * fitScale, 6.45 * fitScale);

    camera.position.lerp(targetPos, Math.min(1, delta * 7));
    if (controlsRef.current) {
      controlsRef.current.target.lerp(new THREE.Vector3(0, 0.05, 0.15), Math.min(1, delta * 7));
      controlsRef.current.update();
    }

    if (camera.position.distanceTo(targetPos) < 0.04) {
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
  onSquareClick,
}) => {
  const pointerDownRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  const frameTexture = useMemo(() => createCoordinateFrameTexture(), []);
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
    <div className="relative w-full aspect-[10/10] sm:aspect-[11/10] max-w-[540px] mx-auto rounded-2xl overflow-hidden shadow-[0_24px_60px_rgba(0,0,0,0.55)] border border-[#3a2a1e]/80 bg-[#111c16]">
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{ position: [0, 7.8, 6.8], fov: 38, near: 0.1, far: 60 }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping, toneMappingExposure: 1.08 }}
      >
        <color attach="background" args={['#111c16']} />
        <fog attach="fog" args={['#111c16', 18, 30]} />

        {/* Warm architectural club lighting (100% procedural, zero CDN dependencies) */}
        <ambientLight intensity={0.55} color="#f5efe6" />
        <hemisphereLight args={['#fff5e4', '#16281f', 0.65]} />
        <directionalLight
          position={[5.5, 11, 6.5]}
          intensity={1.75}
          color="#fff4e0"
          castShadow
          shadow-mapSize-width={1024}
          shadow-mapSize-height={1024}
          shadow-camera-near={1}
          shadow-camera-far={26}
          shadow-camera-left={-6}
          shadow-camera-right={6}
          shadow-camera-top={6}
          shadow-camera-bottom={-6}
          shadow-bias={-0.0005}
        />
        {/* Rim light from behind black's side to sculpt dark ebony pieces */}
        <directionalLight position={[-5, 6, -7]} intensity={0.75} color="#d6e4ff" />
        <pointLight position={[0, 5, 0]} intensity={0.35} color="#ffdca8" />

        <CameraRig viewMode={viewMode} controlsRef={controlsRef} />

        <OrbitControls
          ref={controlsRef}
          enablePan={false}
          enableZoom={true}
          minDistance={6.8}
          maxDistance={15}
          minPolarAngle={0.05}
          maxPolarAngle={1.12}
          minAzimuthAngle={-0.65}
          maxAzimuthAngle={0.65}
          rotateSpeed={0.55}
          dampingFactor={0.08}
          enableDamping
        />

        {/* Tournament Baize Table Surface */}
        <mesh position={[0, -0.36, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[40, 40]} />
          <meshStandardMaterial color="#122019" roughness={0.92} metalness={0.02} />
        </mesh>

        {/* Outer Smoked Walnut Board Casing with Coordinate Rim */}
        <mesh position={[0, -0.17, 0]} receiveShadow castShadow>
          <boxGeometry args={[9.0, 0.34, 9.0]} />
          <meshStandardMaterial map={frameTexture} roughness={0.44} metalness={0.06} />
        </mesh>

        {/* Hairline Inlaid Brass Trim around the 8x8 Marquetry Field */}
        <mesh position={[0, -0.015, 0]} receiveShadow>
          <boxGeometry args={[8.12, 0.06, 8.12]} />
          <meshStandardMaterial color="#B88B3A" metalness={0.82} roughness={0.28} />
        </mesh>

        {/* 64 Marquetry Wood Squares */}
        <group>
          {squares.map(({ square, x, z, isLight }) => {
            const isSelected = selectedSquare === square;
            const isLegal = legalTargetSquares.has(square);
            const isLast =
              lastMove && (lastMove.from === square || lastMove.to === square);
            const isCheck = checkSquare === square;
            const isForbidden = mode === 'setup' && forbiddenSet.has(square);
            const hasPiece = occupiedMap.has(square);

            let tileColor = isLight ? '#E0CAA5' : '#734B32';
            if (isLast) {
              tileColor = isLight ? '#E8CE7A' : '#9B782E';
            }
            if (isSelected) {
              tileColor = '#D9A441';
            }
            if (isCheck) {
              tileColor = '#A82828';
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
                  <boxGeometry args={[0.978, 0.08, 0.978]} />
                  <meshStandardMaterial
                    color={tileColor}
                    roughness={isLight ? 0.42 : 0.48}
                    metalness={0.04}
                  />
                </mesh>

                {/* Forbidden / Guarded square brass-crimson cross inlay during setup */}
                {isForbidden && !hasPiece && (
                  <group position={[0, 0.043, 0]}>
                    <mesh rotation={[0, Math.PI / 4, 0]}>
                      <boxGeometry args={[0.52, 0.008, 0.055]} />
                      <meshStandardMaterial color="#9E2B25" roughness={0.4} />
                    </mesh>
                    <mesh rotation={[0, -Math.PI / 4, 0]}>
                      <boxGeometry args={[0.52, 0.008, 0.055]} />
                      <meshStandardMaterial color="#9E2B25" roughness={0.4} />
                    </mesh>
                  </group>
                )}

                {/* Legal move marker: brushed brass disc or capture ring */}
                {isLegal && !hasPiece && (
                  <mesh position={[0, 0.05, 0]}>
                    <cylinderGeometry args={[0.14, 0.14, 0.018, 24]} />
                    <meshStandardMaterial
                      color="#D4A64A"
                      metalness={0.78}
                      roughness={0.25}
                    />
                  </mesh>
                )}

                {isLegal && hasPiece && (
                  <mesh position={[0, 0.048, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <ringGeometry args={[0.37, 0.45, 32]} />
                    <meshStandardMaterial
                      color="#D4A64A"
                      metalness={0.8}
                      roughness={0.25}
                      side={THREE.DoubleSide}
                    />
                  </mesh>
                )}
              </group>
            );
          })}
        </group>

        {/* Sculpted 3D Chess Pieces */}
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

        <ContactShadows
          position={[0, 0.042, 0]}
          opacity={0.38}
          scale={9}
          blur={1.8}
          far={2.5}
        />
      </Canvas>
    </div>
  );
};
