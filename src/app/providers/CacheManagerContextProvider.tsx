import React, { useCallback, useEffect, useState } from 'react';
import { ConsoleServices } from '@services/ConsoleServices';
import { useConnectedUser } from '@app/hooks/userManagementHook';

const initialContext = {
  error: '',
  loading: true,
  cm: undefined as unknown as CacheManager,
  caches: [] as CacheInfo[],
  loadingCaches: true,
  errorCaches: '',
  reload: () => {},
  reloadCaches: () => {}
};

export const DataContainerContext = React.createContext(initialContext);

const ContainerDataProvider = ({ children }) => {
  const { connectedUser, reloadAcl } = useConnectedUser();
  const [cm, setCm] = useState<CacheManager>(initialContext.cm);
  const [caches, setCaches] = useState<CacheInfo[]>(initialContext.caches);
  const [error, setError] = useState(initialContext.error);
  const [loading, setLoading] = useState(initialContext.loading);
  const [errorCaches, setErrorCaches] = useState(initialContext.errorCaches);
  const [loadingCaches, setLoadingCaches] = useState(initialContext.loadingCaches);

  const [managerReloadKey, setManagerReloadKey] = useState(0);
  const [cachesReloadKey, setCachesReloadKey] = useState(0);
  const isNotSecured = ConsoleServices.authentication().isNotSecured();
  const canLoadManager = connectedUser.name !== '' || isNotSecured;
  const reloadCacheAcl = isNotSecured ? undefined : reloadAcl;
  // Only the first manager response should trigger a cache fetch.
  const hasManager = !!cm;

  useEffect(() => {
    if (!canLoadManager) return;

    let cancelled = false;
    ConsoleServices.dataContainer()
      .getDefaultCacheManager()
      .then((eitherCm) => {
        if (cancelled) return;

        if (eitherCm.isRight()) {
          setCm(eitherCm.value);
        } else {
          setError(eitherCm.value.message);
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [canLoadManager, managerReloadKey]);

  useEffect(() => {
    if (!hasManager) return;

    let cancelled = false;
    const fetchCaches = async () => {
      if (reloadCacheAcl) {
        const aclLoaded = await reloadCacheAcl();
        if (cancelled) return;
        if (!aclLoaded) {
          setErrorCaches('Unable to load ACL for caches. Reconnect');
          return;
        }
      }

      const either = await ConsoleServices.dataContainer().getCaches();
      if (cancelled) return;

      if (either.isRight()) {
        setCaches(either.value);
      } else {
        setErrorCaches(either.value.message);
      }
    };

    fetchCaches().finally(() => {
      if (!cancelled) setLoadingCaches(false);
    });

    return () => {
      cancelled = true;
    };
  }, [hasManager, reloadCacheAcl, cachesReloadKey]);

  const reloadCaches = useCallback(() => {
    setErrorCaches('');
    setLoadingCaches(true);
    setCachesReloadKey((key) => key + 1);
  }, []);

  const reload = useCallback(() => {
    setError('');
    setLoading(true);
    setManagerReloadKey((key) => key + 1);
    reloadCaches();
  }, [reloadCaches]);

  const contextValue = {
    loading: loading,
    error: error,
    caches: caches,
    cm: cm,
    loadingCaches: loadingCaches,
    errorCaches: errorCaches,
    reload: reload,
    reloadCaches: reloadCaches
  };

  return <DataContainerContext.Provider value={contextValue}>{children}</DataContainerContext.Provider>;
};

export { ContainerDataProvider };
