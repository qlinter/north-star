import { z } from 'zod';
import type { AssetProfile } from '../../config/asset-workspace.ts';
import { WriteRequest } from './primitives.ts';

export const LayoutBlock = z.strictObject({
  block_id: z.string().min(1).max(160),
  module_id: z.string().min(1).max(160),
  view: z.enum(['card', 'detail', 'chart']),
  size: z.enum(['half', 'full']),
  visible: z.boolean(),
});
export const LayoutWrite = WriteRequest.extend({
  expected_revision: z.number().int().min(0),
  profile_version: z.number().int().positive(),
  blocks: z.array(LayoutBlock).max(40),
});
export type Block = z.infer<typeof LayoutBlock>;
export type SavedLayout = {
  asset: string;
  revision: number;
  profile_version: number;
  blocks: Block[];
  updated_at: string | null;
};
export type Workspace = { profile: AssetProfile; layout: SavedLayout; defaults: Block[] };
export function defaultBlocks(profile: AssetProfile): Block[] {
  return profile.default_modules.map((id) => {
    const definition = profile.modules.find((m) => m.id === id)!;
    return {
      block_id: id,
      module_id: id,
      view: definition.views[0],
      size: definition.kind === 'history' || id.includes(':history:') ? 'full' : 'half',
      visible: true,
    };
  });
}
