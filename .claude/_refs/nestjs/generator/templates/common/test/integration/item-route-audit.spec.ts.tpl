import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { All, Delete, Head, Options, Patch, RequestMapping, RequestMethod, SetMetadata } from '@nestjs/common';
import { METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { Protected } from '../../src/auth/policy';
import { ItemController } from '../../src/items/item.controller';
import { auditItemControllerRoutes, ITEM_ROUTES } from '../../src/items/item-route-audit';

function assertDeclaredRoutes() {
  const identities = ITEM_ROUTES.map((route) => `${route.method} ${route.path}`);
  assert.equal(new Set(identities).size, identities.length);
  assert.equal(ITEM_ROUTES.every((route) => route.protected && route.permission.length > 0), true);
  const actual = auditItemControllerRoutes();
  for (const route of actual) {
    assert.equal(route.protected, true, `${route.method} ${route.path} missing authentication/policy guards`);
  }
  assert.deepEqual(
    actual.map((route) => `${route.method} ${route.path}`).sort(),
    identities.sort(),
  );
  for (const expected of ITEM_ROUTES) {
    const route = actual.find((candidate) => candidate.method === expected.method && candidate.path === expected.path);
    assert.equal(route?.permission, expected.permission);
    if (expected.validators.length > 0) assert.ok((route?.validators.length ?? 0) > 0, `${expected.method} ${expected.path} missing validation pipe`);
  }
}

test('route audit has unique explicit protected routes with permission metadata', assertDeclaredRoutes);

function addAuditFixture(t: TestContext, handler: () => void) {
  Object.defineProperty(ItemController.prototype, 'auditFixture', { configurable: true, value: handler });
  t.after(() => { Reflect.deleteProperty(ItemController.prototype, 'auditFixture'); });
}

for (const [method, decorate] of [
  ['DELETE', Delete], ['PATCH', Patch], ['ALL', All], ['HEAD', Head], ['OPTIONS', Options],
] as const) {
  test(`route audit rejects an unprotected ${method} handler`, (t) => {
    class Fixture {
      @decorate('audit-fixture')
      handle() {}
    }
    addAuditFixture(t, Fixture.prototype.handle);
    assert.throws(assertDeclaredRoutes, new RegExp(`${method} /items/audit-fixture missing authentication/policy guards`));
  });
}

for (const [method, value] of Object.entries(RequestMethod)) {
  if (typeof value !== 'number') continue;
  const routeDecorator = RequestMapping({ path: 'audit-fixture', method: value });
  test(`route audit reports protected ${method} and its mutation classification`, (t) => {
    class Fixture {
      @routeDecorator
      @Protected('items:read')
      handle() {}
    }
    addAuditFixture(t, Fixture.prototype.handle);
    const route = auditItemControllerRoutes().find((candidate) => candidate.path === '/items/audit-fixture');
    assert.ok(route, `missing ${method} route`);
    assert.equal(route.method, method);
    assert.equal(route.protected, true);
    assert.equal(route.permission, 'items:read');
    assert.equal(route.mutation, !['GET', 'HEAD', 'OPTIONS'].includes(method));
    assert.throws(assertDeclaredRoutes, {
      code: 'ERR_ASSERTION',
      message: new RegExp(`${method} /items/audit-fixture`),
    });
  });
}

for (const value of [999, 'GET', undefined]) {
  test(`route audit rejects invalid request method metadata (${value})`, (t) => {
    class Fixture {
      @SetMetadata(METHOD_METADATA, value)
      handle() {}
    }
    addAuditFixture(t, Fixture.prototype.handle);
    assert.throws(auditItemControllerRoutes, /unknown request method.*auditFixture/iu);
  });
}

test('route audit rejects a route path with missing method metadata', (t) => {
  class Fixture {
    @SetMetadata(PATH_METADATA, 'audit-fixture')
    handle() {}
  }
  addAuditFixture(t, Fixture.prototype.handle);
  assert.throws(auditItemControllerRoutes, /unknown request method.*auditFixture/iu);
});

test('route audit ignores ordinary controller helpers', (t) => {
  const expected = auditItemControllerRoutes();
  addAuditFixture(t, () => {});
  assert.deepEqual(auditItemControllerRoutes(), expected);
});
