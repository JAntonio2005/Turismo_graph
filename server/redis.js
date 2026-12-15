import { createClient } from 'redis';

export function createRedisClient({ reconnect = true } = {}) {
  const client = createClient({
    url: process.env.REDIS_URL || 'redis://127.0.0.1:6379',
    disableOfflineQueue: true,
    socket: { connectTimeout: 3000, ...(!reconnect && { reconnectStrategy: false }) }
  });
  client.on('error', error => console.error('Redis:', error.message));
  return client;
}

const prefix = 'red-viaje';
export const keys = {
  users: id => `${prefix}:usuario:${id}`,
  places: id => `${prefix}:lugar:${id}`,
  guides: id => `${prefix}:guia:${id}`,
  placeIndex: `${prefix}:lugares`,
  guideIndex: `${prefix}:guias`,
  friends: id => `${prefix}:ES_AMIGO_DE:${id}`,
  likes: id => `${prefix}:LE_GUSTO:por-lugar:${id}`,
  connections: id => `${prefix}:CONOCE_A:${id}`
};

export const demoUserId = 'sofia';
