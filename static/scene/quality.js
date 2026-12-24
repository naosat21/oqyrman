const STEPS = [1, 0.8, 0.62, 0.5];
const WINDOW = 1200;
const REST = 1000;

// Lowers the resolution of the picture when the device cannot keep up, so that movement stays smooth.
export function watchQuality(renderer, onChange, { slow = 26 } = {}) {
  const full = renderer.getPixelRatio();
  let step = 0, sum = 0, n = 0, wait = REST;
  return {
    get step() { return step; },
    frame(gap, wanted = 14) {
      // A long pause means the tab was busy with something else, not that drawing is slow.
      if (gap > 700) return;
      if (wait > 0) { wait -= gap; return; }
      sum += gap;
      n++;
      if (sum < WINDOW) return;
      const mean = sum / n;
      sum = n = 0;
      if (mean < Math.max(slow, wanted * 1.7) || step === STEPS.length - 1) return;
      step++;
      wait = REST;
      renderer.setPixelRatio(full * STEPS[step]);
      onChange();
    },
  };
}
