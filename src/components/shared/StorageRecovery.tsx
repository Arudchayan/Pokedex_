import { useState } from 'react';
import { recoverStorage } from '../../store/usePokemonStore';

export default function StorageRecovery({
  recovery,
}: {
  recovery: Parameters<typeof recoverStorage>[0];
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const { original, repaired } = recovery;

  function download() {
    if (original === null) return;
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([original], { type: 'text/plain;charset=utf-8' }));
    link.download = 'pokedex-storage-original.txt';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }

  async function recover(action: 'repair' | 'reset') {
    if (
      action === 'reset' &&
      !window.confirm(
        'Replace all teams, favorites and settings with defaults? A copy of the original will stay in this browser.'
      )
    )
      return;
    setBusy(true);
    if (await recoverStorage(recovery, action)) window.location.reload();
    else {
      setFailed(true);
      setBusy(false);
    }
  }

  return (
    <main className="min-h-screen bg-slate-950 px-6 py-16 text-white">
      <section className="mx-auto max-w-xl space-y-5">
        <h1 className="text-2xl font-bold">Recover your Pokédex</h1>
        <p role="alert">
          Saving is paused. This browser couldn’t load your saved data. It may be damaged or from a
          newer version of the app.
        </p>
        {original !== null && (
          <>
            <p>
              Download the original before continuing. Any repair or reset also keeps a separate
              copy in this browser.
            </p>
            <button
              type="button"
              className="rounded-lg bg-cyan-300 px-4 py-3 font-bold text-slate-950"
              onClick={download}
            >
              Download original data
            </button>
            {repaired && (
              <div>
                <button
                  type="button"
                  disabled={busy}
                  className="font-bold underline"
                  onClick={() => recover('repair')}
                >
                  Repair by removing the last character
                </button>
              </div>
            )}
            <div>
              <button
                type="button"
                disabled={busy}
                className="text-rose-300 underline"
                onClick={() => recover('reset')}
              >
                Reset to defaults
              </button>
            </div>
          </>
        )}
        {failed && (
          <p role="alert">
            Couldn’t safely save a copy and replace the data. Check browser storage space and
            permissions, then reload to check for changes in another tab.
          </p>
        )}
        <button
          type="button"
          disabled={busy}
          className="underline"
          onClick={() => window.location.reload()}
        >
          Reload and try again
        </button>
      </section>
    </main>
  );
}
