import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { env } from '../../config/env';
import { TeamMember } from '../../types';
import { matchNature } from '../../utils/nature';
import { exportToShowdown, importFromShowdown, validateShowdownSet } from '../../utils/teamExport';
import { StorageConflictBanner, usePokemon } from '../../context/PokemonContext';
import {
  checkStorageConflict,
  useHasShowdownDraft,
  useStorageConflict,
  STORAGE_CONFLICT_MESSAGE,
  usePokemonStore,
} from '../../store/usePokemonStore';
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
  const conflict = useStorageConflict();
  const hasDraft = isOpen && importText.length > 0;
  useLayoutEffect(() => {
    if (!hasDraft) return;
    useHasShowdownDraft.setState(true);
    return () => useHasShowdownDraft.setState(false);
  }, [hasDraft]);
  const [importError, setImportError] = useState('');
  const exportText = exportToShowdown(team);
  const hasUnavailableMembers = team.some((member) => member.detailsUnavailable);
  const unknownNatures = team
    .filter(({ selectedNature }) => selectedNature && !matchNature(selectedNature))
    .map(({ name }) => name);
  const pending = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(pending.current), []);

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

    // The parser stops at six recognized sets, so validate the full paste first.
    const text = importText.trim().replace(/\r\n?/g, '\n');
    const sets = text.split(/\n\s*\n/);
    const setCount = sets.length;
    const capacity = Math.min(6, env.teamCapacity);
    if (setCount > capacity) {
      setImportError(`This team has ${setCount} sets. Import at most ${capacity} Pokemon.`);
      return;
    }

    for (const [index, set] of sets.entries()) {
      const error = validateShowdownSet(set);
      if (error) {
        setImportError(`Set ${index + 1}, ${error}`);
        return;
      }
    }
    const importedTeam = importFromShowdown(text, masterPokemonList, setImportError);

    if (importedTeam.length === 0) {
      setImportError((message) => message || 'No valid Pokemon found in the text.');
      return;
    }

    if (importedTeam.length !== setCount) {
      setImportError('Some Pokemon were not recognized. Check each species name before importing.');
      return;
    }
    if (new Set(importedTeam.map((member) => member.id)).size !== importedTeam.length) {
      setImportError(
        'Remove duplicate species before importing. Each species can appear only once.'
      );
      return;
    }

    const current = usePokemonStore.getState();
    if (checkStorageConflict()) {
      setImportError(STORAGE_CONFLICT_MESSAGE);
      return;
    }
    if (
      team.length === importedTeam.length &&
      team.every((member, index) => member.id === importedTeam[index].id) &&
      exportText === exportToShowdown(importedTeam)
    ) {
      addToast('This team is already loaded.', 'info');
      return;
    }
    const commit = () => {
      if (checkStorageConflict() || !current.setTeam(importedTeam)) {
        setImportError(STORAGE_CONFLICT_MESSAGE);
        return;
      }
      addToast(`Successfully imported ${importedTeam.length} Pokemon!`, 'success');
      onClose();
    };
    if (!current.team.length && !team.length) {
      commit();
      return;
    }
    if (
      window.confirm('Replace your current team and its customizations with the imported team?')
    ) {
      // Let the browser process storage updates queued while confirm blocked this tab.
      pending.current = window.setTimeout(commit, 0);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Export Team" size="md">
      {conflict && hasDraft && <StorageConflictBanner inline />}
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
          {unknownNatures.length > 0 && (
            <p id="export-nature-warning" className="text-sm font-medium text-[var(--guide-ink)]">
              Choose a valid nature in the team editor for {unknownNatures.join(', ')} before
              importing this text into Showdown. Your saved values are unchanged.
            </p>
          )}
          <textarea
            aria-label="Showdown team to export"
            aria-describedby={unknownNatures.length ? 'export-nature-warning' : undefined}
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
            Paste a Showdown team with a blank line between Pokemon. Nicknames and gender markers
            are not saved.
          </p>
          <textarea
            aria-label="Showdown team to import"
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
