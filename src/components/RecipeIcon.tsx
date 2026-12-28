import type { Ice } from "../lib/recipes";
import { GlassIce, slushOver } from "./GlassIce";

// Line drawings on a 24 by 24 grid, named after the values in cocktails.json.
export const preparationIcons: Record<string, string> = {
  Shake:
    "M9.5 3h5v3h-5ZM9.5 6 7 10h10l-2.5-4M7 10l1.5 11h7L17 10M3 12.5l1.5 2-1.5 2M21 12.5l-1.5 2 1.5 2",
  Stir: "M6 9h12l-1 12H7ZM6.4 13h11.2M12.3 16 16.5 3M12.3 16a1.4 1.4 0 1 0 .1 0Z",
  Build: "M6 9h12l-1 12H7ZM12 2v14M9 13l3 3 3-3",
  Muddle: "M6 10h12l-1 11H7ZM10.7 2.5h2.6v11h-2.6ZM9.5 13.5h5v3.5h-5Z",
  Blend: "M7 3h10l-1.5 11h-7ZM8.5 14h7l1.5 7H7ZM16.8 5h3v5h-3.7M12 17.5v.01",
  "Flash blend": "M7 3h10l-1.5 11h-7ZM8.5 14h7l1.5 7H7ZM12.8 5l-2 3.5h2.6l-2 3.5",
  Layer: "M6 4h12l-1 17H7ZM6.3 9h11.4M6.5 13h11M6.8 17h10.4",
  Swizzle:
    "M6.5 9.5h11l-.9 12H7.4ZM12 1.5V19M12 16l-3 2.5M12 16l3 2.5M5.5 2.5c0 2.3 2.9 4 6.5 4 2.6 0 4.9-.9 5.9-2.3M15.7 3.6l2.5.2.6 2.6",
  Throw: "M8.5 2.5 3 5.5l4.5 5.5 4-3ZM11 14h9l-1.2 7.5h-6.6ZM10.5 6c3.2 0 5 2.5 5 11",
  Freeze:
    "M12 3v18M4.2 7.5l15.6 9M19.8 7.5l-15.6 9M9.5 3.5 12 6l2.5-2.5M9.5 20.5 12 18l2.5 2.5M3.5 10.5l3.4-.9-.9-3.4M20.5 13.5l-3.4.9.9 3.4M20.5 10.5l-3.4-.9.9-3.4M3.5 13.5l3.4.9-.9 3.4",
  Carbonate:
    "M6 9h12l-1 12H7ZM10 17.5a1 1 0 1 0 .1 0ZM13.8 13a1 1 0 1 0 .1 0ZM9.5 11.5v.01M14.5 18v.01M10.5 5a1 1 0 1 0 .1 0ZM14 2a1 1 0 1 0 .1 0Z",
};

export const glassIcons: Record<string, string> = {
  Absinthe:
    "M7 3h10l-2.5 7.5h-5ZM9.5 10.5c-2 1.5-1.5 5 2.5 5s4.5-3.5 2.5-5M12 15.5v5M8.5 20.5h7",
  Champagne: "M9 2.5h6c.6 6-.4 11-3 11s-3.6-5-3-11ZM8.9 6.5h6.2M12 13.5v7M8.5 20.5h7",
  Cocktail: "M3.5 4.5h17L12 13.5ZM12 13.5v7M8 20.5h8",
  "Coconut shell":
    "M3.5 10h17c0 6-3.8 10.5-8.5 10.5S3.5 16 3.5 10ZM13 10l2.5-7M8 14v.01M11 16.5v.01M15 14v.01",
  Collins: "M8 6h8v15H8ZM8 10.5h8M12 10.5 14.5 2",
  "Copper mug":
    "M5 6h11v11c0 1.5-1 2.5-2.5 2.5h-6C6 19.5 5 18.5 5 17ZM16 8.5h1.5a2.5 2.5 0 0 1 2.5 2.5v1.5a2.5 2.5 0 0 1-2.5 2.5H16M5 9.5h11",
  Coupe: "M3.5 5h17c0 4.5-4 7-8.5 7s-8.5-2.5-8.5-7ZM12 12v8.5M8 20.5h8",
  Fizzio: "M8 3h8l-1.5 11h-5ZM12 14v6.5M8.5 20.5h7M11 10.5v.01M13 7v.01",
  "Glass mug":
    "M6 3.5h10V14c0 2-1.5 3-3 3H9c-1.5 0-3-1-3-3ZM16 6.5h3v6h-3M6 7.5h10M11 17v3.5M7.5 20.5h7",
  Goblet: "M6 4h12v4.5c0 3.5-2.5 5.5-6 5.5s-6-2-6-5.5ZM12 14v3.5M8 20.5c0-2 2-3 4-3s4 1 4 3Z",
  Highball: "M7 3h10l-.7 18H7.7ZM7.2 8h9.6",
  Hurricane:
    "M8 3h8c0 3-2 4-2 6s2.5 3 2.5 5.5-2 3.5-4.5 3.5-4.5-1-4.5-3.5S10 11 10 9 8 6 8 3ZM12 18v2.5M8.5 20.5h7",
  Julep:
    "M6.5 9h11l-1.8 12H8.3ZM7 12h10M12 9c0-3.5 1.5-5.5 4.5-6.5C16.7 5.5 15 8 12 9ZM12 9C11 6.5 9.5 5 7 5c.5 2.5 2.5 4 5 4Z",
  Lowball: "M4.5 7h15l-1.2 13H5.7ZM5 11h14",
  Margarita:
    "M3.5 4h17c0 3.5-3 5-5.5 5.5 0 3-1 4.5-3 4.5s-3-1.5-3-4.5C6.5 9 3.5 7.5 3.5 4ZM12 14v6.5M8 20.5h8",
  "Nick and Nora": "M7 3.5h10c.4 6-1.6 9.5-5 9.5s-5.4-3.5-5-9.5ZM12 13v7.5M8.5 20.5h7",
  Pilsner: "M7 3h10l-3 14h-4ZM7.7 6.5h8.6M10 17l-1.5 3.5M14 17l1.5 3.5M7.5 20.5h9",
  Punch: "M3 9h18c0 5.5-3.5 9-9 9s-9-3.5-9-9ZM8 20.5h8M14 9l4-6.5",
  Shot: "M7 7h10l-1.5 13h-7ZM8.2 17h7.6",
  Snifter: "M8.5 3.5h7c3.5 4 3 10-3.5 10S5 7.5 8.5 3.5ZM6.5 9h11M12 13.5v7M8 20.5h8",
  Tiki: "M7 3h10v18H7ZM7 5.5h10M9 9l2 1M15 9l-2 1M9.5 14h5v3.5h-5ZM12 14v3.5",
  Wine: "M7.5 3h9c1.2 5.5-.8 10-4.5 10S6.3 8.5 7.5 3ZM7 7.5h10M12 13v7.5M8.5 20.5h7",
};

