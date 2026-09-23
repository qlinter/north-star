// The guide collects quotes only. Legacy registrations/data remain available for archives.
export const guideJobIds: readonly string[] = ['cmc-quotes', 'cg-quotes'];
export const isGuideJob = (id: string) => guideJobIds.includes(id);
