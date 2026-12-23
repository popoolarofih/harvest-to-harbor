import { defineConfig } from 'vitest/config';
// Needs the Firestore emulator: run with `npm run test:rules`.
export default defineConfig({ test: { environment: 'node', include: ['rules/**/*.test.ts'] } });
