import { afterEach, describe, expect, it } from 'vitest';
import { annotate } from '@/index.js';
import {
  STROKE_JITTER,
  getAnnotationWidth,
  cleanup,
  mountContainer,
  getPathsFor,
} from './helpers.js';

afterEach(cleanup);

function sized(width: number): HTMLElement {
  const container = mountContainer();
  const element = document.createElement('div');

  element.style.cssText = `width:${width}px;height:60px;`;
  container.appendChild(element);

  return element;
}

async function waitUntil(predicate: () => boolean, timeout = 1000): Promise<number> {
  const start = performance.now();

  while (performance.now() - start < timeout) {
    if (predicate()) return performance.now() - start;

    await new Promise((resolve) => requestAnimationFrame(resolve));
  }

  throw new Error(`condition not met within ${timeout}ms`);
}

describe('resize handling', () => {
  it('redraws when the element grows', async () => {
    const element = sized(100);

    annotate(element, { type: 'box', animate: false, padding: 0, iterations: 1 }).show();

    expect(Math.abs(getAnnotationWidth(element) - 100)).toBeLessThan(STROKE_JITTER);

    element.style.width = '300px';
    await waitUntil(() => getAnnotationWidth(element) > 250);

    expect(Math.abs(getAnnotationWidth(element) - 300)).toBeLessThan(STROKE_JITTER);
  });

  /* Batched into a frame rather than waiting out a fixed debounce. */
  it('redraws well inside the old 400ms debounce window', async () => {
    const element = sized(100);

    annotate(element, { type: 'box', animate: false, padding: 0, iterations: 1 }).show();

    element.style.width = '300px';

    const elapsed = await waitUntil(() => getAnnotationWidth(element) > 250);

    expect(elapsed).toBeLessThan(200);
  });

  it('redraws several annotations from one resize', async () => {
    const first = sized(100);
    const second = sized(100);

    annotate(first, { type: 'box', animate: false, padding: 0, iterations: 1 }).show();
    annotate(second, { type: 'box', animate: false, padding: 0, iterations: 1 }).show();

    first.style.width = '300px';
    second.style.width = '250px';

    await waitUntil(() => getAnnotationWidth(first) > 250 && getAnnotationWidth(second) > 200);

    expect(Math.abs(getAnnotationWidth(first) - 300)).toBeLessThan(STROKE_JITTER);
    expect(Math.abs(getAnnotationWidth(second) - 250)).toBeLessThan(STROKE_JITTER);
  });

  it('leaves the drawing alone when nothing moved', async () => {
    const element = sized(150);
    const annotation = annotate(element, {
      type: 'underline',
      animate: false,
      iterations: 1,
    });

    annotation.show();

    const before = getPathsFor(element)[0].getAttribute('d');

    /* A resize notification that does not change the rect must not redraw. */
    element.style.width = '150px';
    window.dispatchEvent(new Event('resize'));

    await new Promise((resolve) => setTimeout(resolve, 100));

    expect(getPathsFor(element)[0]?.getAttribute('d')).toBe(before);
  });

  it('redraws after the element was removed from layout and brought back', async () => {
    const element = sized(100);

    annotate(element, { type: 'box', animate: false, padding: 0, iterations: 1 }).show();

    element.style.display = 'none';
    await waitUntil(() => getPathsFor(element).length === 0);

    element.style.display = 'block';
    await waitUntil(() => getPathsFor(element).length > 0);

    expect(Math.abs(getAnnotationWidth(element) - 100)).toBeLessThan(STROKE_JITTER);
  });

  it('does not redraw a hidden annotation', async () => {
    const element = sized(100);
    const annotation = annotate(element, { type: 'box', animate: false, padding: 0 });

    annotation.show();
    annotation.hide();

    element.style.width = '300px';
    await new Promise((resolve) => setTimeout(resolve, 150));

    expect(getPathsFor(element)).toHaveLength(0);
    expect(annotation.isShowing()).toBe(false);
  });
});
