import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import SpeedTierAnalysis from './SpeedTierAnalysis';
import { TeamMember } from '../../types';

describe('SpeedTierAnalysis', () => {
  const mockTeam: TeamMember[] = [
    {
      id: 1,
      name: 'Pikachu',
      types: ['electric'],
      imageUrl: 'pikachu.png',
      shinyImageUrl: 'pikachu-shiny.png',
      flavorText: 'Pika Pika',
      stats: [{ name: 'speed', value: 90 }], // Base 90
      ivs: { speed: 31 },
      evs: { speed: 252 },
      selectedNature: 'Jolly', // +Speed
      selectedItem: 'Choice Scarf', // x1.5
    } as TeamMember,
    {
      id: 2,
      name: 'Slowpoke',
      types: ['water', 'psychic'],
      imageUrl: 'slowpoke.png',
      shinyImageUrl: 'slowpoke-shiny.png',
      flavorText: 'Slow...',
      stats: [{ name: 'speed', value: 15 }], // Base 15
      ivs: { speed: 0 },
      evs: { speed: 0 },
      selectedNature: 'Quiet', // +SpA -Spe
      selectedItem: 'Iron Ball', // x0.5
    } as TeamMember,
  ];

  it('renders correctly with team members and benchmarks', () => {
    render(<SpeedTierAnalysis team={mockTeam} theme="light" />);

    expect(screen.getByText(/Speed Tiers/)).toBeInTheDocument();
    expect(screen.getByText('Pikachu')).toBeInTheDocument();
    expect(screen.getByText('Slowpoke')).toBeInTheDocument();

    // Check for benchmarks
    expect(screen.getByText('Regieleki (Max)')).toBeInTheDocument();
  });

  it.each([
    ['Choice Scarf', 459],
    ['choice-scarf', 459],
    ['Iron Ball', 153],
    ['iron-ball', 153],
    ['Macho Brace', 153],
    ['macho-brace', 153],
    ['power-anklet', 153],
    ['Power Anklet', 153],
    ['power-band', 153],
    ['power-belt', 153],
    ['power-bracer', 153],
    ['power-lens', 153],
    ['power-weight', 153],
    ['power-herb', 306],
  ] as const)(
    'applies %s to the level 100 stat without editing the stored item',
    (selectedItem, speed) => {
      const member = { ...mockTeam[0], selectedItem };
      render(<SpeedTierAnalysis team={[member]} theme="light" />);
      expect(screen.getByText(String(speed))).toBeInTheDocument();
      expect(member.selectedItem).toBe(selectedItem);
    }
  );

  it.each([
    ['choice-scarf', undefined, 306],
    ['iron-ball', 'Klutz', 306],
    ['macho-brace', 'Klutz', 153],
    ['power-weight', 'Klutz', 153],
    ['choice-scarf', 'Static', 459],
  ] as const)(
    'uses the selected or default ability with %s (%s)',
    (selectedItem, selectedAbility, speed) => {
      const member = {
        ...mockTeam[0],
        abilities: ['klutz', 'static'],
        selectedItem,
        selectedAbility,
      };
      render(<SpeedTierAnalysis team={[member]} theme="light" />);
      expect(screen.getByText(String(speed))).toBeInTheDocument();
    }
  );

  it.each([
    ['jolly', 306],
    ['  JoLLy ', 306],
    [' QUIET ', 251],
    ['constructor', 279],
  ] as const)('uses imported nature %s before item modifiers', (selectedNature, speed) => {
    const member = { ...mockTeam[0], selectedNature, selectedItem: '' };
    render(<SpeedTierAnalysis team={[member]} theme="light" />);
    expect(screen.getByText(String(speed))).toBeVisible();
    expect(Boolean(screen.queryByText(/assumed neutral/i))).toBe(speed === 279);
  });

  it('does not render if team is empty', () => {
    const { container } = render(<SpeedTierAnalysis team={[]} theme="light" />);
    expect(container).toBeEmptyDOMElement();
  });
});
