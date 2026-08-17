'use client';

import * as React from 'react';
import * as THREE from 'three';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, OrbitControls, RoundedBox } from '@react-three/drei';
import { Card } from '@urban-assist/ui';
import { pence } from '@urban-assist/lib';
import type { EarningsDayData } from './weekly-earnings-chart';

export interface WeeklyEarningsChart3DProps {
  data: EarningsDayData[];
  title?: string;
  subtitle?: string;
  className?: string;
  variant?: 'compact' | 'full';
  maxPence?: number;
}

const ACCENT = '#f97316';
const INK = '#16262f';
// Floor height for bars (world units out of MAX_BAR_HEIGHT). Zero/low days
// still render as visible nubs instead of vanishing, so the chart never
// looks broken on quiet weeks.
const MIN_BAR_HEIGHT = 0.3;
const MAX_BAR_HEIGHT = 3;

function EarningsBar({
  height,
  x,
  index,
  onHover,
}: {
  height: number;
  x: number;
  index: number;
  onHover: (index: number | null) => void;
}) {
  const meshRef = React.useRef<THREE.Mesh>(null);
  const startRef = React.useRef<number | null>(null);
  const [hovered, setHovered] = React.useState(false);
  const reducedMotionRef = React.useRef(false);

  // Mirrors the house prefers-reduced-motion kill switch: no float or lerp
  // when the user asks for less motion — the hover state still applies, it
  // just snaps instead of animating.
  React.useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    reducedMotionRef.current = mq.matches;
    const onChange = (e: MediaQueryListEvent) => {
      reducedMotionRef.current = e.matches;
    };
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  // Bars grow in from the floor on mount (staggered, ease-out cubic), then
  // settle into a single synchronized subtle bob — no per-bar jitter. Hover
  // still scales the bar in x/z, driven from the render loop (CSS-style, no
  // framer-motion).
  useFrame((state) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    if (reducedMotionRef.current) {
      mesh.scale.y = 1;
      mesh.position.y = 0;
      mesh.scale.x = hovered ? 1.08 : 1;
      mesh.scale.z = hovered ? 1.08 : 1;
      return;
    }
    const t = state.clock.elapsedTime;
    if (startRef.current === null) startRef.current = t;
    const progress = Math.min(Math.max((t - startRef.current - index * 0.09) / 0.55, 0), 1);
    const grown = 1 - Math.pow(1 - progress, 3);
    mesh.scale.y = Math.max(grown, 0.001);
    // Grow from the floor (box is centered at the group origin) + a single
    // synchronized bob shared by every bar so the chart breathes as one.
    mesh.position.y = (height / 2) * (grown - 1) + Math.sin(t * 1.1) * 0.015 * grown;
    const target = hovered ? 1.08 : 1;
    mesh.scale.x += (target - mesh.scale.x) * 0.1;
    mesh.scale.z += (target - mesh.scale.z) * 0.1;
  });

  return (
    <group position={[x, height / 2, 0]}>
      <RoundedBox
        ref={meshRef}
        args={[0.55, height, 0.55]}
        radius={0.05}
        smoothness={4}
        onPointerOver={() => {
          setHovered(true);
          onHover(index);
        }}
        onPointerOut={() => {
          setHovered(false);
          onHover(null);
        }}
      >
        <meshStandardMaterial color={hovered ? INK : ACCENT} metalness={0.05} roughness={0.4} />
      </RoundedBox>
    </group>
  );
}

// Projects the hovered bar's world-space top into screen space every frame so
// the HTML tooltip stays glued to the bar even while the camera rotates.
// Writes straight to the DOM node (no React state churn in the render loop).
function TooltipSync({
  index,
  elRef,
  data,
  computedMax,
}: {
  index: number | null;
  elRef: React.RefObject<HTMLDivElement | null>;
  data: EarningsDayData[];
  computedMax: number;
}) {
  const camera = useThree((s) => s.camera);
  const v = React.useRef(new THREE.Vector3());
  const spacing = 1.25;
  const startX = -((data.length - 1) * spacing) / 2;

  useFrame(() => {
    const el = elRef.current;
    if (!el || index === null || index >= data.length) return;
    const bar = data[index];
    if (!bar) return;
    const height = Math.max((bar.amountPence / Math.max(computedMax, 1)) * MAX_BAR_HEIGHT, MIN_BAR_HEIGHT);
    v.current.set(startX + index * spacing, height, 0).project(camera);
    // Guard against NaN (e.g. a frame where the camera view matrix is not yet
    // updated) so an invalid value never leaks into inline styles.
    if (!Number.isFinite(v.current.x) || !Number.isFinite(v.current.y)) return;
    if (Math.abs(v.current.x) > 1.05 || Math.abs(v.current.y) > 1.05) {
      el.style.opacity = '0';
      return;
    }
    // Clamp so the tooltip never spills outside the chart for edge bars.
    const left = Math.min(Math.max(((v.current.x + 1) / 2) * 100, 6), 94);
    const top = Math.min(Math.max(((1 - v.current.y) / 2) * 100, 12), 88);
    el.style.left = `${left}%`;
    el.style.top = `${top}%`;
    el.style.opacity = '1';
  });

  return null;
}

