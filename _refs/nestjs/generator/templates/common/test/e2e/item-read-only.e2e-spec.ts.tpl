import assert from 'node:assert/strict';
import test from 'node:test';
import { auditItemControllerRoutes } from '../../src/items/item-route-audit';

test('route audit exposes only operations rendered for this project', () => {
  const routes = auditItemControllerRoutes();
{{#READ_ONLY}}  assert.equal(routes.some((route) => route.mutation), false);
{{/READ_ONLY}}{{#MUTATIONS}}  assert.equal(routes.some((route) => route.mutation), true);
{{/MUTATIONS}}  assert.equal(routes.every((route) => route.permission.length > 0), true);
});
