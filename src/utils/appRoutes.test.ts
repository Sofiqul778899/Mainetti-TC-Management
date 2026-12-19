import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  APP_ROUTES,
  APP_TITLE_SUFFIX,
  getDocumentTitleForTab,
  getPathForTab,
  getTabFromPathname,
  normalizeRoutePathname,
} from './appRoutes.ts';

describe('appRoutes', () => {
  it('maps every sidebar route round-trip between tabId and URL path', () => {
    for (const route of APP_ROUTES) {
      assert.equal(getPathForTab(route.tabId), route.path);
      assert.equal(getTabFromPathname(route.path), route.tabId);
    }
  });

  it('normalizes trailing slashes and uppercase paths', () => {
    assert.equal(normalizeRoutePathname('/Commercial-Follow-Up/'), '/commercial-follow-up');
    assert.equal(getTabFromPathname('/COMMERCIAL-FOLLOW-UP///'), 'Commercial Follow-up');
    assert.equal(getTabFromPathname('/TC-Master?foo=bar#top'), 'TC Master');
    assert.equal(getTabFromPathname('/Executive%20Summary'), null);
  });

  it('resolves aliases and legacy tab names cleanly', () => {
    assert.equal(getTabFromPathname('/documents'), 'Document');
    assert.equal(getPathForTab('Documents'), '/document');
    assert.equal(getTabFromPathname('/excel-import'), 'Excel Upload');
    assert.equal(getTabFromPathname('/app-settings'), 'App Setting');
    assert.equal(getTabFromPathname('/declaration-90-180-days'), 'Declaration');
  });

  it('returns null for root and unknown paths', () => {
    assert.equal(getTabFromPathname('/'), null);
    assert.equal(getTabFromPathname('/does-not-exist'), null);
  });

  it('formats browser document titles with page label', () => {
    assert.equal(
      getDocumentTitleForTab('Commercial Follow-up'),
      `Commercial Follow-up — ${APP_TITLE_SUFFIX}`
    );
    assert.equal(
      getDocumentTitleForTab('Declaration'),
      `Declaration (90 / 180 Days) — ${APP_TITLE_SUFFIX}`
    );
    assert.equal(
      getDocumentTitleForTab('Excel Upload'),
      `Excel Import / Upload — ${APP_TITLE_SUFFIX}`
    );
  });
});