// The same glasses without curves, for Cyberpunk's cards. They use only M, L, H, V, and Z
// with positions on the grid, so `drawnArea` can read where each glass is.
export const angularGlasses: Record<string, string> = {
  Absinthe:
    "M7 3H17L14.5 10.5H9.5ZM9.5 10.5L8.5 13.5L12 15.5L15.5 13.5L14.5 10.5M12 15.5V20.5M8.5 20.5H15.5",
  Champagne:
    "M9 2.5H15L14.7 10.25L12 13.5L9.3 10.25L9 2.5ZM8.9 6.5H15.1M12 13.5V20.5M8.5 20.5H15.5",
  Cocktail: "M3.5 4.5H20.5L12 13.5ZM12 13.5V20.5M8 20.5H16",
  "Coconut shell":
    "M3.5 10H20.5L18 17.5L12 20.5L6 17.5L3.5 10ZM13 10L15.5 3M8 14V14.01M11 16.5V16.51M15 14V14.01",
  Collins: "M8 6H16V21H8ZM8 10.5H16M12 10.5L14.5 2",
  "Copper mug":
    "M5 6H16V17L15.25 18.75L13.5 19.5H7.5L5.75 18.75L5 17ZM16 8.5H17.5L20 11V12.5L17.5 15H16M5 9.5H16",
  Coupe: "M3.5 5H20.5L18 10.25L12 12L6 10.25L3.5 5ZM12 12V20.5M8 20.5H16",
  Fizzio: "M8 3H16L14.5 14H9.5ZM12 14V20.5M8.5 20.5H15.5M11 10.5V10.51M13 7V7.01",
  "Glass mug":
    "M6 3.5H16V14L15 16.25L13 17H9L7 16.25L6 14ZM16 6.5H19V12.5H16M6 7.5H16M11 17V20.5M7.5 20.5H14.5",
  Goblet:
    "M6 4H18V8.5L16.25 12.5L12 14L7.75 12.5L6 8.5ZM12 14V17.5M8 20.5L9.25 18.25L12 17.5L14.75 18.25L16 20.5Z",
  Highball: "M7 3H17L16.3 21H7.7ZM7.2 8H16.8",
  Hurricane:
    "M8 3H16L15 6.5L14 9L15.25 11.5L16.5 14.5L15.25 17.25L12 18L8.75 17.25L7.5 14.5L8.75 11.5L10 9L9 6.5L8 3ZM12 18V20.5M8.5 20.5H15.5",
  Julep:
    "M6.5 9H17.5L15.7 21H8.3ZM7 12H17M12 9L13.25 4.75L16.5 2.5L15.5 6.5L12 9ZM12 9L10 6L7 5L8.75 8L12 9Z",
  Lowball: "M4.5 7H19.5L18.3 20H5.7ZM5 11H19",
  Margarita:
    "M3.5 4H20.5L18.75 8L15 9.5L14.25 13L12 14L9.75 13L9 9.5L5.25 8L3.5 4ZM12 14V20.5M8 20.5H16",
  "Nick and Nora": "M7 3.5H17L16 10.5L12 13L8 10.5L7 3.5ZM12 13V20.5M8.5 20.5H15.5",
  Pilsner: "M7 3H17L14 17H10ZM7.7 6.5H16.3M10 17L8.5 20.5M14 17L15.5 20.5M7.5 20.5H16.5",
  Punch: "M3 9H21L18.5 15.5L12 18L5.5 15.5L3 9ZM8 20.5H16M14 9L18 2.5",
  Shot: "M7 7H17L15.5 20H8.5ZM8.2 17H15.8",
  Snifter:
    "M8.5 3.5H15.5L17.5 10L12 13.5L6.5 10L8.5 3.5ZM6.75 9H17.25M12 13.5V20.5M8 20.5H16",
  Tiki: "M7 3H17V21H7ZM7 5.5H17M9 9L11 10M15 9L13 10M9.5 14H14.5V17.5H9.5ZM12 14V17.5",
  Wine: "M7.5 3H16.5L16 10L12 13L8 10L7.5 3ZM7.75 7.5H16.25M12 13V20.5M8.5 20.5H15.5",
};

