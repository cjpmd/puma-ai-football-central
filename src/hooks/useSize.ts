import { useEffect, useState } from 'react';

/** The size of an element, kept up to date: put the first on it as its `ref`. Zero until it is on the page. */
export const useSize = () => {
  const [node, setNode] = useState<HTMLElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    if (!node) return;
    const measure = () => setSize({ width: node.clientWidth, height: node.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(node);
    return () => watch.disconnect();
  }, [node]);
  return [setNode, size] as const;
};