// Dolleys the camera so the whole bar field fits the container at any aspect
// ratio. OrbitControls re-derives its orbit distance from camera.position
// every update, so moving the camera here behaves as a smooth zoom.
function CameraRig({ z, y }: { z: number; y: number }) {
  const camera = useThree((s) => s.camera);
  const desired = React.useRef({ z, y });
  desired.current = { z, y };
  useFrame(() => {
    camera.position.z += (desired.current.z - camera.position.z) * 0.12;
    camera.position.y += (desired.current.y - camera.position.y) * 0.12;
  });
  return null;
}

function ChartScene({
  data,
  computedMax,
  topOfBars,
  hoveredIndex,
  tooltipRef,
  onHover,
}: {
  data: EarningsDayData[];
  computedMax: number;
  topOfBars: number;
  hoveredIndex: number | null;
  tooltipRef: React.RefObject<HTMLDivElement | null>;
  onHover: (index: number | null) => void;
}) {
  const spacing = 1.25;
  const startX = -((data.length - 1) * spacing) / 2;
  // Camera looks at ~30% of the bars' effective height, not the floor, so the
  // bars fill the canvas vertically instead of sitting in its top half. On
  // quiet weeks (all values at MIN_BAR_HEIGHT) the target drops with them,
  // keeping the stubs centred instead of stranded at the bottom edge.
  const controlsTarget = React.useMemo(() => new THREE.Vector3(0, topOfBars * 0.3, 0), [topOfBars]);

  return (
    <>
      <ambientLight intensity={0.35} />
      <directionalLight position={[4, 6, 5]} intensity={0.8} />
      <directionalLight position={[-3, 2, -4]} intensity={0.35} />
      <pointLight position={[-4, 4, -4]} intensity={0.25} />

      {/* Soft contact shadow grounds the bars instead of a flat void plane */}
      <ContactShadows
        position={[0, 0.01, 0]}
        opacity={0.38}
        scale={9}
        blur={2.2}
        far={3.2}
        resolution={256}
        frames={Infinity}
      />

      {data.map((bar, index) => {
        const height = Math.max(
          (bar.amountPence / Math.max(computedMax, 1)) * MAX_BAR_HEIGHT,
          MIN_BAR_HEIGHT,
        );
        return (
          <EarningsBar
            key={bar.date || bar.day}
            height={height}
            x={startX + index * spacing}
            index={index}
            onHover={onHover}
          />
        );
      })}

      <TooltipSync index={hoveredIndex} elRef={tooltipRef} data={data} computedMax={computedMax} />

      <OrbitControls
        target={controlsTarget}
        enableZoom={false}
        enablePan={false}
        minPolarAngle={Math.PI / 5}
        maxPolarAngle={Math.PI / 2.3}
        minAzimuthAngle={-Math.PI / 5}
        maxAzimuthAngle={Math.PI / 5}
        rotateSpeed={0.6}
      />
    </>
  );
}

