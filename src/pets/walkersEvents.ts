import { WALKERS_STORAGE_KEY } from './walkersSettings';

const EVENT_NAME = 'pokedex-walkers-settings-changed';

export function notifyWalkersSettingsChanged() {
  window.dispatchEvent(new CustomEvent(EVENT_NAME));
}

export function onWalkersSettingsChanged(handler: () => void) {
  const listener = () => handler();
  const onStorage = (event: StorageEvent) => {
    if (event.key === WALKERS_STORAGE_KEY || event.key === null) handler();
  };
  window.addEventListener(EVENT_NAME, listener);
  window.addEventListener('storage', onStorage);
  return () => {
    window.removeEventListener(EVENT_NAME, listener);
    window.removeEventListener('storage', onStorage);
  };
}
