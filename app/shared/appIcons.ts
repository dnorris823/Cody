// The icons Cody can have on a home screen. Each one has a folder in public/icons/.

export const APP_ICONS = [
  { value: "list", label: "Checklist" },
  { value: "checkbox", label: "Checkbox" },
  { value: "house", label: "House" },
  { value: "cabin", label: "Cabin at night" },
  { value: "mountain", label: "Mountain" },
  { value: "ring", label: "C with a check" },
];
export const DEFAULT_ICON = "list";

/** The icon for a saved value. One that has gone since then is the default. */
export const iconFor = (value: unknown): string =>
  APP_ICONS.find((i) => i.value === value)?.value ?? DEFAULT_ICON;
