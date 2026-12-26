import { useEffect, useRef, useState } from 'react';
import type { TeamMember } from '../../types';
import { exportTeamToClipboard } from '../../utils/teamExport';
import { TeamLinkSizeError, teamShareUrl } from '../../utils/urlCompression';
import { TIMEOUT_DELAYS } from '../../constants';

interface TeamBuilderActionsProps {
  team: TeamMember[];
  onShowExport: () => void;
  onShowSavedTeams: () => void;
  onShowTrainerCard: () => void;
  onShowAnalytics: () => void;
  showAnalytics: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
  onRandomize: () => void;
  hasFilteredPokemon: boolean;
}

const paths = {
  save: 'M5 3h11l5 5v13H3V3h2Zm2 0v6h9V3M7 21v-8h10v8',
  undo: 'M9 4 3 10l6 6M3 10h11a7 7 0 0 1 7 7v2',
  export: 'M12 3v12m-5-5 5 5 5-5M4 15v6h16v-6',
  shuffle: 'M3 6h3c5 0 7 12 12 12h3m-3-3 3 3-3 3M3 18h3c2 0 3-2 4-3m4-6c1-2 2-3 4-3h3m-3-3 3 3-3 3',
  clear: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  card: 'M2 4h20v16H2zM14 10h5m-5 4h3M5 16a3 3 0 0 1 6 0M10 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  chart: 'M5 20V10m7 10V4m7 16v-7',
  copy: 'M9 9h12v12H9zM5 15H3V3h12v2',
  link: 'M10 14l4-4m-3-3 2-2a4.25 4.25 0 0 1 6 6l-2 2m-4 4-2 2a4.25 4.25 0 0 1-6-6l2-2',
};

function Icon({ name }: { name: keyof typeof paths | 'redo' }) {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path
        d={paths[name === 'redo' ? 'undo' : name]}
        transform={name === 'redo' ? 'translate(24 0) scale(-1 1)' : undefined}
      />
    </svg>
  );
}

export default function TeamBuilderActions(props: TeamBuilderActionsProps) {
  const [message, setMessage] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy(link: boolean) {
    let duration: number = TIMEOUT_DELAYS.STATUS_MESSAGE;
    try {
      if (link) {
        const url = teamShareUrl(props.team);
        await navigator.clipboard.writeText(url);
        setMessage('Link copied');
      } else {
        setMessage((await exportTeamToClipboard(props.team)) ? 'Team copied' : 'Copy failed');
      }
    } catch (error) {
      if (error instanceof TeamLinkSizeError) duration = 8000;
      setMessage(error instanceof TeamLinkSizeError ? error.message : 'Copy failed');
    }
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMessage(''), duration);
  }

  return (
    <div className="team-actions">
      <div role="group" aria-label="Manage team">
        <button
          type="button"
          title="Saved Teams"
          aria-label="Save or load a team"
          onClick={props.onShowSavedTeams}
        >
          <Icon name="save" />
          Save or load
        </button>
        <button
          type="button"
          title="Fill empty slots from the filtered Pokémon"
          aria-label="Random team members for empty slots"
          disabled={!props.hasFilteredPokemon}
          onClick={props.onRandomize}
        >
          <Icon name="shuffle" />
          Random
        </button>
        <button
          type="button"
          title="Export Team"
          aria-label="Export team"
          onClick={props.onShowExport}
        >
          <Icon name="export" />
          Export
        </button>
      </div>
      <div role="group" aria-label="Edit team">
        <button
          type="button"
          title="Undo"
          aria-label="Undo last action"
          disabled={!props.canUndo}
          onClick={props.onUndo}
        >
          <Icon name="undo" />
          Undo
        </button>
        <button
          type="button"
          title="Redo"
          aria-label="Redo last action"
          disabled={!props.canRedo}
          onClick={props.onRedo}
        >
          <Icon name="redo" />
          Redo
        </button>
        <button
          type="button"
          title="Clear Team"
          aria-label="Clear team"
          disabled={!props.team.length}
          onClick={props.onClear}
        >
          <Icon name="clear" />
          Clear
        </button>
      </div>
      <details key={props.team.length ? 'roster' : 'empty'} open={props.team.length > 0}>
        <summary>Team tools</summary>
        <div role="group" aria-label="Team tools">
          <button
            type="button"
            title="Toggle Analytics"
            aria-label="Team analysis"
            aria-pressed={props.showAnalytics}
            onClick={props.onShowAnalytics}
          >
            <Icon name="chart" />
            Analysis
          </button>
          <button
            type="button"
            title="Trainer Card"
            aria-label="Show trainer card"
            onClick={props.onShowTrainerCard}
          >
            <Icon name="card" />
            Card
          </button>
          <button
            type="button"
            title="Copy to Clipboard"
            aria-label="Copy team to clipboard"
            onClick={() => copy(false)}
          >
            <Icon name="copy" />
            Copy
          </button>
          <button
            type="button"
            title="Share Link"
            aria-label="Share team link"
            onClick={() => copy(true)}
          >
            <Icon name="link" />
            Link
          </button>
        </div>
      </details>
      <p role="status">{message}</p>
    </div>
  );
}
