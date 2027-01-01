import type { CSSProperties } from "react";
import { cn } from "@/lib/utils";
import styles from "./hero-animations.module.css";

// The town along the bottom of the landing page's hero and the portal's welcome banner, after the skyline on the barangay seal.
// Everything stands on y = 200, and the barangay hall is in the middle because narrow screens
// crop the drawing at the sides.

const GROUND = 200;

type WindowProps = {
  x: number;
  y: number;
  width?: number;
  height?: number;
  // Its light goes off and on now and then.
  blinks?: boolean;
};

function Window({ x, y, width = 7, height = 9, blinks = false }: WindowProps) {
  return (
    <rect
      x={x}
      y={y}
      width={width}
      height={height}
      rx={1}
      className={blinks ? `fill-yellow-200/75 ${styles.windowLight}` : "fill-yellow-200/75"}
      // Set by position, so the windows don't all go off together.
      style={blinks ? { animationDelay: `${-(x % 11)}s` } : undefined}
    />
  );
}

function House({ x, width, height }: { x: number; width: number; height: number }) {
  const eaves = GROUND - height;
  return (
    <>
      <path
        d={`M${x} ${GROUND}V${eaves}H${x - 6}L${x + width / 2} ${eaves - width * 0.34}L${x + width + 6} ${eaves}H${x + width}V${GROUND}Z`}
      />
      <Window x={x + width * 0.2} y={eaves + 12} />
      <Window x={x + width * 0.66} y={eaves + 12} blinks={x % 4 === 0} />
    </>
  );
}

function Building({ x, width, height }: { x: number; width: number; height: number }) {
  const top = GROUND - height;
  const columns = Math.floor((width - 10) / 16);
  const rows = Math.ceil((height - 32) / 20);
  return (
    <>
      <rect x={x} y={top} width={width} height={height} />
      {Array.from({ length: rows * columns }, (_, index) => {
        const column = index % columns;
        const row = Math.floor(index / columns);
        // Leaves some windows dark.
        if ((column * 3 + row * 5 + x) % 4 === 0) return null;
        return <Window key={index} x={x + 9 + column * 16} y={top + 12 + row * 20} blinks={index === 1} />;
      })}
    </>
  );
}

function Tree({ x, radius }: { x: number; radius: number }) {
  return (
    <>
      <rect x={x - 2} y={GROUND - radius * 1.6} width={4} height={radius * 1.6} />
      <circle cx={x} cy={GROUND - radius * 2} r={radius} />
    </>
  );
}

// How far each frond's tip is from the top of the trunk.
const fronds = [
  [-26, 8],
  [-20, -9],
  [22, -9],
  [28, 8],
];

function Palm({ x, height }: { x: number; height: number }) {
  const top = GROUND - height;
  const middle = GROUND - height / 2;
  return (
    // Sways from the foot of its trunk.
    <g className={styles.palm} style={{ transformOrigin: `${x + 2}px ${GROUND}px`, animationDelay: `${-(x % 7)}s` }}>
      <path d={`M${x - 2} ${GROUND}Q${x + 3} ${middle} ${x} ${top}H${x + 4}Q${x + 7} ${middle} ${x + 3} ${GROUND}Z`} />
      {fronds.map(([dx, dy]) => (
        <path
          key={dx}
          d={`M${x + 2} ${top}Q${x + 2 + dx / 2} ${top + dy - 9} ${x + 2 + dx} ${top + dy}Q${x + 2 + dx / 2} ${top + dy - 1} ${x + 2} ${top + 3}Z`}
        />
      ))}
    </g>
  );
}

const FLAG_HEIGHT = 16;
// How far the white triangle reaches from the pole.
const TRIANGLE_WIDTH = 14;
const STRIP_WIDTH = 2;

// The sun and three stars, as [x, y, radius] from the flag's top left corner.
const sunAndStars = [
  [4.7, 8, 2.3],
  [1.6, 2.8, 0.8],
  [1.6, 13.2, 0.8],
  [11, 8, 0.8],
];

