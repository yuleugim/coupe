import { useId } from "react";
import type { Ice } from "../lib/recipes";

// The ice in a card's glass. Its place comes from the shape of the bowl, so it fits every
// glass without positions of its own.

type Point = [number, number];
interface Cube { x: number; y: number; size: number; turn: number }

const toPath = (points: Point[]) =>
  `M${points.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join("L")}Z`;

// The same uneven numbers every time, from -0.5 to 0.5
function uneven(n: number) {
  const value = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return value - Math.floor(value) - 0.5;
}

// The rim, the floor, and the walls at any height, of a bowl drawn without curves.
function insideOf(shape: string) {
  const corners: Point[] = [];
  let [x, y] = [0, 0];
  for (const [, command, values] of shape.matchAll(/([MLHV])([^MLHVZ]*)/g)) {
    const numbers = values.trim().split(" ").map(Number);
    if (command !== "V") x = numbers[0];
    if (command !== "H") y = numbers.at(-1)!;
    corners.push([x, y]);
  }
  const heights = corners.map((corner) => corner[1]);
  const walls = (height: number): Point => {
    const crossings = corners.flatMap(([x1, y1], index) => {
      const [x2, y2] = corners[(index + 1) % corners.length];
      if (y1 === y2) return y1 === height ? [x1, x2] : [];
      const part = (height - y1) / (y2 - y1);
      return part >= 0 && part <= 1 ? [x1 + part * (x2 - x1)] : [];
    });
    return [Math.min(...crossings), Math.max(...crossings)];
  };
  return { rim: Math.min(...heights), floor: Math.max(...heights), walls };
}
type Inside = ReturnType<typeof insideOf>;

// How far ice stays from the glass
const gap = 0.45;

function fits({ rim, floor, walls }: Inside, { x, y, size, turn }: Cube) {
  const reach = (size / 2) * (Math.cos(turn) + Math.sin(Math.abs(turn)));
  if (y + reach > floor - gap) return false;
  return [
    { height: y - reach, half: reach * 0.85 },
    { height: y, half: reach },
    { height: y + reach * 0.8, half: reach * 0.85 },
  ].every(({ height, half }) => {
    const [left, right] = walls(Math.max(rim, height));
    return x - half >= left + gap && x + half <= right - gap;
  });
}

// The largest cube that fits, a little above the drink.
function largeCube(inside: Inside, surface: number): Cube[] {
  const [left, right] = inside.walls(surface);
  for (let size = 9; size > 1; size -= 0.1) {
    const cube = { x: (left + right) / 2, y: surface + size * 0.42, size, turn: 0.12 };
    if (fits(inside, cube)) return [cube];
  }
  return [];
}

// Row by row from the surface down, each cube as far out as the glass lets it.
function packCubes(inside: Inside, surface: number, size: number) {
  const [left, right] = inside.walls(surface);
  const turns = [-0.24, 0.3, 0.16, -0.32, 0.22, -0.14];
  const cubes: Cube[] = [];
  for (let row = 0; row < 3; row++) {
    for (const side of row % 2 ? [1, -1] : [-1, 1]) {
      const y = surface + size * (0.35 + row * 1.12 + (side > 0 ? 0.28 : 0));
      for (let out = (right - left) / 2; out >= 0; out -= 0.1) {
        const cube = { x: (left + right) / 2 + side * out, y, size, turn: turns[cubes.length] };
        const free = cubes.every((other) => Math.hypot(other.x - cube.x, other.y - y) > size * 1.13);
        if (free && fits(inside, cube)) {
          cubes.push(cube);
          break;
        }
      }
    }
  }
  return cubes;
}

// As big as leaves room for two.
function smallCubes(inside: Inside, surface: number) {
  const [left, right] = inside.walls(surface);
  let best: Cube[] = [];
  for (let size = Math.min(4.3, (right - left) * 0.38); size > 1.7 && best.length < 2; size -= 0.2) {
    const cubes = packCubes(inside, surface, size);
    if (cubes.length > best.length) best = cubes;
  }
  return best;
}

// In a mug, only the tops of the cubes show.
function cubesAtRim({ rim, walls }: Inside, large: boolean): Cube[] {
  const [left, right] = walls(rim);
  const width = right - left;
  if (large) {
    const size = width * 0.55;
    return [{ x: left + width / 2, y: rim + size * 0.12, size, turn: 0.12 }];
  }
  const size = width * 0.38;
  return [
    { x: left + width * 0.29, y: rim, size, turn: -0.24 },
    { x: right - width * 0.27, y: rim + size * 0.1, size, turn: 0.3 },
  ];
}

// The heap of crushed ice above the rim.
function heapOver({ rim, walls }: Inside) {
  const [left, right] = walls(rim);
  const width = right - left - 0.6;
  const height = Math.min(3.6, 1.2 + width * 0.17);
  const count = Math.max(4, Math.round(width / 1.9));
  return toPath(
    Array.from({ length: count + 1 }, (_, index): Point => {
      const across = (index / count) * 2 - 1;
      const inner = index > 0 && index < count ? 1 : 0;
      return [
        (left + right) / 2 + (across * width) / 2 + inner * uneven(index + 3) * 0.7,
        rim - height * (1 - Math.abs(across) ** 2.4) - inner * uneven(index * 7 + 1) * 1.1,
      ];
    }),
  );
}

