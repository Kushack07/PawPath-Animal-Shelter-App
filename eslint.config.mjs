import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'frontend/dist/**/*', 'node_modules/**/*', 'frontend/src/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
