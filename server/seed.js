import { createRedisClient, keys } from './redis.js';

const users = { sofia: 'Sofía', ana: 'Ana', marco: 'Marco', luis: 'Luis', valeria: 'Valeria' };
const places = {
  patio: { name: 'El Patio del Café', type: 'Restaurante', area: 'Centro de Xalapa' },
  terraza: { name: 'La Terraza del Bosque', type: 'Restaurante', area: 'Zona universitaria, Xalapa' }
};
const guides = {
  elena: { name: 'Elena Torres', type: 'Guía local', area: 'Xalapa y alrededores', focus: 'Recorridos a pie por el centro histórico' }
};
const friendships = [
  ['sofia', 'ana'], ['sofia', 'marco'], ['ana', 'luis'], ['marco', 'valeria'], ['marco', 'luis']
];

const redis = createRedisClient({ reconnect: false });
try {
  await redis.connect();
  const batch = redis.multi();
  for (const [id, name] of Object.entries(users)) batch.hSet(keys.users(id), { name });
  for (const [id, place] of Object.entries(places)) {
    batch.hSet(keys.places(id), place).sAdd(keys.placeIndex, id);
  }
  for (const [id, guide] of Object.entries(guides)) {
    batch.hSet(keys.guides(id), guide).sAdd(keys.guideIndex, id);
  }
  for (const [first, second] of friendships) {
    batch.sAdd(keys.friends(first), second).sAdd(keys.friends(second), first);
  }
  batch.sAdd(keys.likes('patio'), ['ana', 'luis', 'valeria']);
  batch.sAdd(keys.likes('terraza'), 'marco');
  batch.sAdd(keys.connections('marco'), 'elena');
  await batch.exec();
  console.log('Datos de Red de viaje cargados.');
} catch (error) {
  console.error('No se pudieron cargar los datos:', error.message);
  process.exitCode = 1;
} finally {
  if (redis.isOpen) await redis.close();
}
