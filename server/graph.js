import { demoUserId, keys } from './redis.js';

async function getNode(redis, nodeKey, id) {
  const properties = await redis.hGetAll(nodeKey(id));
  return properties.name ? { id, ...properties } : null;
}

async function catalogEntries(redis, indexKey, nodeKey) {
  const ids = await redis.sMembers(indexKey);
  const entries = await Promise.all(ids.sort().map(id => getNode(redis, nodeKey, id)));
  return entries.filter(Boolean);
}

export async function readCatalog(redis) {
  const [profile, places, guides] = await Promise.all([
    getNode(redis, keys.users, demoUserId),
    catalogEntries(redis, keys.placeIndex, keys.places),
    catalogEntries(redis, keys.guideIndex, keys.guides)
  ]);
  return { profile, places, guides };
}

export async function recommendations(redis, placeId) {
  if (!(await redis.exists(keys.places(placeId)))) return null;
  const directFriends = (await redis.sMembers(keys.friends(demoUserId))).sort();
  const excluded = new Set([demoUserId, ...directFriends]);
  const candidates = await Promise.all(directFriends.map(friend =>
    redis.sInter([keys.friends(friend), keys.likes(placeId)])
  ));
  const paths = new Map();
  directFriends.forEach((friend, index) => {
    for (const candidate of candidates[index]) {
      if (excluded.has(candidate)) continue;
      if (!paths.has(candidate)) paths.set(candidate, []);
      paths.get(candidate).push(friend);
    }
  });

  const ids = [...new Set([...directFriends, ...paths.keys()])];
  const users = await Promise.all(ids.map(id => getNode(redis, keys.users, id)));
  const people = new Map(users.filter(Boolean).map(person => [person.id, person]));
  const matches = [];
  for (const id of [...paths.keys()].sort()) {
    const person = people.get(id);
    if (!person) continue;
    const connections = paths.get(id).map(friend => people.get(friend)).filter(Boolean);
    if (connections.length) matches.push({ person, connections });
  }
  return { matches };
}

export async function guideConnection(redis, guideId) {
  const guide = await getNode(redis, keys.guides, guideId);
  if (!guide) return null;

  let frontier = [demoUserId];
  const parent = new Map([[demoUserId, null]]);
  while (frontier.length) {
    const links = await Promise.all(frontier.map(user => Promise.all([
      redis.sIsMember(keys.connections(user), guideId),
      redis.sMembers(keys.friends(user))
    ])));
    const contactIndex = links.findIndex(([knowsGuide]) => knowsGuide);
    if (contactIndex !== -1) {
      const pathIds = [];
      for (let user = frontier[contactIndex]; user !== null; user = parent.get(user)) {
        pathIds.push(user);
      }
      const people = await Promise.all(pathIds.reverse().map(id => getNode(redis, keys.users, id)));
      return { path: people.every(Boolean) ? [...people, guide] : [] };
    }
    const next = [];
    frontier.forEach((user, index) => {
      for (const friend of links[index][1].sort()) {
        if (parent.has(friend)) continue;
        parent.set(friend, user);
        next.push(friend);
      }
    });
    frontier = next;
  }
  return { path: [] };
}
