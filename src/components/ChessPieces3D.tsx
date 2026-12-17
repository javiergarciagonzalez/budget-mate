import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { PieceColor, PieceType } from '../types/chess';

function buildLathe(points: Array<[number, number]>, segments = 44): THREE.LatheGeometry {
  const vecs = points.map(([r, y]) => new THREE.Vector2(r, y));
  const geom = new THREE.LatheGeometry(vecs, segments);
  geom.computeVertexNormals();
  return geom;
}

function buildModernistKnightHead(): THREE.BufferGeometry {
  // Architectural Nordic/Bauhaus knight profile:
  // Clean sweeping neck spine, crisp ear tip, sloped brow, tapered muzzle, graceful throat.
  const shape = new THREE.Shape();
  shape.moveTo(-0.14, 0.24);
  // Back spine sweeping up to the ear
  shape.bezierCurveTo(-0.21, 0.42, -0.20, 0.68, -0.06, 0.84);
  // Crisp ear peak
  shape.lineTo(-0.02, 0.92);
  shape.lineTo(0.04, 0.85);
  // Sloping forehead down to the muzzle
  shape.bezierCurveTo(0.12, 0.78, 0.21, 0.65, 0.24, 0.54);
  // Crisp geometric muzzle tip & jaw
  shape.lineTo(0.20, 0.47);
  shape.lineTo(0.09, 0.49);
  // Concave throat back to the collar
  shape.bezierCurveTo(0.06, 0.39, 0.11, 0.30, 0.13, 0.24);
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: 0.13,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.028,
    bevelSegments: 5,
    curveSegments: 24,
  });
  // Center along Z (extrusion depth) then rotate so muzzle faces along Z axis
  extrude.translate(0, 0, -0.065);
  extrude.rotateY(Math.PI / 2);
  extrude.computeVertexNormals();
  return extrude;
}

interface Piece3DProps {
  type: PieceType;
  color: PieceColor;
  /** Purchased pieces wear a burnished brass collar ring; fixed pieces wear dark felt */
  isPurchased?: boolean;
  isSelected?: boolean;
}

