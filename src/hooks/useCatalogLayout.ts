import { useEffect, useState } from 'react';

export function useCatalogLayout(viewMode: 'grid' | 'list', gridColumnsOverride?: number) {
  const [width, setWidth] = useState(() =>
    typeof window === 'undefined' ? 1280 : window.innerWidth
  );
  useEffect(() => {
    const resize = () => setWidth(window.innerWidth);
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  const isMobile = width < 640;
  const gridColumns = gridColumnsOverride ?? (width >= 1280 ? 4 : width >= 1024 ? 3 : 2);
  const columns = viewMode === 'grid' ? gridColumns : 1;
  const gap = viewMode === 'list' ? 12 : isMobile ? 8 : 16;
  return {
    columns,
    isMobile,
    style: {
      display: 'grid',
      gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`,
      gap,
      paddingBottom: gap,
    },
  };
}
