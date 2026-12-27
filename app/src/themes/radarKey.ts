// The colors in the National Weather Service's radar pictures, from its own key. They are data,
// so they are the same in every theme. They live here because no other folder may hold a color.
export const RADAR_KEY = [
  { name: "Barely", colors: ["#536aa3", "#5085b7", "#58c1b8"] },
  { name: "Light", colors: ["#30d65b", "#0caf11", "#0a730c"] },
  { name: "Heavy", colors: ["#f4ca17", "#f4b217"] },
  { name: "Very heavy", colors: ["#d00808", "#a90808", "#f174fd"] },
] as const;
