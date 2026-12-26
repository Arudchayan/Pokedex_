import './tool-directory.css';

const symbols = {
  keyboard: 'M2 5h20v14H2ZM6 9h.5M10 9h.5M14 9h.5M18 9h.5M7 12h.5M11 12h.5M15 12h.5M8 15h8',
  move: 'M12 3 9 9l-6 3 6 3 3 6 3-6 6-3-6-3Z',
  ability: 'M13 2 4 14h7l-1 8 10-13h-8Z',
  item: 'M5 8h14l2 13H3ZM9 8V6a3 3 0 0 1 6 0v2M8 13h8',
  nature: 'M5 17C1 8 11 6 21 3c0 11-5 19-15 15M3 21l12-12',
  type: 'M12 2 21 7v10l-9 5-9-5V7ZM3 7l9 5 9-5m-9 5v10',
  damage: 'M4 3h16v18H4ZM8 8h8m-8 5h1m3 0h.5m3.5 0h.5M8 17h1m3 0h.5m3.5 0h.5',
  stat: 'M3 4v17h18M8 16v-5m5 5V4m5 12V8',
  catch: 'M2 12h6m8 0h6M8 12a4 4 0 1 0 8 0 4 4 0 1 0-8 0ZM2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0Z',
  breed: 'M4 14C4 9 8 2 12 2s8 7 8 12a8 8 0 0 1-16 0Zm1-4 4 3 3-3 3 3 4-3',
  shiny: 'M9 5q0 8 7 8-7 0-7 8 0-8-7-8 7 0 7-8Zm9-3q0 5 4 5-4 0-4 5 0-5-4-5 4 0 4-5Z',
  game: 'M7 5h10q3 0 4 5l1 7q0 5-6-1H8q-6 6-6 1l1-7q1-5 4-5ZM6 11h4M8 9v4m7-1h.5m2-2h.5',
  award: 'M6 3h12v6a6 6 0 0 1-12 0ZM6 5H2q0 6 4 6m12-6h4q0 6-4 6m-6 4v6m-5 0h10',
  guide: 'M2 5q5-2 10 1 5-3 10-1v14q-5-2-10 1-5-3-10-1ZM12 6v14',
  walk: 'M14 3a1.5 1.5 0 1 1 0 3 1.5 1.5 0 1 1 0-3ZM6 13l2-4 4-1 4 4h3m-7-4-2 7-5 6m5-6 5 2 2 5',
  data: 'M3 5a9 3 0 0 0 18 0A9 3 0 0 0 3 5Zm0 0v14a9 3 0 0 0 18 0V5M3 12a9 3 0 0 0 18 0',
  compare: 'M3 7h18l-4-4M21 17H3l4 4',
  sound: 'M3 10h4l5-5v14l-5-5H3Zm13-2q4 4 0 8m3-11q6 7 0 14',
  random: 'M3 3h18v18H3ZM7 7h1m8 0h1m-5 5h.5M7 17h1m8 0h1',
  external: 'M14 3h7v7m0-7L10 14M9 5H4v15h15v-5',
};

export type ToolName = keyof typeof symbols;
export function ToolIcon({ name }: { name: ToolName }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      width="19"
      height="19"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={symbols[name]} />
    </svg>
  );
}

export type ToolItem = {
  label: string;
  icon: ToolName;
  onClick: () => void;
  pressed?: boolean;
};

type Action =
  | 'keyboard'
  | 'move'
  | 'ability'
  | 'item'
  | 'nature'
  | 'type'
  | 'damage'
  | 'stat'
  | 'catch'
  | 'breed'
  | 'shiny'
  | 'game'
  | 'award'
  | 'guide'
  | 'walk'
  | 'data';

export function toolGroups(
  actions: Record<Action, () => void>,
  preferences: ToolItem[] = [],
  compare?: ToolItem
) {
  const item = (icon: Action, label: string): ToolItem => ({ icon, label, onClick: actions[icon] });
  return [
    {
      title: 'Reference',
      items: [
        item('move', 'Move Dex'),
        item('ability', 'Ability Dex'),
        item('item', 'Item Dex'),
        item('nature', 'Nature Chart'),
        item('type', 'Type Chart'),
        ...(compare ? [compare] : []),
      ],
    },
    {
      title: 'Calculators',
      items: [
        item('damage', 'Damage Calculator'),
        item('stat', 'Stat Calculator'),
        item('catch', 'Catch Calculator'),
        item('breed', 'Breeding Calculator'),
        item('shiny', 'Shiny Odds Calculator'),
      ],
    },
    {
      title: 'Challenges',
      items: [item('game', 'Game Hub'), item('award', 'Achievements')],
    },
    {
      title: 'Settings & help',
      items: [
        ...preferences,
        item('keyboard', 'Keyboard Shortcuts'),
        item('guide', 'Start Walkthrough'),
        item('walk', 'Pokémon Walkers'),
        item('data', 'Data Management'),
      ],
    },
  ];
}
