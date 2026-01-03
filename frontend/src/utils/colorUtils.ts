
export type StatCardColor =
  | "primary"    
  | "secondary"; 

const paletteColors: StatCardColor[] = [
  "primary",
  "secondary",
  "primary",
  "secondary",
  "primary",
  "secondary",
];

function shuffleArray<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function getRandomizedColors(count: number): StatCardColor[] {
  const colors: StatCardColor[] = [];
  const shuffled = shuffleArray(paletteColors);

  for (let i = 0; i < count; i++) {
    colors.push(shuffled[i % shuffled.length]);
  }

  return colors;
}

export function getRandomColor(): StatCardColor {
  return paletteColors[Math.floor(Math.random() * paletteColors.length)];
}
