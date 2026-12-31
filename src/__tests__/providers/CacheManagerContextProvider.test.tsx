import { useContext } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { ConsoleServices } from '@services/ConsoleServices';
import { left, right } from '@services/either';
import { ContainerDataProvider, DataContainerContext } from '@app/providers/CacheManagerContextProvider';

jest.mock('@services/ConsoleServices', () => ({
  ConsoleServices: {
    dataContainer: jest.fn(),
    authentication: jest.fn()
  }
}));

jest.mock('@app/hooks/userManagementHook', () => ({
  useConnectedUser: () => ({ connectedUser: mockConnectedUser, reloadAcl: mockReloadAcl })
}));

let mockConnectedUser = { name: '' };
const mockReloadAcl = jest.fn();
const getDefaultCacheManager = jest.fn();
const getCaches = jest.fn();

function pendingRequest() {
  let resolve!: (value: unknown) => void;
  const promise = new Promise((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function renderProvider() {
  return renderHook(() => useContext(DataContainerContext), { wrapper: ContainerDataProvider });
}

describe('ContainerDataProvider reload', () => {
  beforeEach(() => {
    jest.resetAllMocks();
    mockConnectedUser = { name: '' };
    mockReloadAcl.mockResolvedValue(true);
    getDefaultCacheManager.mockResolvedValue(right({ name: 'manager' }));
    getCaches.mockResolvedValue(right([{ name: 'cache-1' }]));
    (ConsoleServices.dataContainer as jest.Mock).mockReturnValue({ getDefaultCacheManager, getCaches });
    (ConsoleServices.authentication as jest.Mock).mockReturnValue({ isNotSecured: () => true });
  });

  test('reload refetches the caches list so newly created caches appear', async () => {
    const { result } = renderProvider();
    await waitFor(() => expect(result.current.caches).toEqual([{ name: 'cache-1' }]));

    // A second cache is created outside the console, then the user clicks Reload.
    const caches = [{ name: 'cache-1' }, { name: 'cache-2' }];
    getCaches.mockResolvedValue(right(caches));
    await act(async () => result.current.reload());

    expect(result.current.caches).toEqual(caches);
    expect(getCaches).toHaveBeenCalledTimes(2);
  });

  test('reload starts a new cache request immediately and ignores the older list if it arrives last', async () => {
    const firstList = pendingRequest();
    const secondList = pendingRequest();
    const manager = pendingRequest();
    getCaches.mockReturnValueOnce(firstList.promise).mockReturnValueOnce(secondList.promise);
    const { result } = renderProvider();
    await waitFor(() => expect(getCaches).toHaveBeenCalledTimes(1));

    getDefaultCacheManager.mockReturnValueOnce(manager.promise);
    await act(async () => result.current.reload());
    expect(getCaches).toHaveBeenCalledTimes(2);

    await act(async () => manager.resolve(right({ name: 'updated' })));
    expect(getCaches).toHaveBeenCalledTimes(2);
    await act(async () => secondList.resolve(right([{ name: 'new' }])));
    await act(async () => firstList.resolve(right([{ name: 'deleted' }])));
    expect(result.current.caches).toEqual([{ name: 'new' }]);
  });

  test('a stale cache error cannot end a newer cache-only reload', async () => {
    const firstList = pendingRequest();
    const secondList = pendingRequest();
    getCaches.mockReturnValueOnce(firstList.promise).mockReturnValueOnce(secondList.promise);
    const { result } = renderProvider();
    await waitFor(() => expect(getCaches).toHaveBeenCalledTimes(1));

    act(() => result.current.reloadCaches());
    await act(async () => firstList.resolve(left({ message: 'stale error' })));
    expect(result.current.errorCaches).toBe('');
    expect(result.current.loadingCaches).toBe(true);

    await act(async () => secondList.resolve(right([])));
    expect(result.current.loadingCaches).toBe(false);
    expect(getDefaultCacheManager).toHaveBeenCalledTimes(1);
  });

  test('updating the ACL for the same user does not restart a pending manager request', async () => {
    mockConnectedUser = { name: 'admin' };
    (ConsoleServices.authentication as jest.Mock).mockReturnValue({ isNotSecured: () => false });
    const { result, rerender } = renderProvider();
    await waitFor(() => expect(result.current.loadingCaches).toBe(false));

    const manager = pendingRequest();
    getDefaultCacheManager.mockReturnValueOnce(manager.promise);
    await act(async () => result.current.reload());
    expect(mockReloadAcl).toHaveBeenCalledTimes(2);
    mockConnectedUser = { ...mockConnectedUser };
    rerender();
    expect(getDefaultCacheManager).toHaveBeenCalledTimes(2);

    await act(async () => manager.resolve(right({ name: 'updated' })));
    expect(result.current.cm.name).toBe('updated');
  });

  test('a superseded ACL refresh cannot start another cache request', async () => {
    mockConnectedUser = { name: 'admin' };
    (ConsoleServices.authentication as jest.Mock).mockReturnValue({ isNotSecured: () => false });
    const firstAcl = pendingRequest();
    mockReloadAcl.mockReturnValueOnce(firstAcl.promise);
    const { result } = renderProvider();
    await waitFor(() => expect(mockReloadAcl).toHaveBeenCalledTimes(1));
    expect(getCaches).not.toHaveBeenCalled();

    await act(async () => result.current.reload());
    expect(getCaches).toHaveBeenCalledTimes(1);
    await act(async () => firstAcl.resolve(true));
    expect(getCaches).toHaveBeenCalledTimes(1);
  });

  test('only the latest reload can update container details', async () => {
    const { result } = renderProvider();
    await waitFor(() => expect(result.current.loadingCaches).toBe(false));

    const olderManager = pendingRequest();
    getDefaultCacheManager.mockReturnValueOnce(olderManager.promise).mockResolvedValueOnce(right({ name: 'latest' }));
    await act(async () => result.current.reload());
    await act(async () => result.current.reload());
    await act(async () => olderManager.resolve(right({ name: 'stale' })));

    expect(result.current.cm.name).toBe('latest');
    expect(result.current.loading).toBe(false);
  });
});