export const SculptedChessPiece: React.FC<Piece3DProps> = ({
  type,
  color,
  isPurchased = false,
  isSelected = false,
}) => {
  const geometries = useMemo(() => {
    const baseRing = new THREE.CylinderGeometry(0.325, 0.34, 0.055, 40);
    baseRing.translate(0, 0.0275, 0);

    const pawnLathe = buildLathe([
      [0.0, 0.05],
      [0.31, 0.05],
      [0.30, 0.11],
      [0.22, 0.16],
      [0.14, 0.30],
      [0.11, 0.46],
      [0.17, 0.49],
      [0.11, 0.52],
      [0.0, 0.52],
    ]);

    const knightBase = buildLathe([
      [0.0, 0.05],
      [0.32, 0.05],
      [0.31, 0.12],
      [0.23, 0.18],
      [0.18, 0.25],
      [0.0, 0.25],
    ]);
    const knightHead = buildModernistKnightHead();

    const bishopLathe = buildLathe([
      [0.0, 0.05],
      [0.32, 0.05],
      [0.31, 0.12],
      [0.22, 0.18],
      [0.13, 0.38],
      [0.10, 0.56],
      [0.17, 0.59],
      [0.12, 0.62],
      [0.18, 0.74],
      [0.15, 0.87],
      [0.05, 0.96],
      [0.0, 0.97],
    ]);

    const rookLathe = buildLathe([
      [0.0, 0.05],
      [0.33, 0.05],
      [0.32, 0.12],
      [0.24, 0.18],
      [0.18, 0.42],
      [0.17, 0.62],
      [0.23, 0.67],
      [0.23, 0.82],
      [0.16, 0.82],
      [0.16, 0.75],
      [0.0, 0.75],
    ]);

    const queenLathe = buildLathe([
      [0.0, 0.05],
      [0.34, 0.05],
      [0.33, 0.12],
      [0.24, 0.19],
      [0.14, 0.46],
      [0.11, 0.70],
      [0.19, 0.74],
      [0.13, 0.78],
      [0.22, 0.98],
      [0.15, 0.95],
      [0.0, 0.92],
    ]);

    const kingLathe = buildLathe([
      [0.0, 0.05],
      [0.35, 0.05],
      [0.34, 0.13],
      [0.25, 0.20],
      [0.15, 0.50],
      [0.12, 0.76],
      [0.20, 0.80],
      [0.14, 0.84],
      [0.21, 1.04],
      [0.12, 1.07],
      [0.0, 1.07],
    ]);

    return {
      baseRing,
      pawnLathe,
      knightBase,
      knightHead,
      bishopLathe,
      rookLathe,
      queenLathe,
      kingLathe,
    };
  }, []);

  const isWhite = color === 'w';
  const bodyColor = isWhite ? '#F1EAE0' : '#23262A';
  const emissive = isSelected ? '#6A4E1D' : '#000000';

  const bodyMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: bodyColor,
        roughness: isWhite ? 0.34 : 0.3,
        metalness: isWhite ? 0.03 : 0.08,
        clearcoat: 0.22,
        clearcoatRoughness: 0.36,
        emissive,
        emissiveIntensity: isSelected ? 0.35 : 0,
      }),
    [bodyColor, isWhite, emissive, isSelected]
  );

  const collarMaterial = useMemo(() => {
    if (isPurchased) {
      return new THREE.MeshStandardMaterial({
        color: '#C99A42',
        metalness: 0.86,
        roughness: 0.24,
      });
    }
    return new THREE.MeshStandardMaterial({
      color: isWhite ? '#52463B' : '#111315',
      metalness: 0.25,
      roughness: 0.65,
    });
  }, [isPurchased, isWhite]);

  const knightRotationY = isWhite ? Math.PI + 0.22 : -0.22;

  return (
    <group>
      {/* Base Collar Ring (Brass for purchased pieces, matte dark for fixed pieces) */}
      <mesh geometry={geometries.baseRing} material={collarMaterial} castShadow receiveShadow />

      {type === 'p' && (
        <>
          <mesh geometry={geometries.pawnLathe} material={bodyMaterial} castShadow receiveShadow />
          <mesh position={[0, 0.63, 0]} material={bodyMaterial} castShadow receiveShadow>
            <sphereGeometry args={[0.145, 32, 32]} />
          </mesh>
        </>
      )}

      {type === 'n' && (
        <>
          <mesh geometry={geometries.knightBase} material={bodyMaterial} castShadow receiveShadow />
          <mesh
            geometry={geometries.knightHead}
            material={bodyMaterial}
            rotation={[0, knightRotationY, 0]}
            castShadow
            receiveShadow
          />
        </>
      )}

      {type === 'b' && (
        <>
          <mesh geometry={geometries.bishopLathe} material={bodyMaterial} castShadow receiveShadow />
          {/* Delicate finial pearl */}
          <mesh position={[0, 1.01, 0]} material={collarMaterial} castShadow>
            <sphereGeometry args={[0.048, 24, 24]} />
          </mesh>
        </>
      )}

      {type === 'r' && (
        <mesh geometry={geometries.rookLathe} material={bodyMaterial} castShadow receiveShadow />
      )}

      {type === 'q' && (
        <>
          <mesh geometry={geometries.queenLathe} material={bodyMaterial} castShadow receiveShadow />
          {/* Crown pearl */}
          <mesh position={[0, 1.0, 0]} material={collarMaterial} castShadow>
            <sphereGeometry args={[0.075, 24, 24]} />
          </mesh>
        </>
      )}

      {type === 'k' && (
        <>
          <mesh geometry={geometries.kingLathe} material={bodyMaterial} castShadow receiveShadow />
          {/* Minimalist architectural cross finial */}
          <mesh position={[0, 1.15, 0]} material={collarMaterial} castShadow>
            <boxGeometry args={[0.055, 0.17, 0.055]} />
          </mesh>
          <mesh position={[0, 1.17, 0]} material={collarMaterial} castShadow>
            <boxGeometry args={[0.14, 0.05, 0.055]} />
          </mesh>
        </>
      )}
    </group>
  );
};
