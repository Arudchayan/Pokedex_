import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { UI_CONSTANTS } from '../../constants';
import { usePokemon } from '../../context/PokemonContext';
import { useMediaQuery } from '../../hooks/useMediaQuery';
import { sanitizeString } from '../../utils/securityUtils';
import Modal from '../base/Modal';
import { drawTrainerCard, loadSprite } from './trainerPrint';
import './trainer-card.css';

function makeId() {
  return Math.floor(Math.random() * (UI_CONSTANTS.TRAINER_ID_MAX + 1))
    .toString()
    .padStart(UI_CONSTANTS.TRAINER_ID_PADDING, '0');
}

export default function TrainerCard({ onClose }: { onClose: () => void }) {
  const { teamPokemon: team, favorites } = usePokemon();
  const narrow = useMediaQuery('(max-width: 519px)');
  const [trainerId] = useState(makeId);
  const [name, setName] = useState('Trainer');
  const trainer = name.trim() || 'Trainer';
  const input = useId();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [downloadFailed, setDownloadFailed] = useState(false);
  const [artwork, setArtwork] = useState<{
    team: typeof team;
    images: (HTMLImageElement | null)[];
  }>();
  const sprites = artwork?.team === team ? artwork.images : undefined;
  // Editing the name and changing orientation reuse the decoded images.
  useEffect(() => {
    const controller = new AbortController();
    const urls = team.map((member) =>
      member.detailsUnavailable ? '' : member.isShiny ? member.shinyImageUrl : member.imageUrl
    );
    void Promise.all(urls.map((url) => loadSprite(url, controller.signal))).then((images) => {
      if (!controller.signal.aborted) setArtwork({ team, images });
    });
    return () => controller.abort();
  }, [team]);

  useLayoutEffect(() => {
    setDownloadFailed(false);
    if (!sprites) {
      setState('loading');
      return;
    }
    try {
      if (!canvas.current) throw new Error('Card unavailable');
      drawTrainerCard(canvas.current, {
        trainer,
        trainerId,
        team,
        favorites: favorites.size,
        narrow,
        sprites,
      });
      setState('ready');
    } catch {
      setState('error');
    }
  }, [trainer, trainerId, team, favorites.size, narrow, sprites]);

  const download = () => {
    if (!canvas.current || state !== 'ready') return;
    try {
      const url = canvas.current.toDataURL('image/png');
      if (!url.startsWith('data:image/png;base64,')) throw new Error('PNG unavailable');
      const link = document.createElement('a');
      link.download = `${trainer.replace(/[^\p{Letter}\p{Number}_-]+/gu, '_')}_TrainerCard.png`;
      link.href = url;
      link.click();
      setDownloadFailed(false);
    } catch {
      setDownloadFailed(true);
    }
  };

  const roster = team
    .map(
      (member) =>
        `${member.isShiny ? 'Shiny ' : ''}${member.name}, ${member.detailsUnavailable ? 'details unavailable' : member.types.join(' and ')}`
    )
    .join('; ');
  return (
    <Modal isOpen onClose={onClose} title="Trainer Card" size="md" className="trainer-card">
      <div className="trainer-name">
        <label htmlFor={input}>Trainer Name</label>
        <span>ID No. {trainerId}</span>
        <input
          id={input}
          type="text"
          value={name}
          placeholder="Enter your name..."
          maxLength={UI_CONSTANTS.MAX_TRAINER_NAME_LENGTH}
          onChange={(event) =>
            setName(
              sanitizeString(event.target.value).slice(0, UI_CONSTANTS.MAX_TRAINER_NAME_LENGTH)
            )
          }
        />
      </div>
      <canvas
        ref={canvas}
        role="img"
        hidden={state !== 'ready'}
        aria-label={`${trainer}, ID ${trainerId}, Kanto. Money $${UI_CONSTANTS.DEFAULT_MONEY}. ${favorites.size} favorites. ${team.length} of 6: ${roster || 'Empty team'}`}
      />
      {state === 'loading' && <p role="status">Preparing the card…</p>}
      {state === 'error' && (
        <p role="alert">Could not draw the card. Check that your browser allows canvas images.</p>
      )}
      {state === 'ready' && sprites?.includes(null) && (
        <p role="status">Missing artwork is shown by Pokédex number.</p>
      )}
      {downloadFailed && (
        <p role="alert">The PNG could not be created. Check browser permissions and try again.</p>
      )}
      <button
        type="button"
        className="trainer-download"
        disabled={state !== 'ready'}
        onClick={download}
      >
        Download Image
      </button>
    </Modal>
  );
}
