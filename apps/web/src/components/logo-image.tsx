import { LOGO_SVG } from "./logo";

/** The logo filling a square, for generated PNG icons (the home screen rounds the corners itself). */
export function logoImage(size: number) {
  const square = LOGO_SVG.replace('rx="15"', 'rx="0"');
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
  return <img width={size} height={size} src={`data:image/svg+xml,${encodeURIComponent(square)}`} />;
}
