import tseslint from 'typescript-eslint'

/** Package code must stay host-agnostic: nothing from the desktop app or its stores. */
const restrictedImports = {
  patterns: [
    {
      group: ['@/*', '@shared/*', '@renderer/*', '@pro/*'],
      message: 'Desktop app aliases are not available in EasyChart packages.'
    },
    {
      group: ['**/easy-candle-*/**', '**/easy-candle-*'],
      message: 'EasyChart packages must not import from EasyCandle repos.'
    },
    {
      group: [
        '**/replayStore',
        '**/accountStore',
        '**/tradingAccountStore',
        '**/uiLayoutStore',
        '**/themeStore',
        '**/SignInRequiredDialog'
      ],
      message: 'App stores and dialogs belong to the host; pass data in through props or context.'
    }
  ]
}

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**'] },
  {
    files: ['packages/*/src/**/*.{ts,tsx}'],
    languageOptions: { parser: tseslint.parser },
    rules: {
      'no-restricted-imports': ['error', restrictedImports]
    }
  }
)
