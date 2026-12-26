import React, { useEffect, useRef, useState } from 'react';
import { TeamMember } from '../../types';
import { exportToShowdown, importFromShowdown } from '../../utils/teamExport';
import { usePokemon } from '../../context/PokemonContext';
import { usePokemonStore } from '../../store/usePokemonStore';
import { useToast } from '../../context/ToastContext';
import { MAX_INPUT_LENGTH } from '../../utils/securityUtils';
import Modal from '../base/Modal';

interface TeamExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  team: TeamMember[];
}

const TeamExportModal: React.FC<TeamExportModalProps> = ({ isOpen, onClose, team }) => {
  const { masterPokemonList, theme } = usePokemon();
  const { addToast } = useToast();
  const [activeTab, setActiveTab] = useState<'export' | 'import'>('export');
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState('');
  const [exportText] = useState(exportToShowdown(team));
  const hasUnavailableMembers = team.some((member) => member.detailsUnavailable);
  const closeTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    };
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(exportText);
      addToast('Copied to clipboard!', 'success');
    } catch {
      addToast('Could not copy automatically. Select the text and copy manually.', 'info');
    }
  };

  const handleImport = () => {
    // SECURITY: Prevent DoS with large payloads
    if (importText.length > MAX_INPUT_LENGTH) {
      addToast('Input data too large.', 'error');
      return;
    }

    const importedTeam = importFromShowdown(importText, masterPokemonList, setImportError);

    if (importedTeam.length === 0) {
      setImportError((message) => message || 'No valid Pokemon found in the text.');
      return;
    }

    // We need to replace the current team or merge?
    // "Import" usually implies replacing or adding.
    // Let's Replace for simplicity as "Load Team", or maybe append?
    // Given the capacity limit (6), replacing is safer or we fill up to 6.

    // Let's try to fill up to 6.
    // Actually, let's just dispatch SET_TEAM for the whole list (up to 6)

    const finalTeam = importedTeam.slice(0, 6);
    usePokemonStore.getState().setTeam(finalTeam);
    addToast(`Successfully imported ${finalTeam.length} Pokemon!`, 'success');
    if (closeTimeoutRef.current) clearTimeout(closeTimeoutRef.current);
    closeTimeoutRef.current = setTimeout(() => {
      onClose();
    }, 1500);
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Export Team" size="md">
      <div
        className="flex gap-2 mb-4 border-b border-[var(--guide-line)]"
        role="group"
        aria-label="Team transfer"
      >
        <button
          className="guide-dialog-tab py-2 px-4 font-medium"
          aria-pressed={activeTab === 'export'}
          onClick={() => setActiveTab('export')}
        >
          Export
        </button>
        <button
          className="guide-dialog-tab py-2 px-4 font-medium"
          aria-pressed={activeTab === 'import'}
          onClick={() => setActiveTab('import')}
        >
          Import
        </button>
      </div>

      {activeTab === 'export' ? (
        <div className="space-y-4">
          <p id="export-modal-desc" className="text-sm text-[var(--guide-muted)]">
            Copy this text to share your team or use it in Pokemon Showdown.
          </p>
          {hasUnavailableMembers && (
            <p className="rounded-lg border border-amber-400/30 bg-amber-400/10 p-3 text-xs text-amber-900 dark:text-amber-200">
              Some team details are unavailable. Those members are marked as &ldquo;details
              unavailable&rdquo; and will not import as a species.
            </p>
          )}
          <textarea
            readOnly
            value={exportText}
            className={`w-full h-48 p-3 rounded-lg font-mono text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary-500 ${theme === 'dark' ? 'bg-black/30 text-slate-300' : 'bg-slate-100 text-slate-800'}`}
          />
          <button
            onClick={handleCopy}
            className="w-full py-2 bg-teal-700 hover:bg-teal-800 text-white rounded-lg font-bold transition-colors"
          >
            Copy to Clipboard
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <p id="export-modal-desc" className="text-sm text-[var(--guide-muted)]">
            Paste a team (Showdown format) here to load it.
          </p>
          <textarea
            value={importText}
            aria-invalid={!!importError}
            aria-describedby={importError ? 'team-import-error' : undefined}
            onChange={(e) => {
              setImportText(e.target.value);
              setImportError('');
            }}
            maxLength={MAX_INPUT_LENGTH}
            placeholder={`Pikachu @ Light Ball
Ability: Static
EVs: 252 Atk / 252 Spe
- Thunderbolt
- Quick Attack`}
            className={`w-full h-48 p-3 rounded-lg font-mono text-sm resize-none focus:outline-none focus:ring-2 focus:ring-primary-500 ${theme === 'dark' ? 'bg-black/30 text-slate-300' : 'bg-slate-100 text-slate-800'}`}
          />
          {importError && (
            <p
              id="team-import-error"
              role="alert"
              className="text-sm text-red-600 dark:text-red-400"
            >
              {importError}
            </p>
          )}
          <button
            onClick={handleImport}
            disabled={!importText.trim()}
            className="w-full py-2 bg-teal-700 hover:bg-teal-800 disabled:bg-slate-700 disabled:text-slate-300 text-white rounded-lg font-bold transition-colors"
          >
            Import Team
          </button>
        </div>
      )}
    </Modal>
  );
};

export default TeamExportModal;