export function WeeklyEarningsChart3D({
  data,
  title = 'Weekly earnings',
  subtitle = 'Last 7 days',
  className = '',
  variant = 'compact',
  maxPence,
}: WeeklyEarningsChart3DProps) {
  const isFull = variant === 'full';
  const computedMax = maxPence ?? Math.max(...data.map((d) => d.amountPence), 10000);
  const [webgl, setWebgl] = React.useState<boolean | null>(null);
  const [hoveredIndex, setHoveredIndex] = React.useState<number | null>(null);
  const tooltipRef = React.useRef<HTMLDivElement | null>(null);
  const wrapRef = React.useRef<HTMLDivElement | null>(null);
  const [aspect, setAspect] = React.useState(0);

  // Track the container's aspect ratio so the camera can frame the bars
  // correctly in both variants (the tall "full" card clips the outer bars
  // with a fixed camera).
  React.useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const r = entries[0].contentRect;
      setAspect(r.width > 0 && r.height > 0 ? r.width / r.height : 0);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Peak bar height in world units (0.3 on quiet weeks, up to MAX_BAR_HEIGHT).
  // Computed here so the camera can frame it AND the scene can aim at it.
  const topOfBars = React.useMemo(
    () =>
      Math.max(
        (Math.max(...data.map((d) => d.amountPence)) / Math.max(computedMax, 1)) * MAX_BAR_HEIGHT,
        MIN_BAR_HEIGHT,
      ),
    [data, computedMax],
  );

  // fov 50. Dolly back until the bar field (7.5 wide + margin) fits, with a
  // fixed close-up floor and a far clamp so extreme aspect ratios stay sane.
  // The fit term guarantees the tallest bar never clips at the top edge.
  const cameraZ =
    aspect > 0
      ? Math.min(
          Math.max(
            4.75 / (Math.tan((25 * Math.PI) / 180) * aspect),
            (topOfBars + 0.15) / Math.tan((25 * Math.PI) / 180),
            4.8,
          ),
          9,
        )
      : 5.2;
  const cameraY = 1.5 + cameraZ * 0.18;

  // WebGL probe — devices without it (or with it disabled) get the 2D chart.
  // webgl2 first, single getContext call path so the probe canvas never logs
  // "existing context of a different type".
  React.useEffect(() => {
    let supported = false;
    try {
      const canvas = document.createElement('canvas');
      supported = !!(
        window.WebGLRenderingContext &&
        (canvas.getContext('webgl2') || canvas.getContext('webgl'))
      );
    } catch {
      supported = false;
    }
    setWebgl(supported);
  }, []);

  const hoveredBar = hoveredIndex !== null ? data[hoveredIndex] : null;

  // Shared card shell; the 2D fallback renders the same layout as the original
  // WeeklyEarningsChart so the swap is invisible to users without WebGL.
  return (
    <Card className={`border border-hairline bg-white shadow-card ${isFull ? '!p-6' : 'p-4'} ${className}`}>
      <div className="mb-4 flex items-center justify-between">
        <h3 className="font-display text-xs font-bold uppercase tracking-wider text-ink">{title}</h3>
        {subtitle && <span className="text-xs text-muted">{subtitle}</span>}
      </div>

      {webgl === false ? (
        <div className={isFull ? 'h-48' : 'h-32'}>
          <div className="flex h-full items-end gap-3 border-b border-hairline pb-2">
            {isFull && (
              <div className="flex h-full flex-col justify-between pr-2 font-mono-utility text-[11px] text-muted">
                <span>{pence(computedMax)}</span>
                <span>{pence(Math.round(computedMax / 2))}</span>
                <span>{pence(0)}</span>
              </div>
            )}
            <div className="flex h-full flex-1 items-end justify-between gap-1 sm:gap-2">
              {data.map((bar, index) => (
                <div
                  key={bar.date || bar.day}
                  className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end"
                >
                  <div
                    role="tooltip"
                    className="pointer-events-none absolute -top-8 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 font-mono-utility text-[10px] font-medium text-white opacity-0 shadow-sm transition-opacity duration-fast group-hover:opacity-100"
                  >
                    {pence(bar.amountPence)}
                  </div>
                  <div
                    className="w-full max-w-7 rounded-t bg-accent transition-[height] duration-base ease-out-soft group-hover:bg-ink"
                    style={{
                      height: `${Math.max(bar.heightPercent, 2)}%`,
                      transitionDelay: `${index * 40}ms`,
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
          <div className={`flex justify-between pt-2 font-mono-utility text-[11px] text-muted ${isFull ? 'pl-10' : 'px-1'}`}>
            {data.map((bar) => (
              <span key={bar.date || bar.day} className="flex-1 text-center">
                {bar.day}
              </span>
            ))}
          </div>
        </div>
      ) : (
        <div>
          <div
            ref={wrapRef}
            className={`${isFull ? 'h-64' : 'h-48'} relative w-full max-w-full overflow-hidden`}
          >
            {webgl === null && (
              <div className="absolute inset-0 flex items-center justify-center" role="status" aria-label="Loading chart">
                <div className="h-8 w-8 animate-spin rounded-full border-2 border-accent border-t-transparent" />
              </div>
            )}

            <Canvas camera={{ position: [0, cameraY, cameraZ], fov: 50 }} gl={{ antialias: true, alpha: true }}>
              <CameraRig z={cameraZ} y={cameraY} />
              <ChartScene
                data={data}
                computedMax={computedMax}
                topOfBars={topOfBars}
                hoveredIndex={hoveredIndex}
                tooltipRef={tooltipRef}
                onHover={setHoveredIndex}
              />
            </Canvas>

            {/* Hover tooltip — HTML, repositioned each frame onto the bar's
                projected screen position so it tracks during camera rotation */}
            {hoveredBar && (
              <div
                ref={tooltipRef}
                role="tooltip"
                className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[calc(100%+6px)] whitespace-nowrap rounded-md bg-ink px-2 py-1 font-mono-utility text-[10px] font-medium text-white opacity-0 shadow-sm"
              >
                {hoveredBar.day}: {pence(hoveredBar.amountPence)}
              </div>
            )}

            <div className="pointer-events-none absolute bottom-1 left-0 right-0 text-center">
              <span className="text-[10px] text-muted">Drag to rotate</span>
            </div>
          </div>

          {/* Day labels — HTML row below the canvas so text stays crisp and
              accessible, independent of camera rotation */}
          <div className={`flex justify-between pt-2 font-mono-utility text-[11px] text-muted ${isFull ? 'pl-10' : 'px-1'}`}>
            {data.map((bar) => (
              <span key={bar.date || bar.day} className="flex-1 text-center">
                {bar.day}
              </span>
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
