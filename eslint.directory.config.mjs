// What Obsidian's community directory lints this repository with, the same as in Fifth Edition Vault.
//
//   npm run lint     # errors only, as CI runs it
//
// The directory's automated review runs eslint-plugin-obsidianmd's recommended config over the source and fails a release on any
// of its errors. Its warnings fail nothing, but the plugin's public page counts them as Risks. Here both are errors, so neither
// reaches a release. Tests are exempt by name, as the scanner exempts them; tool configs and scripts are out.
import { defineConfig, globalIgnores } from 'eslint/config'
import obsidianmd from 'eslint-plugin-obsidianmd'

const recommended = obsidianmd.configs.recommended

// The scanner reports typescript-eslint's type-checked rules as warnings,
// where the recommended config makes some of them errors. Warnings here, as
// there.
const typescriptAsWarnings = Object.fromEntries(
  [...new Set(recommended.flatMap(c => Object.keys(c.rules ?? {})))]
    .filter(rule => rule.startsWith('@typescript-eslint/'))
    .map(rule => [rule, 'warn']),
)

// The rules the recommended config switches on, as its last word on each says.
const severity = value => (Array.isArray(value) ? value[0] : value)
const enabledRules = new Set(
  Object.entries(Object.assign({}, ...recommended.map(c => c.rules ?? {})))
    .filter(([, value]) => !['off', 0].includes(severity(value)))
    .map(([rule]) => rule),
)

// What the directory's page counts as a Risk: of the type-checked rules only these, and every rule of obsidianmd's own that is on.
const SCORECARD_TYPESCRIPT = [
  'no-unsafe-argument',
  'no-unsafe-assignment',
  'no-unsafe-call',
  'no-unsafe-member-access',
  'no-unsafe-return',
  'unbound-method',
  'no-unnecessary-type-assertion',
  'no-deprecated',
]
// What the review of 0.3.0 remarked on besides, as warnings and recommendations.
const REMARKED = [
  'no-floating-promises',
  'no-misused-promises',
  'no-unused-vars',
  'no-explicit-any',
  'no-duplicate-type-constituents',
  'no-this-alias',
  'restrict-plus-operands',
]
// The one exemption the scanner is seen to honour is a file named *.test.*.
const SCANNER_SKIPS = ['**/*.test.*']

// The review also remarks on any call that lists every file in the vault, as "Vault Enumeration".
const VAULT_ENUMERATION = ['getFiles', 'getMarkdownFiles', 'getAllLoadedFiles', 'getAllFolders', 'getRoot', 'recurseChildren']

const scorecardAsErrors = Object.fromEntries([
  ...[...SCORECARD_TYPESCRIPT, ...REMARKED].map(rule => [`@typescript-eslint/${rule}`, 'error']),
  ...[...enabledRules]
    .filter(rule => rule.startsWith('obsidianmd/') && rule !== 'obsidianmd/validate-manifest')
    .map(rule => [rule, 'error']),
])

// Rules of obsidianmd's own that cannot run without types.
const NEEDS_TYPES = new Set(Object.entries(obsidianmd.rules).filter(([, rule]) => rule.meta?.docs?.requiresTypeChecking).map(([rule]) => `obsidianmd/${rule}`))

export default defineConfig([
  // Tool configs and scripts run in Node, never in Obsidian, and the scanner leaves them out.
  globalIgnores(['node_modules', 'dist', 'dist-web', 'sources', 'tools', '**/*.config.ts', '**/*.mjs']),
  ...recommended,
  {
    languageOptions: {
      parserOptions: {
        projectService: true,
      },
    },
  },
  { files: ['**/*.{ts,tsx,js,mjs}'], rules: typescriptAsWarnings },
  {
    files: ['src/**/*.{ts,tsx,js}'],
    ignores: SCANNER_SKIPS,
    rules: {
      ...scorecardAsErrors,
      // The linter takes a typeof test for a guard of newer API; the directory's review does not.
      'no-restricted-syntax': [
        'error',
        {
          selector: "BinaryExpression > UnaryExpression[operator='typeof'] > MemberExpression[object.type='ThisExpression']",
          message:
            "Obsidian's directory does not accept a typeof test as an API guard: use requireApiVersion('<version>').",
        },
      ],
      'no-restricted-properties': [
        'error',
        ...VAULT_ENUMERATION.map(property => ({
          property,
          message: `${property} lists the whole vault, which Obsidian's directory reports as Vault Enumeration. Read a named folder's children instead.`,
        })),
      ],
    },
  },
  // Azgaar's half of the world-making is JavaScript, made by tools/azgaar/build.mjs, and there are no types to go by in it.
  {
    files: ['src/azgaar/generator.worker.js'],
    languageOptions: { parserOptions: { projectService: false, project: null } },
    rules: Object.fromEntries([...Object.keys(typescriptAsWarnings), ...NEEDS_TYPES].map(rule => [rule, 'off'])),
  },
  // The one file that lists the vault, and says why it has to. The README tells it too.
  { files: ['src/obsidian/vault.ts'], rules: { 'no-restricted-properties': 'off' } },
  { files: ['manifest.json'], rules: { 'obsidianmd/validate-manifest': 'error' } },
])
