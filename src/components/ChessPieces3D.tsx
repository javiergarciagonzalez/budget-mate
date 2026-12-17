import React, { useMemo } from 'react';
import * as THREE from 'three';
import type { PieceColor, PieceType } from '../types/chess';

function buildLathe(points: Array<[number, number]>, segments = 48): THREE.LatheGeometry {
  const vecs = points.map(([r, y]) => new THREE.Vector2(r, y));
  const geom = new THREE.LatheGeometry(vecs, segments);
  geom.computeVertexNormals();
  return geom;
}

function buildModernistKnightHead(): THREE.BufferGeometry {
  // Contemporary Scandinavian minimalist knight silhouette
  const shape = new THREE.Shape();
  shape.moveTo(-0.13, 0.22);
  shape.bezierCurveTo(-0.20, 0.40, -0.19, 0.66, -0.05, 0.82);
  shape.lineTo(-0.01, 0.90);
  shape.lineTo(0.05, 0.83);
  shape.bezierCurveTo(0.13, 0.76, 0.21, 0.64, 0.23, 0.53);
  shape.lineTo(0.19, 0.46);
  shape.lineTo(0.08, 0.48);
  shape.bezierCurveTo(0.05, 0.38, 0.10, 0.29, 0.12, 0.22);
  shape.closePath();

  const extrude = new THREE.ExtrudeGeometry(shape, {
    depth: 0.12,
    bevelEnabled: true,
    bevelThickness: 0.034,
    bevelSize: 0.026,
    bevelSegments: 6,
    curveSegments: 28,
  });
  extrude.translate(0, 0, -0.06);
  extrude.rotateY(Math.PI / 2);
  extrude.computeVertexNormals();
  return extrude;
}

interface Piece3DProps {
  type: PieceType;
  color: PieceColor;
  /** Purchased pieces feature a Klein Cobalt anodized base ring */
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
    const baseRing = new THREE.CylinderGeometry(0.32, 0.335, 0.055, 44);
    baseRing.translate(0, 0.0275, 0);

    const pawnLathe = buildLathe([
      [0.0, 0.05],
      [0.305, 0.05],
      [0.295, 0.11],
      [0.21, 0.16],
      [0.13, 0.31],
      [0.105, 0.47],
      [0.155, 0.495],
      [0.10, 0.52],
      [0.0, 0.52],
    ]);

    const knightBase = buildLathe([
      [0.0, 0.05],
      [0.315, 0.05],
      [0.305, 0.11],
      [0.22, 0.17],
      [0.17, 0.23],
      [0.0, 0.23],
    ]);
    const knightHead = buildModernistKnightHead();

    const bishopLathe = buildLathe([
      [0.0, 0.05],
      [0.315, 0.05],
      [0.305, 0.11],
      [0.21, 0.17],
      [0.125, 0.38],
      [0.095, 0.56],
      [0.16, 0.585],
      [0.115, 0.615],
      [0.175, 0.74],
      [0.14, 0.87],
      [0.045, 0.95],
      [0.0, 0.96],
    ]);

    const rookLathe = buildLathe([
      [0.0, 0.05],
      [0.32, 0.05],
      [0.31, 0.11],
      [0.23, 0.17],
      [0.175, 0.42],
      [0.165, 0.63],
      [0.22, 0.67],
      [0.22, 0.81],
      [0.155, 0.81],
      [0.155, 0.75],
      [0.0, 0.75],
    ]);

    const queenLathe = buildLathe([
      [0.0, 0.05],
      [0.33, 0.05],
      [0.32, 0.11],
      [0.23, 0.18],
      [0.135, 0.46],
      [0.105, 0.70],
      [0.18, 0.735],
      [0.125, 0.77],
      [0.21, 0.97],
      [0.14, 0.94],
      [0.0, 0.91],
    ]);

    const kingLathe = buildLathe([
      [0.0, 0.05],
      [0.34, 0.05],
      [0.33, 0.12],
      [0.24, 0.19],
      [0.145, 0.50],
      [0.115, 0.76],
      [0.19, 0.795],
      [0.135, 0.835],
      [0.20, 1.03],
      [0.11, 1.06],
      [0.0, 1.06],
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
  // Pure matte ceramic white vs anodized obsidian graphite
  const bodyColor = isWhite ? '#FFFFFF' : '#1E222B';
  const emissive = isSelected ? '#2B4ACB' : '#000000';

  const bodyMaterial = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: bodyColor,
        roughness: isWhite ? 0.24 : 0.28,
        metalness: isWhite ? 0.02 : 0.12,
        clearcoat: 0.35,
        clearcoatRoughness: 0.28,
        emissive,
        emissiveIntensity: isSelected ? 0.22 : 0,
      }),
    [bodyColor, isWhite, emissive, isSelected]
  );

  const collarMaterial = useMemo(() => {
    if (isPurchased) {
      // Signature Klein Cobalt anodized aluminum ring on purchased pieces
      return new THREE.MeshStandardMaterial({
        color: '#2B4ACB',
        metalness: 0.45,
        roughness: 0.26,
      });
    }
    return new THREE.MeshStandardMaterial({
      color: isWhite ? '#94A3B8' : '#0F1116',
      metalness: 0.3,
      roughness: 0.45,
    });
  }, [isPurchased, isWhite]);

  const knightRotationY = isWhite ? Math.PI + 0.2 : -0.2;

  return (
    <group>
      <mesh geometry={geometries.baseRing} material={collarMaterial} castShadow receiveShadow />

      {type === 'p' && (
        <>
          <mesh geometry={geometries.pawnLathe} material={bodyMaterial} castShadow receiveShadow />
          <mesh position={[0, 0.625, 0]} material={bodyMaterial} castShadow receiveShadow>
            <sphereGeometry args={[0.14, 32, 32]} />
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
          <mesh position={[0, 1.0, 0]} material={collarMaterial} castShadow>
            <sphereGeometry args={[0.046, 24, 24]} />
          </mesh>
        </>
      )}

      {type === 'r' && (
        <mesh geometry={geometries.rookLathe} material={bodyMaterial} castShadow receiveShadow />
      )}

      {type === 'q' && (
        <>
          <mesh geometry={geometries.queenLathe} material={bodyMaterial} castShadow receiveShadow />
          <mesh position={[0, 0.99, 0]} material={collarMaterial} castShadow>
            <sphereGeometry args={[0.07, 24, 24]} />
          </mesh>
        </>
      )}

      {type === 'k' && (
        <>
          <mesh geometry={geometries.kingLathe} material={bodyMaterial} castShadow receiveShadow />
          <mesh position={[0, 1.14, 0]} material={collarMaterial} castShadow>
            <boxGeometry args={[0.05, 0.16, 0.05]} />
          </mesh>
          <mesh position={[0, 1.155, 0]} material={collarMaterial} castShadow>
            <boxGeometry args={[0.135, 0.048, 0.05]} />
          </mesh>
        </>
      )}
    </group>
  );
};
