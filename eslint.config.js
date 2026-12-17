// ESLint (flat config): wyłapuje literówki, nieużywane zmienne i błędy logiczne.
import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['frontend/js/vendor/**', 'dist/**', 'coverage/**', 'node_modules/**'] },
  js.configs.recommended,
  {
    languageOptions: { ecmaVersion: 2023, sourceType: 'module' },
    rules: {
      'no-unused-vars': ['error', { args: 'none', ignoreRestSiblings: true, caughtErrors: 'none' }],
      eqeqeq: ['error', 'always'],
      'no-var': 'error',
      'prefer-const': 'error',
      'no-implicit-globals': 'error',
      'no-shadow': ['error', { builtinGlobals: false }]
    }
  },
  {
    files: ['frontend/js/**/*.js'],
    languageOptions: { globals: { ...globals.browser } }
  },
  {
    files: ['frontend/sw.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.serviceworker } }
  },
  {
    files: ['tests/**/*.js', 'scripts/**/*.mjs', 'eslint.config.js'],
    languageOptions: { globals: { ...globals.node } }
  }
];
