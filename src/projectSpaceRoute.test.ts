import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  BOARDING_SESSION_KEY,
  buildShipRouteHash,
  clearBoardingSession,
  isValidShipRouteId,
  parseShipRouteHash,
  readBoardingSession,
  resolveBoardingRestore,
  writeBoardingSession,
  type StorageLike,
} from './projectSpaceRoute';

function memoryStorage(initial: Record<string, string> = {}): StorageLike & {
  dump(): Record<string, string>;
} {
  const data = new Map<string, string>(Object.entries(initial));
  return {
    getItem: (key) => (data.has(key) ? (data.get(key) as string) : null),
    setItem: (key, value) => {
      data.set(key, value);
    },
    removeItem: (key) => {
      data.delete(key);
    },
    dump: () => Object.fromEntries(data),
  };
}

describe('projectSpaceRoute: #/ship/<id> deep link', () => {
  it('builds and parses a project space hash', () => {
    const hash = buildShipRouteHash('proj01');
    assert.equal(hash, '#/ship/proj01');
    assert.equal(parseShipRouteHash(hash), 'proj01');
    assert.equal(parseShipRouteHash(' /ship/proj-2 '), 'proj-2');
    assert.equal(parseShipRouteHash('#/ship/proj01?tab=cables'), 'proj01');
    assert.equal(parseShipRouteHash('#/ship/proj01/'), 'proj01');
    assert.equal(parseShipRouteHash('#/ship/proj01#section'), 'proj01');
  });

  it('rejects ids that are not a plain project identifier', () => {
    assert.equal(isValidShipRouteId('proj01'), true);
    assert.equal(isValidShipRouteId('-leading'), false);
    assert.equal(isValidShipRouteId('a..b'), false);
    assert.equal(isValidShipRouteId(''), false);
    assert.equal(isValidShipRouteId('x'.repeat(129)), false);
    assert.equal(buildShipRouteHash('javascript:alert(1)'), '');
    assert.equal(parseShipRouteHash('#/ship/javascript%3Aalert(1)'), null);
    assert.equal(parseShipRouteHash('#/ship/%E0%A4%A'), null, 'malformed percent-encoding must not throw');
    assert.equal(parseShipRouteHash('#/project/proj01'), null);
    assert.equal(parseShipRouteHash(''), null);
    assert.equal(parseShipRouteHash(null), null);
  });
});

describe('projectSpaceRoute: sessionStorage mirror', () => {
  it('writes, reads, and clears the boarded ship id', () => {
    const storage = memoryStorage();
    assert.equal(readBoardingSession(storage), null);
    assert.equal(writeBoardingSession(storage, 'proj01'), true);
    assert.deepEqual(storage.dump(), { [BOARDING_SESSION_KEY]: 'proj01' });
    assert.equal(readBoardingSession(storage), 'proj01');
    clearBoardingSession(storage);
    assert.deepEqual(storage.dump(), {});
  });

  it('ignores stored garbage and refuses to store unsafe ids', () => {
    const storage = memoryStorage({ [BOARDING_SESSION_KEY]: '../../etc/passwd' });
    assert.equal(readBoardingSession(storage), null);
    assert.equal(writeBoardingSession(storage, '../bad'), false);
    assert.equal(writeBoardingSession(null, 'proj01'), false);
    assert.equal(readBoardingSession(null), null);
  });

  it('survives a blocked storage (Safari private mode / quota)', () => {
    const throwing: StorageLike = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
      removeItem: () => {
        throw new Error('blocked');
      },
    };
    assert.equal(readBoardingSession(throwing), null);
    assert.equal(writeBoardingSession(throwing, 'proj01'), false);
    assert.doesNotThrow(() => clearBoardingSession(throwing));
  });
});

describe('projectSpaceRoute: restore resolution', () => {
  const knownShipIds = ['proj01', 'proj02', 'proj03'];

  it('prefers the hash over the stored session value', () => {
    const resolved = resolveBoardingRestore({
      hash: '#/ship/proj%2002',
      stored: 'proj01',
      knownShipIds,
    });
    assert.deepEqual(
      resolved,
      { shipId: 'proj01', source: 'session', discardedId: null },
      'a malformed hash is ignored and the session mirror takes over',
    );

    const ok = resolveBoardingRestore({
      hash: '#/ship/proj02',
      stored: 'proj01',
      knownShipIds,
    });
    assert.deepEqual(ok, { shipId: 'proj02', source: 'hash', discardedId: null });
  });

  it('falls back to the session value when the hash is absent', () => {
    const resolved = resolveBoardingRestore({
      hash: '',
      stored: 'proj03',
      knownShipIds,
    });
    assert.deepEqual(resolved, { shipId: 'proj03', source: 'session', discardedId: null });
  });

  it('discards ids that are not among the known ships (error-free harbor return)', () => {
    assert.deepEqual(
      resolveBoardingRestore({ hash: '#/ship/ghost99', stored: 'proj01', knownShipIds }),
      { shipId: null, source: 'none', discardedId: 'ghost99' },
    );
    assert.deepEqual(
      resolveBoardingRestore({ hash: null, stored: 'ghost98', knownShipIds }),
      { shipId: null, source: 'none', discardedId: 'ghost98' },
    );
  });

  it('resolves to the harbor when nothing is stored', () => {
    assert.deepEqual(resolveBoardingRestore({ knownShipIds }), {
      shipId: null,
      source: 'none',
      discardedId: null,
    });
  });
});
