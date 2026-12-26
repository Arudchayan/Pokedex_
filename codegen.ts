import type { CodegenConfig } from '@graphql-codegen/cli';

const config: CodegenConfig = {
  overwrite: true,
  schema: 'https://graphql.pokeapi.co/v1beta2',
  documents: 'src/graphql/*.graphql',
  generates: {
    'src/graphql/generated.ts': {
      config: { scalars: { smallint: 'number', float8: 'number' } },
      plugins: ['typescript', 'typescript-operations'],
    },
  },
};

export default config;
