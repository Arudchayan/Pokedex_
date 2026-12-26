import TypeBadge from '../charts/TypeBadge';
import DetailSection from './DetailSection';

interface TypeDefenseSectionProps {
  theme: string;
  typeEffectiveness: Record<string, string[]>;
}

const defenses = [
  [4, 'Extremely weak to'],
  [2, 'Weak to'],
  [0.5, 'Resists'],
  [0.25, 'Strongly resists'],
  [0, 'Immune to'],
] as const;

export default function TypeDefenseSection({ theme, typeEffectiveness }: TypeDefenseSectionProps) {
  return (
    <DetailSection title="Type Defenses" theme={theme}>
      <div className="species-defenses">
        {defenses.map(([multiplier, label]) => {
          const types = typeEffectiveness[multiplier];
          if (!types?.length) return null;
          return (
            <div key={multiplier} data-weak={multiplier > 1}>
              <p>
                <strong>{multiplier}×</strong> {label}
              </p>
              {types.map((type) => (
                <TypeBadge key={type} type={type} />
              ))}
            </div>
          );
        })}
      </div>
    </DetailSection>
  );
}
