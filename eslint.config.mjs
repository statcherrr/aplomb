import * as tsParser from "@typescript-eslint/parser"
import coreWebVitals from "eslint-config-next/core-web-vitals"
import typescriptConfig from "eslint-config-next/typescript"

const config = [
  ...coreWebVitals.map((c) => {
    if (c.languageOptions && c.languageOptions.parser) {
      return {
        ...c,
        languageOptions: {
          ...c.languageOptions,
          parser: tsParser,
        },
      }
    }
    return c
  }),
  ...typescriptConfig.map((c) => {
    if (c.languageOptions && c.languageOptions.parser) {
      return {
        ...c,
        languageOptions: {
          ...c.languageOptions,
          parser: tsParser,
        },
      }
    }
    return c
  }),
  {
    ignores: [".next/**", "node_modules/**", "dist/**"],
  },
]

export default config