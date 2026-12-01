/* P2-0 机械拆分（2026-11-30）：原 page.tsx 内联定义逐字移出，不改行为。 */
import ExplorerTime from '../ExplorerTime';
import type { ResultLabels } from './types';

export function SourceLine({ source, fetchedAt, labels, locale }: { source: string; fetchedAt: string; labels: ResultLabels; locale: string }) {
  return (
    <p className="mt-4 text-xs text-slate-400">
      {labels.dataSource}: {source} · {labels.updatedAt}: <ExplorerTime value={fetchedAt} locale={locale} />
    </p>
  );
}
