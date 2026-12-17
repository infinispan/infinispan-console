import { FetchCaller } from '@services/fetchCaller';

describe('FetchCaller', () => {
  const fetchCaller = new FetchCaller(undefined as never);

  afterEach(() => {
    jest.restoreAllMocks();
  });

  test('get preserves the HTTP status on error responses', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: false,
      status: 404,
      text: () => Promise.resolve('Cache not found')
    } as Response);

    const result = await fetchCaller.get('/caches/unknown/details', (data) => data);

    expect(result.isRight()).toBe(false);
    expect(result.value.status).toBe(404);
    expect(result.value.success).toBe(false);
  });

  test('get returns transformed data on success', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ name: 'my-cache' })
    } as Response);

    const result = await fetchCaller.get('/caches/my-cache/details', (data) => data.name);

    expect(result.isRight()).toBe(true);
    expect(result.value).toBe('my-cache');
  });
});
