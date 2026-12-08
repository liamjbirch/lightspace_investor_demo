export const primary = 'inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-5 py-3 text-base font-semibold text-white disabled:opacity-40 disabled:cursor-not-allowed hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700';
export const secondary = 'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-base font-semibold text-slate-800 disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-700';
export function NativePilotNotice() {
  return <aside aria-label="Pilot status" className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-base text-amber-950"><p className="font-bold">Fictional local pilot. No tokens or money move.</p><p className="mt-2">Real payment terms are unavailable. Live payment is blocked pending issuer, operator and exact order approval.</p></aside>;
}
