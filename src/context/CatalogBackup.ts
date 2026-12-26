import { createContext } from 'react';

export const CatalogBackup = createContext<{
  open: () => void;
  active: boolean;
  pending: boolean;
  failed: boolean;
  refreshing: boolean;
} | null>(null);
