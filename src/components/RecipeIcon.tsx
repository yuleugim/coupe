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
  Lowball: "M4.5 7h15l-1.2 13H5.7ZM5 11h14M9.5 13.5h4v4h-4Z",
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

// The same glasses without curves, for Cyberpunk's cards. The others have none anyway.
export const angularGlasses: Record<string, string> = {
  Absinthe:
    "M7 3H17L14.5 10.5H9.5ZM9.5 10.5L8.5 13.5L12 15.5L15.5 13.5L14.5 10.5M12 15.5V20.5M8.5 20.5H15.5",
  Champagne:
    "M9 2.5H15L14.75 10.25L12 13.5L9.25 10.25L9 2.5ZM9 6.5H15M12 13.5V20.5M8.5 20.5H15.5",
  "Coconut shell":
    "M3.5 10H20.5L18 17.5L12 20.5L6 17.5L3.5 10ZM13 10L15.5 3M8 14v.01M11 16.5v.01M15 14v.01",
  "Copper mug":
    "M5 6H16V17L15.25 18.75L13.5 19.5H7.5L5.75 18.75L5 17ZM16 8.5H17.5L20 11V12.5L17.5 15H16M5 9.5H16",
  Coupe: "M3.5 5H20.5L18 10.25L12 12L6 10.25L3.5 5ZM12 12V20.5M8 20.5H16",
  "Glass mug":
    "M6 3.5H16V14L15 16.25L13 17H9L7 16.25L6 14ZM16 6.5H19V12.5H16M6 7.5H16M11 17V20.5M7.5 20.5H14.5",
  Goblet:
    "M6 4H18V8.5L16.25 12.5L12 14L7.75 12.5L6 8.5ZM12 14V17.5M8 20.5L9.25 18.25L12 17.5L14.75 18.25L16 20.5Z",
  Hurricane:
    "M8 3H16L15 6.5L14 9L15.25 11.5L16.5 14.5L15.25 17.25L12 18L8.75 17.25L7.5 14.5L8.75 11.5L10 9L9 6.5L8 3ZM12 18V20.5M8.5 20.5H15.5",
  Julep:
    "M6.5 9H17.5L15.75 21H8.25ZM7 12H17M12 9L13.25 4.75L16.5 2.5L15.5 6.5L12 9ZM12 9L10 6L7 5L8.75 8L12 9Z",
  Margarita:
    "M3.5 4H20.5L18.75 8L15 9.5L14.25 13L12 14L9.75 13L9 9.5L5.25 8L3.5 4ZM12 14V20.5M8 20.5H16",
  "Nick and Nora": "M7 3.5H17L16 10.5L12 13L8 10.5L7 3.5ZM12 13V20.5M8.5 20.5H15.5",
  Punch: "M3 9H21L18.5 15.5L12 18L5.5 15.5L3 9ZM8 20.5H16M14 9L18 2.5",
  Snifter:
    "M8.5 3.5H15.5L17.5 10L12 13.5L6.5 10L8.5 3.5ZM6.75 9H17.25M12 13.5V20.5M8 20.5H16",
  Wine: "M7.5 3H16.5L16 10L12 13L8 10L7.5 3ZM7.75 7.5H16.25M12 13V20.5M8.5 20.5H15.5",
};

// Where a glass ends below, when that isn't 20.5 as for most.
const glassBases: Record<string, number> = {
  Collins: 21, "Copper mug": 19.5, Highball: 21, Julep: 21, Lowball: 20, Shot: 20, Tiki: 21,
};

// The glass of a card, standing on the card's lower edge.
export function CardGlass({ glass }: { glass: string }) {
  const path = glassIcons[glass];
  if (!path) return null;
  return (
    <svg
      className="card-glass"
      viewBox={`0 ${(glassBases[glass] ?? 20.5) - 23.5} 24 24`}
      aria-hidden="true"
    >
      <path className="back-bar-only" d={path} />
      <path className="cyberpunk-only" d={angularGlasses[glass] ?? path} />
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