// Broken ice, packed: each shard is the area nearest to one of many uneven points, with a
// crack around it. It is a path for each of three shades.
function packShards({ rim, floor, walls }: Inside) {
  const step = 3;
  const crack = 0.3;
  const sides = [rim, (rim + floor) / 2, floor - 0.5].flatMap(walls);
  const [left, right] = [Math.min(...sides), Math.max(...sides)];
  const centers: Point[] = [];
  for (let y = rim - 4 - step, row = 0; y < floor + step; y += step * 0.86, row++) {
    for (let x = left - step + (row % 2) * step * 0.5; x < right + step; x += step) {
      const n = centers.length + 1;
      centers.push([x + uneven(n) * step * 0.75, y + uneven(n + 500) * step * 0.7]);
    }
  }
  const shades = ["", "", ""];
  centers.forEach(([x, y], index) => {
    let shard: Point[] = [[x - 9, y - 9], [x + 9, y - 9], [x + 9, y + 9], [x - 9, y + 9]];
    for (const [otherX, otherY] of centers) {
      const distance = Math.hypot(otherX - x, otherY - y);
      if (distance === 0 || distance > step * 3) continue;
      const beyond = ([px, py]: Point) =>
        ((px - x) * (otherX - x) + (py - y) * (otherY - y)) / distance - (distance - crack) / 2;
      shard = shard.flatMap((point, corner) => {
        const next = shard[(corner + 1) % shard.length];
        const [from, to] = [beyond(point), beyond(next)];
        const kept: Point[] = from <= 0 ? [point] : [];
        if (from * to < 0) {
          const part = from / (from - to);
          kept.push([point[0] + (next[0] - point[0]) * part, point[1] + (next[1] - point[1]) * part]);
        }
        return kept;
      });
    }
    if (shard.length > 2) shades[Math.floor((uneven(index * 3) + 0.5) * 3)] += toPath(shard);
  });
  return shades;
}

// The soft top of a blended drink.
export function slushOver(shape: string) {
  const { rim, walls } = insideOf(shape);
  const [rimLeft, rimRight] = walls(rim);
  const [left, right] = [rimLeft + 0.5, rimRight - 0.5];
  const middle = (left + right) / 2;
  const height = Math.min(3.4, (rimRight - rimLeft) * 0.27);
  const up = (part: number) => rim - height * part;
  return (
    `M${left} ${rim}C${left + 0.5} ${up(0.9)} ${middle - 2} ${up(0.7)} ${middle - 0.6} ${up(1.35)}` +
    `C${middle + 0.6} ${up(1.1)} ${right - 0.1} ${up(0.9)} ${right} ${rim}Z`
  );
}

// Every glass of a kind has the same ice, and a list can show hundreds.
const crushedIce = new Map<string, { heap: string; shards: string[] }>();
function crushedIn(shape: string) {
  let crushed = crushedIce.get(shape);
  if (!crushed) {
    const inside = insideOf(shape);
    crushed = { heap: heapOver(inside), shards: packShards(inside) };
    crushedIce.set(shape, crushed);
  }
  return crushed;
}

function Crushed({ shape, bowl, opaque }: { shape: string; bowl: string; opaque: boolean }) {
  const id = useId();
  const { heap, shards } = crushedIn(shape);
  return (
    <>
      <clipPath id={id}>
        {!opaque && <path d={bowl} />}
        <path d={heap} />
      </clipPath>
      {/* The heap has the drink behind it, so it shows on a pale card. */}
      <path className="ice-back" d={heap} />
      <g clipPath={`url(#${id})`}>
        {shards.map((path, shade) => <path key={shade} className={`shard shard-${shade + 1}`} d={path} />)}
      </g>
    </>
  );
}

interface GlassIceProps {
  ice: Ice;
  // The bowl as it is drawn, and the same bowl without curves
  bowl: string;
  shape: string;
  // The height of the drink
  surface: number;
  opaque: boolean;
}

export function GlassIce({ ice, bowl, shape, surface, opaque }: GlassIceProps) {
  if (ice === "blended") return <g className="ice"><path className="slush" d={slushOver(shape)} /></g>;
  if (ice === "crushed") {
    return <g className="ice"><Crushed shape={shape} bowl={bowl} opaque={opaque} /></g>;
  }

  const inside = insideOf(shape);
  const large = ice === "large";
  let cubes = large ? largeCube(inside, surface) : smallCubes(inside, surface);
  if (opaque) cubes = cubesAtRim(inside, large);
  const drawing = cubes.map(({ x, y, size, turn }, index) => (
    <rect
      key={index}
      className="ice-cube"
      x={-size / 2}
      y={-size / 2}
      width={size}
      height={size}
      transform={`translate(${x} ${y}) rotate(${(turn * 180) / Math.PI})`}
    />
  ));
  if (!opaque) return <g className="ice">{drawing}</g>;
  // The inner svg cuts the cubes off at the rim.
  const top = inside.rim - 8;
  return (
    <g className="ice">
      <svg x="0" y={top} width="24" height="8" viewBox={`0 ${top} 24 8`}>{drawing}</svg>
    </g>
  );
}
