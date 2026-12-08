/**
 * Apply subtle textile-friendly unsharp masking without harsh halo artifacts.
 */
export function applySharpenFilter(pipeline, options = {}) {
  const sigma = Number(options.sigma) || 1.15
  return pipeline.sharpen({
    sigma,
    m1: 0.7,
    m2: 2.2,
    x1: 2,
    y2: 10,
    y3: 20,
  })
}
