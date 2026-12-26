import { memo } from 'react';

// Decorative backdrops follow the primary type, independently of encounter data.
const scenes = {
  woodland: {
    sky: '#c6e2b6',
    ink: '#114d3f',
    far: 'M0 67 17 56 29 59 52 42 76 61 99 48 134 70 178 50 191 59 213 43 240 64V168H0Z',
    middle: 'M0 68Q34 63 69 93T140 93Q183 55 240 72V168H0Z',
    near: 'M0 102 8 96 6 88 13 96 21 88 20 100Q59 128 99 119T175 109L203 95 220 99 240 84V168H0Z',
    detail: (
      <path d="M0 52Q18 58 26 76L12 72Q24 80 31 96L14 88Q30 102 34 118H0ZM226 95l-16 9 12-15-6 2 11-15-6 2 7-15 7 15-6-2 11 15V121h-34ZM0 132l15 5-8-17 17 15-2-10 10 12 5-17 2 22 12-3-8 9H0ZM201 145q1-17 17-23l-6 14 18-24-4 20 14-12v42h-39Z" />
    ),
  },
  caldera: {
    sky: '#ffd1a0',
    ink: '#9b3823',
    far: 'M0 78 21 72 59 42 71 42 86 58 114 69 155 49 173 64 200 46 226 64 240 58V168H0Z',
    middle: 'M0 49 19 62 24 74 42 81 62 87 112 105 170 72 185 78 211 69 226 56 240 62V168H0Z',
    near: 'M0 77 18 82 25 96 46 102 67 123 140 128 186 104 200 103 208 84 220 79 230 86 240 80V168H0Z',
    detail: (
      <path d="m0 119 12-5 19 10 2 9 18 2 19 19H0Zm240-16-17 3-9 16-18 5-5 11-15 4-9 15h73ZM12 97l8 5-6 4Zm201-39 6-6-1 8ZM41 51l4-12 2 9ZM204 87l-7 9 6-1Z" />
    ),
  },
  coast: {
    sky: '#b6e1e4',
    ink: '#20547b',
    far: 'M0 75 13 61 32 55 48 64 57 79H153L201 69 209 59 227 61 240 70V168H0Z',
    middle: 'M0 94Q31 85 57 94T112 94T168 94T223 94L240 87V168H0Z',
    near: 'M0 101q20-13 39 0t52 7l72-5q29 13 49-4t28-11v80H0Z',
    detail: (
      <g>
        <path d="M0 109q15-4 26 5t34 3q-4 7-27 4t-33 8Zm240-5q-18-8-27 9t-42 9q15 9 34 2t35-4Z" />
        <path
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          d="M12 77h26M27 81h21M198 88h17M17 131h42m-27 5h15m126-4h27m-7 4h34M188 51q5 0 7 3 2-4 8-5m-24-4q4 0 6 3 1-3 5-4"
        />
      </g>
    ),
  },
  summit: {
    sky: '#e4d9b9',
    ink: '#69543f',
    far: 'M0 70 36 42 54 59 86 35 121 73 145 55 160 72 187 39 220 62 240 47V168H0Z',
    middle: 'M0 60 38 83 55 76 109 114 143 90 184 79 220 56 240 67V168H0Z',
    near: 'M0 80 22 96 39 93 82 124 166 117 191 108 202 91 224 87 240 71V168H0Z',
    detail: <path d="m0 109 23 6 11 12 29 7 26 23H0Zm240-16-19 13-9 19-19 3-26 29h73Z" />,
  },
};

function palette(type: string) {
  switch (type) {
    case 'grass':
    case 'bug':
      return scenes.woodland;
    case 'fire':
    case 'fighting':
      return scenes.caldera;
    case 'water':
    case 'ice':
    case 'flying':
      return scenes.coast;
    case 'psychic':
    case 'fairy':
      return { ...scenes.woodland, sky: '#f3d3dc', ink: '#8e4467' };
    case 'poison':
    case 'dragon':
    case 'ghost':
    case 'dark':
      return { ...scenes.summit, sky: '#dcd6ec', ink: '#4b4269' };
    case 'electric':
      return { ...scenes.summit, sky: '#fbe795', ink: '#87511b' };
    default:
      return scenes.summit;
  }
}

const FieldLandscape = memo(function FieldLandscape({ type, id }: { type: string; id: number }) {
  const scene = palette(type);
  return (
    <svg
      viewBox="0 0 240 160"
      preserveAspectRatio="none"
      className="dex-landscape"
      aria-hidden="true"
      color={scene.ink}
      fill="currentColor"
    >
      <rect width="240" height="160" fill={scene.sky} />
      <g transform={id % 2 ? undefined : 'translate(240 0) scale(-1 1)'}>
        <circle cx={174 + (id % 3) * 6} cy={49} r="29" fill="#fff8de" opacity=".86" />
        <path
          d="M0 34H65l-16-2H0ZM135 46h104l-52-2ZM18 53h82l-28-2H38Z"
          fill="#fffdf0"
          opacity=".75"
        />
        <path d={scene.far} opacity=".22" />
        <path d={scene.middle} opacity=".28" />
        <path d={scene.near} opacity=".37" />
        <g opacity=".68">{scene.detail}</g>
      </g>
      <path d="M0 145Q46 129 116 141T240 137V160H0Z" opacity=".5" />
      <ellipse cx="120" cy="142" rx="65" ry="7" fill="#152624" opacity=".25" />
    </svg>
  );
});

export default FieldLandscape;
