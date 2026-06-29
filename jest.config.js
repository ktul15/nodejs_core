const { createDefaultPreset } = require('ts-jest');

// ts-jest's generated preset is the jest-30-supported form; building the
// transform by hand trips jest 30's transformer resolution.
const tsJestTransform = createDefaultPreset({ tsconfig: 'tsconfig.test.json' });

/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  testEnvironment: 'node',
  ...tsJestTransform,
  setupFiles: ['<rootDir>/tests/env.setup.ts'],
  setupFilesAfterEnv: ['<rootDir>/tests/setup.ts'],
  testMatch: ['**/tests/**/*.test.ts'],
  collectCoverageFrom: ['src/**/*.ts', '!src/server.ts'],
};
