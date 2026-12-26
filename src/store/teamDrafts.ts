import { create } from 'zustand';

// Both dialogs unmount during backup or deletion. Keep drafts and pending saves
// alive for this page only, separate from the persisted Pokémon store.
export const useSavedTeamDraft = create(() => ({ newTeamName: '', saving: false }));

export const useShowdownDraft = create(() => ({
  importTeamName: 'Imported Team',
  showdownImportText: '',
  isImportingShowdown: false,
}));
