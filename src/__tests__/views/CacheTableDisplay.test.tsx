import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CacheTableDisplay } from '@app/CacheManagers/CacheTableDisplay';
import en from '@app/assets/languages/en.json';
import { DataContainerContext } from '@app/providers/CacheManagerContextProvider';
import { ConsoleServices } from '@services/ConsoleServices';
import { CacheType, HEALTHY_HEALTH } from '@services/infinispanRefData';
import i18n from '../../i18n4Test';

jest.mock('@app/Caches/UpdateAliasCache', () => ({ UpdateAliasCache: () => null }));

function caches(count: number): CacheInfo[] {
  return Array.from({ length: count }, (_, index) => ({
    name: 'cache-' + (index + 1),
    type: CacheType.Distributed,
    status: 'RUNNING',
    health: HEALTHY_HEALTH,
    aliases: [],
    features: {} as Features,
    simpleCache: false,
    tracing: false
  }));
}

function table(items: CacheInfo[], loadingCaches = false) {
  const value = {
    caches: items,
    loadingCaches,
    cm: {} as CacheManager,
    loading: false,
    error: '',
    errorCaches: '',
    reload: jest.fn(),
    reloadCaches: jest.fn()
  };
  return (
    <MemoryRouter>
      <DataContainerContext.Provider value={value}>
        <CacheTableDisplay setCachesCount={jest.fn()} isVisible />
      </DataContainerContext.Provider>
    </MemoryRouter>
  );
}

describe('Cache table', () => {
  beforeAll(() => {
    ConsoleServices.init();
    i18n.addResourceBundle('en', 'translations', en);
  });

  beforeEach(() => {
    localStorage.setItem('caches-table', JSON.stringify({ page: 2, perPage: 10 }));
  });

  afterEach(() => localStorage.removeItem('caches-table'));

  test('shows a single cache when the saved page no longer exists', () => {
    render(table(caches(1)));

    expect(screen.getByText('cache-1')).toBeDefined();
    expect(screen.queryByText('No result found')).toBeNull();
    expect(screen.getAllByRole('button', { name: '1 - 1 of 1' })).toHaveLength(2);
    expect(JSON.parse(localStorage.getItem('caches-table')!)).toEqual({ page: 1, perPage: 10 });
  });

  test('preserves a valid saved page through loading and adjusts it after a refresh', () => {
    const { rerender } = render(table([], true));
    rerender(table(caches(11)));
    expect(screen.getByText('cache-11')).toBeDefined();
    expect(screen.queryByText('cache-1')).toBeNull();

    rerender(table(caches(10)));
    expect(screen.getByText('cache-1')).toBeDefined();
    expect(screen.getAllByRole('button', { name: '1 - 10 of 10' })).toHaveLength(2);
  });

  test('moves to the last available page without changing the saved page size', () => {
    localStorage.setItem('caches-table', JSON.stringify({ page: 3, perPage: 20 }));
    render(table(caches(21)));

    expect(screen.getByText('cache-21')).toBeDefined();
    expect(screen.getAllByRole('button', { name: '21 - 21 of 21' })).toHaveLength(2);
    expect(JSON.parse(localStorage.getItem('caches-table')!)).toEqual({ page: 2, perPage: 20 });
  });

  test('shows a search match from an earlier page and keeps the search on refresh', () => {
    const { rerender } = render(table(caches(11)));
    fireEvent.change(screen.getByPlaceholderText('Search by cache name or cache alias'), {
      target: { value: 'cache-4' }
    });
    expect(screen.getByText('cache-4')).toBeDefined();
    expect(screen.getAllByRole('button', { name: '1 - 1 of 1' })).toHaveLength(2);

    rerender(table(caches(12)));
    expect(screen.getByText('cache-4')).toBeDefined();
    expect(screen.queryByText('cache-1')).toBeNull();
  });

  test('displays the translated status heading', () => {
    render(table(caches(11)));
    expect(screen.getByRole('columnheader', { name: 'Status' })).toBeDefined();
  });

  test('distinguishes an empty container from a search with no matches', () => {
    const { rerender } = render(table([]));
    expect(screen.getByText('No caches')).toBeDefined();

    rerender(table(caches(1)));
    fireEvent.change(screen.getByPlaceholderText('Search by cache name or cache alias'), {
      target: { value: 'absent' }
    });
    expect(screen.getByText('No result found')).toBeDefined();
    expect(screen.getByText(/Clear all filters and try again/)).toBeDefined();
    expect(screen.queryByText('No caches')).toBeNull();
  });
});
