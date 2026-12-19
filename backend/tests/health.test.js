const request = require('supertest');
const app = require('../src/app');

describe('Health endpoints', () => {
  it('configures trust proxy for single reverse proxy hop by default and respects custom values', () => {
    expect(app.get('trust proxy')).toBe(1);
    expect(
      app.createApp({ config: { trustProxy: 2 } }).get('trust proxy')
    ).toBe(2);
    expect(
      app.createApp({ config: { trustProxy: 0 } }).get('trust proxy')
    ).toBe(0);
  });

  it('GET /health/live returns 200 ok', async () => {
    const response = await request(app).get('/health/live');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('GET /api/health/live returns 200 ok', async () => {
    const response = await request(app).get('/api/health/live');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });

  it('GET /health/ready and /api/health/ready return 200 ready when DB responds', async () => {
    const mockPool = { query: jest.fn().mockResolvedValue([[{ 1: 1 }]]) };
    const testApp = app.createApp({ pool: mockPool });

    const directRes = await request(testApp).get('/health/ready');
    const proxiedRes = await request(testApp).get('/api/health/ready');

    expect(directRes.status).toBe(200);
    expect(directRes.body).toEqual({ status: 'ready' });
    expect(proxiedRes.status).toBe(200);
    expect(proxiedRes.body).toEqual({ status: 'ready' });
    expect(mockPool.query).toHaveBeenCalledTimes(2);
  });

  it('GET /api/meta returns demoMode flag with Cache-Control: no-store', async () => {
    const demoApp = app.createApp({ config: { demoMode: true } });
    const prodApp = app.createApp({ config: { demoMode: false } });

    const demoRes = await request(demoApp).get('/api/meta');
    expect(demoRes.status).toBe(200);
    expect(demoRes.body).toEqual({ demoMode: true });
    expect(demoRes.headers['cache-control']).toBe('no-store');

    const prodRes = await request(prodApp).get('/api/meta');
    expect(prodRes.status).toBe(200);
    expect(prodRes.body).toEqual({ demoMode: false });
    expect(prodRes.headers['cache-control']).toBe('no-store');
  });
});
