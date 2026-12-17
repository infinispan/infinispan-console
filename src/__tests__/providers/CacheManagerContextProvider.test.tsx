import React, { useContext } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ConsoleServices } from '@services/ConsoleServices';
import { right } from '@services/either';
import { ContainerDataProvider, DataContainerContext } from '@app/providers/CacheManagerContextProvider';

jest.mock('@services/ConsoleServices', () => ({
  ConsoleServices: {
    dataContainer: jest.fn(),
    authentication: jest.fn()
  }
}));

jest.mock('@app/hooks/userManagementHook', () => ({
  useConnectedUser: () => ({
    connectedUser: { name: '' },
    reloadAcl: jest.fn().mockResolvedValue(true)
  })
}));

const getDefaultCacheManager = jest.fn();
const getCaches = jest.fn();

const Consumer = () => {
  const { caches, reload } = useContext(DataContainerContext);
  return (
    <div>
      <span>{caches.map((cache) => cache.name).join(',')}</span>
      <button onClick={reload}>Reload</button>
    </div>
  );
};

describe('ContainerDataProvider reload', () => {
  beforeEach(() => {
    getDefaultCacheManager.mockResolvedValue(right({} as CacheManager));
    (ConsoleServices.dataContainer as jest.Mock).mockReturnValue({ getDefaultCacheManager, getCaches });
    (ConsoleServices.authentication as jest.Mock).mockReturnValue({ isNotSecured: () => true });
  });

  test('reload refetches the caches list so newly created caches appear', async () => {
    let caches = [{ name: 'cache-1' }] as CacheInfo[];
    getCaches.mockImplementation(() => Promise.resolve(right(caches)));

    render(
      <ContainerDataProvider>
        <Consumer />
      </ContainerDataProvider>
    );

    await waitFor(() => expect(screen.getByText('cache-1')).toBeDefined());
    const cacheFetchesBeforeReload = getCaches.mock.calls.length;

    // A second cache is created outside the console, then the user clicks Reload.
    caches = [{ name: 'cache-1' }, { name: 'cache-2' }] as CacheInfo[];
    fireEvent.click(screen.getByRole('button', { name: 'Reload' }));

    await waitFor(() => expect(screen.getByText('cache-1,cache-2')).toBeDefined());
    expect(getCaches.mock.calls.length).toBeGreaterThan(cacheFetchesBeforeReload);
  });
});
