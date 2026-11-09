import type { SourceUse, MaintenanceSource } from '../../src/shared/source-maintenance.ts';
export * from '../../src/shared/source-maintenance.ts';
export function validateUrl(value: string, allowFragment?: boolean): void;
export function contentUses(catalogs?: unknown): Map<string, SourceUse[]>;
export function contentInventory(
  manifest: unknown,
  uses?: Map<string, SourceUse[]>,
  today?: string,
  projectRoot?: string,
): MaintenanceSource[];
export function inventory(manifest: unknown, guides?: unknown, today?: string): MaintenanceSource[];
export function combinedInventory(
  metrics: MaintenanceSource[],
  content: MaintenanceSource[],
): MaintenanceSource[];