// The Philippine flag, blue side up. It's made of narrow overlapping strips that bob in turn, and
// more the farther they are from the pole.
function Flag({ x, y }: { x: number; y: number }) {
  const middle = FLAG_HEIGHT / 2;
  const triangleHalfHeight = (distance: number) => Math.max(0, middle * (1 - distance / TRIANGLE_WIDTH));

  return (
    <g transform={`translate(${x} ${y})`}>
      {Array.from({ length: 16 }, (_, index) => {
        const left = index * STRIP_WIDTH;
        const right = left + STRIP_WIDTH + 0.5;
        const leftHalf = triangleHalfHeight(left);
        const rightHalf = triangleHalfHeight(right);
        return (
          <g
            key={index}
            className={styles.flagStrip}
            style={{ "--wave": `${0.3 + index * 0.14}px`, animationDelay: `${index * 0.1 - 3}s` } as CSSProperties}
          >
            <rect x={left} width={right - left} height={middle} fill="#0038a8" />
            <rect x={left} y={middle} width={right - left} height={middle} fill="#ce1126" />
            {leftHalf > 0 && (
              <path
                d={`M${left} ${middle - leftHalf}L${right} ${middle - rightHalf}V${middle + rightHalf}L${left} ${middle + leftHalf}Z`}
                fill="#fff"
              />
            )}
          </g>
        );
      })}
      {sunAndStars.map(([cx, cy, radius]) => (
        <circle key={`${cx} ${cy}`} cx={cx} cy={cy} r={radius} fill="#fcd116" />
      ))}
    </g>
  );
}

function BarangayHall({ x }: { x: number }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <path d="M0 200V138H50V130H44L90 106L136 130H130V138H180V200Z" />
      <rect x={89} y={70} width={2} height={38} />
      <Flag x={91} y={71} />
      {[10, 28, 138, 156].map((windowX) => (
        <Window key={windowX} x={windowX} y={152} width={10} height={14} />
      ))}
      {[58, 74, 98, 114].map((columnX) => (
        <rect key={columnX} x={columnX} y={140} width={5} height={60} className="fill-white/20" />
      ))}
      <Window x={84} y={166} width={12} height={34} />
    </g>
  );
}

// The distant buildings, as [x, width, height].
const distantBuildings = [
  [20, 60, 70],
  [95, 44, 100],
  [260, 70, 60],
  [420, 46, 92],
  [475, 56, 68],
  [640, 60, 80],
  [860, 48, 104],
  [915, 60, 74],
  [1090, 70, 62],
  [1240, 50, 98],
  [1300, 62, 70],
  [1480, 54, 88],
];

export default function HeroSkyline({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 1600 200"
      preserveAspectRatio="xMidYMax slice"
      className={cn("pointer-events-none absolute inset-x-0 bottom-0 h-40 w-full 2xl:h-50", className)}
    >
      <path d="M0 200V100Q260 20 620 92T1180 62T1600 96V200Z" className="fill-white/5" />
      <g className="fill-white/8">
        {distantBuildings.map(([x, width, height]) => (
          <rect key={x} x={x} y={GROUND - height} width={width} height={height} />
        ))}
      </g>
      <g fill="color-mix(in oklch, var(--primary-deep), black 20%)">
        <House x={14} width={62} height={40} />
        <Tree x={98} radius={13} />
        <Building x={122} width={64} height={66} />
        <House x={204} width={70} height={44} />
        <Palm x={300} height={74} />
        <House x={330} width={58} height={38} />
        <Tree x={410} radius={15} />
        <Tree x={434} radius={11} />
        <House x={462} width={74} height={46} />
        <Building x={552} width={58} height={58} />
        <Palm x={634} height={66} />
        <BarangayHall x={710} />
        <Tree x={912} radius={14} />
        <House x={940} width={62} height={42} />
        <Palm x={1022} height={78} />
        <Building x={1048} width={62} height={70} />
        <House x={1130} width={56} height={38} />
        <Tree x={1206} radius={13} />
        <House x={1230} width={70} height={46} />
        <Tree x={1320} radius={12} />
        <Building x={1340} width={56} height={56} />
        <House x={1414} width={62} height={42} />
        <Palm x={1500} height={70} />
        <House x={1532} width={56} height={40} />
        <rect y={194} width={1600} height={6} />
      </g>
    </svg>
  );
}