function drawnArea(path: string) {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const [, command, values] of path.matchAll(/([MLHV])([^MLHVZ]*)/g)) {
    const numbers = values.trim().split(" ").map(Number);
    if (command !== "V") xs.push(numbers[0]);
    if (command !== "H") ys.push(numbers.at(-1)!);
  }
  const [x, y] = [Math.min(...xs), Math.min(...ys)];
  return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
}

// Where the drink starts below the rim, in glasses that are drawn with a line for it.
const drinkLines: Record<string, number> = {
  Champagne: 6.5, Collins: 10.5, "Copper mug": 9.5, "Glass mug": 7.5, Highball: 8, Julep: 12,
  Lowball: 11, Pilsner: 6.5, Snifter: 9, Tiki: 5.5, Wine: 7.5,
};
// The part under this line is solid glass.
const solidBases: Record<string, number> = { Shot: 17 };

// Every drawing starts with the outline of what holds the drink.
const bowlOf = (path: string) => path.slice(0, path.search(/z/i) + 1);

// You can't see into these, so only the ice above the rim shows.
const opaque = new Set(["Coconut shell", "Copper mug", "Julep", "Tiki"]);

// Crushed ice and a blended drink reach the rim, so the glass has no line for the drink.
const withoutDrinkLine = (path: string, line: number) =>
  path
    .split(/(?=M)/)
    .filter((part) => !new RegExp(`^M[\\d.]+ ${line}[hH][\\d.]+$`).test(part))
    .join("");

// The bowl again, filled. The inner svg cuts it off above the drink.
function Drink({ glass, path, top, ice }: { glass: string; path: string; top: number; ice?: Ice }) {
  const bowl = drawnArea(bowlOf(angularGlasses[glass]));
  const height = (solidBases[glass] ?? bowl.y + bowl.height) - top;
  return (
    <g className="drink">
      <svg x="0" y={top} width="24" height={height} viewBox={`0 ${top} 24 ${height}`}>
        <path d={bowlOf(path)} />
      </svg>
      {ice === "blended" && <path d={slushOver(bowlOf(angularGlasses[glass]))} />}
    </g>
  );
}

// The large glass of a card or a recipe page, standing on its lower edge. The light on the shelf is its
// drink, so it has the shape of the glass and needs no size or position in styles.css.
export function CardGlass({ glass, ice }: { glass: string; ice?: Ice }) {
  const path = glassIcons[glass];
  if (!path) return null;
  const { x, y, width, height } = drawnArea(angularGlasses[glass]);
  const bowl = drawnArea(bowlOf(angularGlasses[glass]));
  const line = drinkLines[glass];
  const full = (ice === "crushed" || ice === "blended") && !opaque.has(glass);
  const surface = full ? bowl.y : (line ?? bowl.y + bowl.height * 0.24);
  return (
    <svg
      className="card-glass"
      viewBox={`${x} ${y} ${width} ${height}`}
      width={`${width / 24}em`}
      height={`${height / 24}em`}
      // Browsers round the size to whole pixels. What is left over goes above the glass, not under it.
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
    >
      {[
        { look: "back-bar-only", drawing: path },
        { look: "cyberpunk-only", drawing: angularGlasses[glass] },
      ].map(({ look, drawing }) => (
        <g key={look} className={look}>
          <Drink glass={glass} path={drawing} top={surface} ice={ice} />
          {ice && (
            <GlassIce
              ice={ice}
              bowl={bowlOf(drawing)}
              // The same bowl without curves, which can be measured
              shape={bowlOf(angularGlasses[glass])}
              surface={surface}
              opaque={opaque.has(glass)}
            />
          )}
          <path d={full && line ? withoutDrinkLine(drawing, line) : drawing} />
        </g>
      ))}
    </svg>
  );
}

export function RecipeIcon({ path }: { path: string | undefined }) {
  if (!path) return null;
  return (
    <svg className="recipe-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}
