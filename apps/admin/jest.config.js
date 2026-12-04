const { pathsToModuleNameMapper } = require("ts-jest");
const { compilerOptions } = require("./tsconfig");

const moduleNameMapper = pathsToModuleNameMapper(compilerOptions.paths, {
  prefix: "<rootDir>/",
});

const shared = {
  preset: "ts-jest",
  testEnvironment: "node",
  moduleNameMapper,
  modulePaths: ["<rootDir>"],
  moduleDirectories: ["src", "node_modules", "tests"],
  moduleFileExtensions: ["js", "json", "jsx", "node", "ts", "tsx"],
  transform: {
    "\\.(gql|graphqls)$": "@graphql-tools/jest-transform",
  },
};

module.exports = {
  projects: [
    {
      ...shared,
      displayName: "integration",
      setupFilesAfterEnv: ["<rootDir>/tests/testSetup.ts"],
      testMatch: ["**/*.test.ts"],
      testPathIgnorePatterns: ["/node_modules/", "/components/homepage/", "/components/publications/", "/publication-tests/"],
    },
    {
      ...shared,
      displayName: "discovery",
      testMatch: ["<rootDir>/src/components/homepage/**/*.test.{ts,tsx}"],
      transform: {
        ...shared.transform,
        "^.+\\.[jt]sx?$": [
          "ts-jest",
          { isolatedModules: true, tsconfig: { jsx: "react-jsx" } },
        ],
      },
    },
    {
      ...shared,
      displayName: "publication-ui",
      testMatch: ["<rootDir>/src/components/publications/**/*.test.ts"],
      transform: {
        ...shared.transform,
        "^.+\\.[jt]sx?$": [
          "ts-jest",
          { isolatedModules: true, tsconfig: { jsx: "react-jsx" } },
        ],
      },
    },
  ],
};
