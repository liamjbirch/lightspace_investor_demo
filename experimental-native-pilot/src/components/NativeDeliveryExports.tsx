import { downloadNativeQuote } from '../services/nativeOrders';
import { secondary } from './NativeOrderShared';

export default function NativeDeliveryExports({ id, corrected, disabled, act }: {
  id: string; corrected: boolean; disabled: boolean; act: (action: () => Promise<unknown>, success: string) => Promise<void>;
}) {
  const label = corrected ? 'corrected' : 'original';
  return <section aria-label={`${label} delivery exports`} className="mt-5 w-full border-t border-slate-200 pt-5 text-base">
    <h3 className="font-semibold">{corrected ? 'Corrected' : 'Original'} delivery files</h3>
    <p className="mt-2 text-slate-600">PDF includes the saved quote and accepted scope. JSON preserves exact line data. CSV keeps every value as text for spreadsheet safety; machine readers remove one added leading apostrophe per data cell.</p>
    <div className="mt-4 flex flex-wrap gap-3">{(['pdf', 'csv', 'json'] as const).map(format => <button key={format} className={secondary} disabled={disabled} onClick={() => void act(() => downloadNativeQuote(id, corrected, format), `Your ${label} ${format.toUpperCase()} download is ready.`)}>Download {label} {format.toUpperCase()}</button>)}</div>
  </section>;
}
