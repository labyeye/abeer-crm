// Utility to randomly assign colors from the custom palette to StatCards
// Using only the 6 colors from the brand palette:
// Blues: #1I224D, #193A6F, #2C599D, #5B84C4
// Oranges: #F98125, #FB9B50
export type StatCardColor =
  | "primary"    // Navy blue #1I224D
  | "secondary"; // Orange #F98125

const paletteColors: StatCardColor[] = [
  "primary",
  "secondary",
  "primary",
  "secondary",
  "primary",
  "secondary",
];

// Shuffle array helper
function shuffleArray<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

// Get randomized colors for stat cards
export function getRandomizedColors(count: number): StatCardColor[] {
  const colors: StatCardColor[] = [];
  const shuffled = shuffleArray(paletteColors);

  for (let i = 0; i < count; i++) {
    colors.push(shuffled[i % shuffled.length]);
  }

  return colors;
}

// Get a single random color
export function getRandomColor(): StatCardColor {
  return paletteColors[Math.floor(Math.random() * paletteColors.length)];
}
