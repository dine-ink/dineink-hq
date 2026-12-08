// Single source of truth for border radius.
//
// The app is square: every rectangular surface and control renders with a
// right angle. The scale is kept (rather than deleted) so the semantic names
// still resolve and a future change of mind is one edit here and in the
// matching block in src/design/theme/theme.css.
//
// `full` stays circular on purpose — it is what makes status dots, avatars
// and the loading spinner round, and a square spinner is a bug, not a style.

export const radiusScale = {
  none: "0px",
  sm: "0px",
  md: "0px",
  lg: "0px",
  xl: "0px",
  "2xl": "0px",
  "3xl": "0px",
  full: "9999px", // circles only — dots, avatars, spinners
} as const;

export const radius = {
  button: radiusScale.none,
  input: radiusScale.none,
  card: radiusScale.none,
  dialog: radiusScale.none,
  table: radiusScale.none,
  tag: radiusScale.none,
  avatar: radiusScale.full,
  ...radiusScale,
} as const;

export default radius;
