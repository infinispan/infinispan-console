import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { DetailCachePage } from '@app/Caches/DetailCachePage';
import { ConsoleServices } from '@services/ConsoleServices';
import { left, right } from '@services/either';
import { HEALTHY_HEALTH } from '@services/infinispanRefData';

jest.mock('@app/Caches/CacheMetrics', () => ({ CacheMetrics: () => null }));
jest.mock('@app/Caches/Entries/CacheEntries', () => ({ CacheEntries: () => null }));
jest.mock('@app/Caches/Query/QueryEntries', () => ({ QueryEntries: () => null }));
jest.mock('@app/Caches/UpdateAliasCache', () => ({ UpdateAliasCache: () => null }));

const failure = (status: number) => ({ status, success: false, message: 'Cache request failed' });

function renderCache() {
  const router = createMemoryRouter([{ path: '/cache/:cacheName', element: <DetailCachePage /> }], {
    initialEntries: ['/cache/first']
  });
  render(<RouterProvider router={router} />);
  return router;
}

describe('Cache detail page', () => {
  beforeAll(() => ConsoleServices.init());

  beforeEach(() => {
    jest.spyOn(ConsoleServices.dataContainer(), 'getDefaultCacheManager').mockResolvedValue(right({} as CacheManager));
  });

  afterEach(() => jest.restoreAllMocks());

  test('shows a missing cache even when the user has no ACL entry for it', async () => {
    jest.spyOn(ConsoleServices.caches(), 'retrieveFullDetail').mockResolvedValue(left(failure(404)));
    jest.spyOn(ConsoleServices.caches(), 'retrieveHealth').mockResolvedValue(left(failure(404)));

    renderCache();

    expect(await screen.findByText('caches.info.not-found-title')).toBeDefined();
    expect(screen.queryByText('not-auth-page.title')).toBeNull();
  });

  test('still denies access to an existing cache without permissions', async () => {
    const details = jest
      .spyOn(ConsoleServices.caches(), 'retrieveFullDetail')
      .mockResolvedValue(right({ name: 'first', started: true }));

    renderCache();

    expect(await screen.findByText('not-auth-page.title')).toBeDefined();
    expect(details).toHaveBeenCalledWith('first');
  });

  test.each([
    [500, 404, 'caches.info.not-found-title'],
    [404, 500, 'caches.info.not-found-title'],
    [500, 500, 'Cache request failed']
  ])('handles status %i from details and %i from configuration', async (detailStatus, configStatus, message) => {
    jest.spyOn(ConsoleServices.security(), 'hasCacheConsoleACL').mockReturnValue(true);
    jest.spyOn(ConsoleServices.caches(), 'retrieveFullDetail').mockResolvedValue(left(failure(detailStatus)));
    jest.spyOn(ConsoleServices.caches(), 'retrieveHealth').mockResolvedValue(right(HEALTHY_HEALTH));
    jest.spyOn(ConsoleServices.caches(), 'retrieveConfig').mockResolvedValue(left(failure(configStatus)));

    renderCache();

    expect(await screen.findByText(message)).toBeDefined();
  });

  test('shows the cache if health and configuration succeed after a detail error', async () => {
    jest.spyOn(ConsoleServices.security(), 'hasCacheConsoleACL').mockReturnValue(true);
    jest.spyOn(ConsoleServices.caches(), 'retrieveFullDetail').mockResolvedValue(left(failure(404)));
    jest.spyOn(ConsoleServices.caches(), 'retrieveHealth').mockResolvedValue(right(HEALTHY_HEALTH));
    jest.spyOn(ConsoleServices.caches(), 'retrieveConfig').mockResolvedValue(right({ name: 'first', config: '{}' }));

    renderCache();

    expect(await screen.findByText('cache detail')).toBeDefined();
    expect(screen.queryByText('caches.info.not-found-title')).toBeNull();
  });

  test('loads the next cache when navigating away from a missing cache', async () => {
    jest.spyOn(ConsoleServices.security(), 'hasCacheConsoleACL').mockReturnValue(true);
    const details = jest
      .spyOn(ConsoleServices.caches(), 'retrieveFullDetail')
      .mockResolvedValueOnce(left(failure(500)))
      .mockResolvedValueOnce(right({ name: 'second', started: false }));
    jest.spyOn(ConsoleServices.caches(), 'retrieveHealth').mockResolvedValue(left(failure(404)));

    const router = renderCache();
    await screen.findByText('caches.info.not-found-title');
    await act(async () => {
      await router.navigate('/cache/second');
    });

    expect(details).toHaveBeenLastCalledWith('second');
    expect(details).toHaveBeenCalledTimes(2);
    expect(screen.queryByText('caches.info.not-found-title')).toBeNull();
    expect(await screen.findByText('second')).toBeDefined();
  });
});
