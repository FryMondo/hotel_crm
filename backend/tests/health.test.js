const request = require('supertest');
const app = require('../src/app');

describe('Health endpoints', () => {
  it('GET /health/live returns 200 ok', async () => {
    const response = await request(app).get('/health/live');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });
});
