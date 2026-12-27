{
  "name": "{{PACKAGE_NAME}}",
  "version": "0.0.0",
  "private": true,
  "engines": { "node": "{{NODE_ENGINE}}" },
  "scripts": {
    "build": "tsc -p tsconfig.json",
    "test:unit": "npm run build && node --test dist/test/unit/item-policy.spec.js dist/test/unit/item-service.spec.js dist/test/config-abuse.spec.js dist/test/admin-security.spec.js dist/test/keycloak-saga.spec.js",
    "test:integration": "npm run build && node --test dist/test/integration/item-repository.spec.js dist/test/integration/item-route-audit.spec.js",
    "test:e2e": "npm run build && node --test dist/test/e2e/item-auth.e2e-spec.js dist/test/e2e/item-validation.e2e-spec.js dist/test/e2e/item-read-only.e2e-spec.js",
    "test:profile": "{{#SIMPLE}}node -e \"process.exit(0)\"{{/SIMPLE}}{{#ENTERPRISE}}npm run build && node --test dist/test/tenant-isolation.spec.js dist/test/workflow-concurrency.spec.js dist/test/bulk-import.spec.js dist/test/export-scope.spec.js{{/ENTERPRISE}}",
    "test": "npm run test:unit && npm run test:integration && npm run test:e2e && npm run test:profile"
  },
  "dependencies": {
    "jose": "{{JOSE_VERSION}}",
    {{OTHER_DEPENDENCIES}}
  },
  "devDependencies": {{DEV_DEPENDENCIES}}
}
