import React, { useState, useEffect, memo, useRef, useCallback, useId } from 'react';
import { TeamMember } from '../../types';
import { sanitizeString } from '../../utils/securityUtils';
import { SAVED_TEAMS_FULL_MESSAGE, TIMEOUT_DELAYS, UI_CONSTANTS } from '../../constants';
import {
  usePokemonStore,
  useStorageConflict,
  STORAGE_CONFLICT_MESSAGE,
} from '../../store/usePokemonStore';
import type { SavedTeamEntry } from '../../store/pokemonStoreTypes';
import { useSavedTeamDraft } from '../../store/teamDrafts';
import { StorageConflictBanner } from '../../context/PokemonContext';
import Modal from '../base/Modal';
import './saved-teams.css';

const MAX_TEAM_NAME_LENGTH = 30;
const PAGE_SIZE = 8;

const SavedRoster = memo(function SavedRoster({
  saved,
  confirming,
  onLoad,
  onDelete,
}: {
  saved: SavedTeamEntry;
  confirming: boolean;
  onLoad: (team: TeamMember[]) => void;
  onDelete: (id: string) => void;
}) {
  const title = useId();
  return (
    <article className="saved-roster" aria-labelledby={title}>
      <header>
        <h4 id={title}>{saved.name || 'Unnamed team'}</h4>
        <span>{new Date(saved.updatedAt).toLocaleDateString()}</span>
      </header>
      <div className="saved-members">
        {saved.team.map((member) =>
          member.imageUrl && !member.detailsUnavailable ? (
            <img
              key={member.id}
              src={member.imageUrl}
              alt={member.name}
              title={member.name}
              loading="lazy"
              width="40"
              height="40"
            />
          ) : (
            <span
              key={member.id}
              role="img"
              title={`${member.name} — image unavailable`}
              aria-label={`${member.name}, image unavailable`}
            >
              #{member.id}
            </span>
          )
        )}
        {Array.from({ length: 6 - saved.team.length }, (_, place) => (
          <i aria-hidden="true" key={`empty-${place}`} />
        ))}
      </div>
      <footer>
        <button type="button" aria-describedby={title} onClick={() => onLoad(saved.team)}>
          Load
        </button>
        <button
          type="button"
          aria-describedby={title}
          aria-label={confirming ? 'Confirm deletion' : 'Delete team'}
          data-confirm={confirming}
          onClick={() => onDelete(saved.id)}
        >
          {confirming ? 'Confirm deletion' : 'Delete'}
        </button>
      </footer>
    </article>
  );
});

interface SavedTeamsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentTeam: TeamMember[];
  onLoadTeam: (team: TeamMember[]) => boolean | void;
  theme: 'dark' | 'light';
}

