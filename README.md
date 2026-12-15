# Red de viaje · Escenario 2

Aplicación de la práctica de bases de datos NoSQL. React muestra el catálogo, las fichas y los resultados. La API en JavaScript con Node.js y Express consulta Redis para obtener los datos de la red.

## Reporte y capturas

El reporte incluye el objetivo, la arquitectura, el modelo de datos, las consultas, las instrucciones de ejecución y cinco capturas del sistema funcionando.

- [Reporte editable en Word](docs/Reporte_Red_de_viaje_Escenario_2.docx)
- [Reporte en PDF](docs/Reporte_Red_de_viaje_Escenario_2.pdf)
- [Capturas originales](docs/capturas/)

## Arranque local

Necesitas Node.js 22.12 o posterior y Docker Desktop en ejecución.

```bash
npm ci && docker compose up -d redis && npm run seed && npm run build && npm start
```

El comando funciona desde Git Bash o PowerShell 7. `&&` detiene la secuencia si falla algún paso. En Windows PowerShell 5.1, ejecuta cada paso por separado y continúa solo si termina sin errores. Deja la terminal abierta mientras usas la aplicación y presiona `Ctrl + C` para detenerla.

Abre [http://127.0.0.1:3000](http://127.0.0.1:3000). Si ya tienes Redis, puedes usarlo con `REDIS_URL` en un archivo `.env` (consulta `.env.example`) y omitir el paso de Docker. La carga de ejemplo se puede repetir y no borra otras claves de Redis.

Para editar con recarga automática, ejecuta `npm run api` en una terminal y `npm run dev` en otra. Abre la URL que imprime Vite. El archivo `Prototipo_Red_de_viaje.html` también se puede abrir como referencia del prototipo.

## Demostración

- **Lugares → El Patio del Café → Ver coincidencias.** Deben aparecer Luis, por Ana y Marco, y Valeria, por Marco.
- **Lugares → La Terraza del Bosque → Ver coincidencias.** Debe aparecer el estado sin coincidencias. Marco es amigo directo de Sofía.
- **Guías locales → Elena Torres → Ver conexión.** Debe aparecer el camino Sofía → Marco → Elena, de dos saltos.

## Modelo de datos

El modelo lógico es un **grafo de propiedades**: representa personas, lugares y guías como nodos, y sus vínculos como aristas. La implementación usa **Redis 7 con hashes y conjuntos**, con los recorridos programados en Node.js; no requiere RedisGraph ni un lenguaje de consultas de grafos.

### Entidades y atributos

Los identificadores son cadenas (`sofia`, `patio`, `elena`) incluidas en la clave Redis. Al responder, la API agrega el campo `id` a las propiedades del hash.

| Entidad | Identificador de ejemplo | Atributos del hash | Descripción |
| --- | --- | --- | --- |
| Usuario | `sofia` | `name` | Persona que participa en la red |
| Lugar | `patio` | `name`, `type`, `area` | Sitio turístico o restaurante; los ejemplos actuales son restaurantes |
| Guía | `elena` | `name`, `type`, `area`, `focus` | Guía local y su especialidad |

### Relaciones

| Relación | Origen → destino | Cardinalidad | Representación |
| --- | --- | --- | --- |
| `ES_AMIGO_DE` | Usuario ↔ Usuario | Muchos a muchos | Amistad simétrica, guardada en los conjuntos de ambos usuarios |
| `LE_GUSTO` | Usuario → Lugar | Muchos a muchos | Conjunto de usuarios por lugar, para consultar quiénes le dieron Me gusta |
| `CONOCE_A` | Usuario → Guía | Muchos a muchos | Conjunto de guías conocidas por usuario |

```mermaid
flowchart LR
    sofia["Usuario: Sofía"] <-->|ES_AMIGO_DE| ana["Usuario: Ana"]
    sofia <-->|ES_AMIGO_DE| marco["Usuario: Marco"]
    ana <-->|ES_AMIGO_DE| luis["Usuario: Luis"]
    marco <-->|ES_AMIGO_DE| luis
    marco <-->|ES_AMIGO_DE| valeria["Usuario: Valeria"]
    ana -->|LE_GUSTO| patio["Lugar: El Patio del Café"]
    luis -->|LE_GUSTO| patio
    valeria -->|LE_GUSTO| patio
    marco -->|LE_GUSTO| terraza["Lugar: La Terraza del Bosque"]
    marco -->|CONOCE_A| elena["Guía: Elena Torres"]
```

### Estructuras físicas en Redis

| Clave | Tipo | Contenido |
| --- | --- | --- |
| `red-viaje:usuario:<id>`, `red-viaje:lugar:<id>`, `red-viaje:guia:<id>` | Hash | Propiedades de cada nodo |
| `red-viaje:lugares`, `red-viaje:guias` | Set | Identificadores de los catálogos |
| `red-viaje:ES_AMIGO_DE:<usuario>` | Set | IDs de los amigos directos. Una amistad se registra en ambos sentidos. |
| `red-viaje:LE_GUSTO:por-lugar:<lugar>` | Set | IDs de usuarios a los que les gustó el lugar. Es un índice por destino de la arista usuario → lugar. |
| `red-viaje:CONOCE_A:<usuario>` | Set | IDs de guías a los que conoce ese usuario |

Todos los hashes almacenan sus atributos como texto. Los conjuntos evitan miembros duplicados. Los catálogos de lugares y guías se enumeran mediante sus índices; actualmente no hay un índice global de usuarios.

Ejemplos para consultar con el cliente de Redis del contenedor:

```bash
docker compose exec redis redis-cli HGETALL red-viaje:usuario:sofia
docker compose exec redis redis-cli HGETALL red-viaje:lugar:patio
docker compose exec redis redis-cli SMEMBERS red-viaje:ES_AMIGO_DE:sofia
docker compose exec redis redis-cli SMEMBERS red-viaje:LE_GUSTO:por-lugar:patio
docker compose exec redis redis-cli SMEMBERS red-viaje:CONOCE_A:marco
```

### Consultas sobre el grafo

Para recomendar un restaurante, la API obtiene los amigos directos de Sofía. Para cada uno, Redis intersecta su conjunto de amistades con el conjunto de usuarios a los que les gustó el restaurante. La API excluye a Sofía y a sus amigos directos, agrupa por persona y conserva los caminos encontrados.

Para una guía, la API recorre la red por niveles a partir de Sofía. Busca en cada nivel si alguien conoce a la guía y reconstruye la primera ruta encontrada. Cada arista cuenta como un salto.

La recomendación usa `SINTER` entre las amistades de cada amigo y los usuarios que dieron Me gusta al lugar. Busca personas a dos saltos de amistad y conserva todos los intermediarios encontrados, sin repetir personas. Luis aparece a través de Ana y Marco; Valeria, a través de Marco. Ana queda excluida porque es amiga directa.

El recorrido hacia una guía usa búsqueda en anchura (BFS), registra los usuarios visitados para evitar ciclos y devuelve una ruta con el menor número de aristas. Si no existe conexión, devuelve una ruta vacía. En el ejemplo, `Sofía → Marco → Elena` tiene dos saltos: una amistad y una relación `CONOCE_A`.

### Carga, persistencia y alcance

`server/seed.js` carga cinco usuarios, dos lugares y una guía mediante una transacción `MULTI/EXEC`. Las cinco amistades lógicas se guardan en ambos sentidos; también se cargan cuatro relaciones `LE_GUSTO` y una `CONOCE_A`.

La carga puede repetirse: actualiza los atributos conocidos y agrega miembros sin duplicarlos. No elimina relaciones anteriores ni otras claves de Redis; por ello, si se agregan datos manualmente, los resultados pueden diferir de la demostración. Redis no impone claves foráneas: mantener las referencias, los índices y la simetría de las amistades corresponde al código que escribe los datos.

Docker Compose habilita el registro AOF y guarda los datos en el volumen `graph-data`. Detener el contenedor conserva ese volumen. El perfil de consulta es siempre Sofía (`demoUserId` en `server/redis.js`); la aplicación actual es una demostración de consulta, sin autenticación ni edición de la red desde la interfaz.

## API

Las rutas de consulta son `GET /api/catalogo`, `GET /api/lugares/:id/recomendaciones` y `GET /api/guias/:id/conexion`. El perfil de Sofía se usa como usuario de demostración.

| Ruta | Respuesta principal |
| --- | --- |
| `GET /api/catalogo` | `profile`, `places`, `guides` |
| `GET /api/lugares/patio/recomendaciones` | `matches`: personas y sus intermediarios (`connections`) |
| `GET /api/guias/elena/conexion` | `path`: nodos ordenados desde Sofía hasta la guía |

Un lugar o guía inexistente devuelve `404`; si Redis no está disponible, las consultas devuelven `503`.

## Estructura del proyecto

| Archivo | Función |
| --- | --- |
| `src/main.jsx` | Interfaz React, catálogos, detalles y resultados |
| `estilos.css` | Estilos de la aplicación y del prototipo |
| `server/index.js` | API Express y publicación de la interfaz compilada |
| `server/graph.js` | Lectura del catálogo, recomendaciones y recorrido BFS |
| `server/redis.js` | Conexión, nombres de claves y usuario de demostración |
| `server/seed.js` | Datos de ejemplo y relaciones |
| `compose.yaml` | Servicio Redis y volumen persistente |
| `.env.example` | Ejemplo de configuración local |
| `Prototipo_Red_de_viaje.html` | Prototipo estático de referencia |

`node_modules/`, `dist/` y `.env` se excluyen de Git. Las dependencias se restauran con `npm ci` y la interfaz se genera con `npm run build`.

## Problemas de arranque

- **`dockerDesktopLinuxEngine` no encontrado:** abre Docker Desktop y espera a que arranque su motor de Linux; después vuelve a ejecutar `docker compose up -d redis`.
- **`ECONNREFUSED 127.0.0.1:6379`:** Redis no está disponible. Revisa `docker compose ps` y comprueba la conexión con `docker compose exec redis redis-cli ping`; debe responder `PONG`. Después ejecuta `npm run seed` y vuelve a iniciar la aplicación.
- **`.env not found. Continuing without it.`:** es un aviso; se usan Redis en `127.0.0.1:6379` y el puerto `3000`. Para cambiar esos valores, copia `.env.example` a `.env` y edítalo.
- **La interfaz abre pero no carga el catálogo:** confirma que Redis responde y que `npm run seed` terminó correctamente.
