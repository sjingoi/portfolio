/** Blurred, scaled-up version of a tiny placeholder image, usable as a CSS background. */
export function blurBackground(dataUri: string, w: number, h: number) {
  const vh = Math.round((100 * h) / w);
  const svg =
    `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 ${vh}' preserveAspectRatio='none'>` +
    `<filter id='b' color-interpolation-filters='sRGB'><feGaussianBlur stdDeviation='3'/>` +
    `<feComponentTransfer><feFuncA type='discrete' tableValues='1 1'/></feComponentTransfer></filter>` +
    `<image width='100' height='${vh}' preserveAspectRatio='none' filter='url(#b)' href='${dataUri}'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