const SavedTeamsModal: React.FC<SavedTeamsModalProps> = memo(
  ({ isOpen, onClose, currentTeam, onLoadTeam }) => {
    // Read from Zustand store — single source of truth
    const savedTeams = usePokemonStore((s) => s.savedTeams);
    const full = savedTeams.length >= UI_CONSTANTS.MAX_SAVED_TEAMS;
    const saveTeamEntry = usePokemonStore((s) => s.saveTeamEntry);
    const deleteSavedTeam = usePokemonStore((s) => s.deleteSavedTeam);

    const { newTeamName, saving } = useSavedTeamDraft();
    const [error, setError] = useState<string | null>(null);
    const [deleteConfirmationId, setDeleteConfirmationId] = useState<string | null>(null);
    const deleteConfirmTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
    const draftRef = useRef<HTMLInputElement>(null);
    const rosterRef = useRef<HTMLDivElement>(null);
    const nameId = useId();
    const [filter, setFilter] = useState('');
    const [limit, setLimit] = useState(PAGE_SIZE);
    const query = filter.trim().toLowerCase();
    const matches = query
      ? savedTeams.filter(
          ({ name, team }) =>
            name.toLowerCase().includes(query) ||
            team.some((member) => member.name.toLowerCase().includes(query))
        )
      : savedTeams;
    const hasUnavailableMembers = currentTeam.some((member) => member.detailsUnavailable);

    useEffect(() => {
      if (isOpen) {
        setError(null);
        setDeleteConfirmationId(null);
        setFilter('');
        setLimit(PAGE_SIZE);
      }
    }, [isOpen]);

    useEffect(() => {
      return () => {
        if (deleteConfirmTimeoutRef.current) clearTimeout(deleteConfirmTimeoutRef.current);
      };
    }, []);

    const handleSaveCurrentTeam = async () => {
      if (saving || full) return;
      if (!crypto.randomUUID) {
        setError('Use HTTPS in a browser with Web Locks to save teams.');
        return;
      }
      const trimmedName = newTeamName.trim();
      if (!trimmedName) {
        setError('Please enter a team name.');
        return;
      }

      // SECURITY: Validate input length
      if (trimmedName.length > MAX_TEAM_NAME_LENGTH) {
        setError(`Team name must be ${MAX_TEAM_NAME_LENGTH} characters or less.`);
        return;
      }

      if (currentTeam.length === 0) {
        setError('Cannot save an empty team.');
        return;
      }

      if (hasUnavailableMembers) {
        setError('Some team details are unavailable. Reload Pokémon data before saving this team.');
        return;
      }

      // SECURITY: Sanitize input to prevent stored XSS or injection
      const sanitizedName = sanitizeString(trimmedName).trim();
      if (!sanitizedName || sanitizedName.length > MAX_TEAM_NAME_LENGTH) {
        setError('Enter a team name with 1 to 30 valid characters.');
        return;
      }

      const newTeam: SavedTeamEntry = {
        id: crypto.randomUUID(),
        name: sanitizedName,
        team: currentTeam,
        updatedAt: Date.now(),
      };

      useSavedTeamDraft.setState({ saving: true });
      const saved = await saveTeamEntry(newTeam);
      useSavedTeamDraft.setState(saved ? useSavedTeamDraft.getInitialState() : { saving: false });
      if (!saved) {
        if (usePokemonStore.getState().savedTeams.length >= UI_CONSTANTS.MAX_SAVED_TEAMS) return;
        setError(
          useStorageConflict.getState()
            ? STORAGE_CONFLICT_MESSAGE
            : 'Could not save the team. Check browser storage and try again.'
        );
        return;
      }
      setError(null);
      setFilter('');
      setLimit(PAGE_SIZE);
    };

    const handleDeleteClick = useCallback(
      (id: string) => {
        if (deleteConfirmationId === id) {
          deleteSavedTeam(id);
          setDeleteConfirmationId(null);
          draftRef.current?.focus();
        } else {
          setDeleteConfirmationId(id);
          // Auto-reset confirmation after 3 seconds
          if (deleteConfirmTimeoutRef.current) clearTimeout(deleteConfirmTimeoutRef.current);
          deleteConfirmTimeoutRef.current = setTimeout(
            () => setDeleteConfirmationId((current) => (current === id ? null : current)),
            TIMEOUT_DELAYS.DELETE_CONFIRMATION
          );
        }
      },
      [deleteConfirmationId, deleteSavedTeam]
    );

    const handleLoad = useCallback(
      (team: TeamMember[]) => {
        if (onLoadTeam(team) === false) {
          setError(STORAGE_CONFLICT_MESSAGE);
          return;
        }
        onClose();
      },
      [onLoadTeam, onClose]
    );

    return (
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        title="Saved Teams"
        size="md"
        className="saved-teams"
      >
        <StorageConflictBanner inline />
        <div className="library-form">
          <label htmlFor={nameId}>New team name</label>
          <div>
            <input
              id={nameId}
              ref={draftRef}
              type="text"
              value={newTeamName}
              disabled={saving}
              onChange={(e) => useSavedTeamDraft.setState({ newTeamName: e.target.value })}
              placeholder="e.g., Rain Dance Team"
              maxLength={MAX_TEAM_NAME_LENGTH}
              onKeyDown={(e) =>
                e.key === 'Enter' && !e.nativeEvent.isComposing && handleSaveCurrentTeam()
              }
            />
            <button
              onClick={handleSaveCurrentTeam}
              disabled={full || saving || currentTeam.length === 0 || hasUnavailableMembers}
              aria-describedby={full ? 'saved-teams-limit' : undefined}
            >
              Save
            </button>
          </div>
          {full && (
            <p id="saved-teams-limit" role="status" className="mt-2 text-sm">
              {SAVED_TEAMS_FULL_MESSAGE}
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          {hasUnavailableMembers && (
            <p>Some team details are unavailable. Reload Pokémon data before saving this team.</p>
          )}
          {currentTeam.length === 0 && <p>Add Pokémon to your team to save it.</p>}
        </div>

        <h3 className="library-title">
          Your library{' '}
          <span>
            {savedTeams.length}/{UI_CONSTANTS.MAX_SAVED_TEAMS}
          </span>
        </h3>
        {(savedTeams.length > PAGE_SIZE || filter) && (
          <label className="library-search">
            Find a team or Pokémon
            <input
              type="search"
              value={filter}
              onChange={(event) => {
                setFilter(event.target.value);
                setDeleteConfirmationId(null);
                setLimit(PAGE_SIZE);
              }}
            />
          </label>
        )}
        <div className="library-rosters" ref={rosterRef}>
          {savedTeams.length === 0 ? (
            <p>No saved teams yet.</p>
          ) : !matches.length ? (
            <p role="status">No matching teams.</p>
          ) : (
            matches
              .slice(0, limit)
              .map((saved) => (
                <SavedRoster
                  key={saved.id}
                  saved={saved}
                  confirming={deleteConfirmationId === saved.id}
                  onLoad={handleLoad}
                  onDelete={handleDeleteClick}
                />
              ))
          )}
        </div>
        {matches.length > PAGE_SIZE && (
          <div className="library-more">
            <span role="status">
              Showing {Math.min(limit, matches.length)} of {matches.length}
            </span>
            {matches.length > limit && (
              <button
                type="button"
                onClick={() => {
                  setLimit(limit + PAGE_SIZE);
                  requestAnimationFrame(() =>
                    rosterRef.current?.children[limit]?.querySelector('button')?.focus()
                  );
                }}
              >
                Show more teams
              </button>
            )}
          </div>
        )}
      </Modal>
    );
  }
);

SavedTeamsModal.displayName = 'SavedTeamsModal';

export default SavedTeamsModal;
