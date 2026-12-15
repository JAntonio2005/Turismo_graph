import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../estilos.css';

const sections = {
  lugares: {
    title: 'Explora lugares',
    context: 'Restaurantes en Xalapa',
    intro: 'Consulta qué amigos de tus amigos recomendarían un lugar.',
    action: 'Ver lugar',
    entries: 'places',
    question: '¿A qué amigos de mis amigos les gustó?',
    hint: 'Consulta quiénes le dieron Me gusta y cómo llegas a ellos.',
    query: 'Ver coincidencias',
    endpoint: 'recomendaciones'
  },
  guias: {
    title: 'Guías locales',
    context: 'Xalapa y alrededores',
    intro: 'Descubre cómo estás conectado con un guía a través de tu red.',
    action: 'Ver perfil',
    entries: 'guides',
    question: '¿Qué tan cerca estoy de esta guía?',
    hint: 'Consulta el camino más corto desde tu perfil.',
    query: 'Ver conexión',
    endpoint: 'conexion'
  }
};

function useApi(url) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState({ status: 'loading' });
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch(url, { signal: controller.signal });
        const data = await response.json().catch(() => null);
        if (!response.ok || !data) {
          throw new Error(data?.error || 'No se pudo consultar el servidor.');
        }
        if (!controller.signal.aborted) setState({ status: 'ready', data });
      } catch (error) {
        if (!controller.signal.aborted) setState({ status: 'error', message: error.message === 'Failed to fetch'
          ? 'No se pudo conectar con el servidor.' : error.message });
      }
    }
    load();
    return () => controller.abort();
  }, [url, attempt]);

  function retry() {
    setState({ status: 'loading' });
    setAttempt(previous => previous + 1);
  }
  return { ...state, retry };
}

function QueryError({ message, retry }) {
  return (
    <div className="query-error">
      <p role="alert">{message}</p>
      <button type="button" className="button" onClick={retry}>Reintentar</button>
    </div>
  );
}

function Header({ section, entry, profile }) {
  return (
    <header className="topbar">
      <div className="wrap">
        <div className="brand">Red de viaje</div>
        <nav aria-label="Secciones">
          {Object.entries({ lugares: 'Lugares', guias: 'Guías locales' }).map(([key, name]) => (
            <a key={key} href={`#${key}`} aria-current={section === key ? (entry ? 'true' : 'page') : undefined}>
              {name}
            </a>
          ))}
        </nav>
        {profile && <div className="profile">
          <span className="avatar" aria-hidden="true">{profile.name[0]}</span> {profile.name} (tú)
        </div>}
      </div>
    </header>
  );
}

function Catalog({ section, entries, titleRef }) {
  const copy = sections[section];
  return (
    <>
      <p className="context">{copy.context}</p>
      <h1 tabIndex={-1} ref={titleRef}>{copy.title}</h1>
      <p className="intro">{copy.intro}</p>
      {entries.length ? (
        <div className="cards">
          {entries.map(entry => (
            <article key={entry.id} className="card">
              <div className={`card-art card-art--${section}`} aria-hidden="true"><span className="pictogram" /></div>
              <div className="card-body">
                <p className="context">{entry.area}</p>
                <h2>{entry.name}</h2>
                {entry.focus && <p className="muted">{entry.focus}</p>}
                <a className="button" href={`#${section}/${entry.id}`} aria-label={`${copy.action}: ${entry.name}`}>
                  {copy.action}
                </a>
              </div>
            </article>
          ))}
        </div>
      ) : <p className="intro">Por ahora, no hay resultados en esta sección.</p>}
    </>
  );
}

function ConnectionPath({ people }) {
  const names = people.map((person, index) => index === 0 ? 'Tú' : person.name);
  return (
    <ol className="path" aria-label={names.join(', luego ')}>
      {people.map((person, index) => (
        <li key={person.id}>
          {index > 0 && <span aria-hidden="true">→</span>}
          <span className="node">{names[index]}</span>
        </li>
      ))}
    </ol>
  );
}

function Recommendations({ matches, profile }) {
  if (!matches.length) return (
    <>
      <h2 id="result-title" tabIndex={-1}>Sin coincidencias</h2>
      <p>Por ahora, a ninguno de los amigos de tus amigos le ha gustado este lugar.</p>
    </>
  );
  return (
    <>
      <h2 id="result-title" tabIndex={-1}>{matches.length === 1 ? '1 persona de tu red' : `${matches.length} personas de tu red`}</h2>
      <ul className="result-list">
        {matches.map(({ person, connections }) => (
          <li key={person.id}>
            <h3>{person.name}</h3>
            <p>A {person.name} le gustó este restaurante.</p>
            {connections.map(friend => <ConnectionPath key={friend.id} people={[profile, friend, person]} />)}
          </li>
        ))}
      </ul>
    </>
  );
}

function GuideConnection({ path }) {
  if (!path.length) return (
    <>
      <h2 id="result-title" tabIndex={-1}>Sin conexión</h2>
      <p>Este perfil aún no tiene un camino desde tu red.</p>
    </>
  );
  const hops = path.length - 1;
  const contact = path.at(-2);
  return (
    <>
      <h2 id="result-title" tabIndex={-1}>Camino más corto · {hops} {hops === 1 ? 'salto' : 'saltos'}</h2>
      <ConnectionPath people={path} />
      <p>{hops === 1 ? 'Tú conoces' : `${contact.name} conoce`} a {path.at(-1).name}.</p>
    </>
  );
}

function Results({ section, entry, profile }) {
  const resultRef = useRef(null);
  const request = useApi(`/api/${section}/${encodeURIComponent(entry.id)}/${sections[section].endpoint}`);
  useEffect(() => {
    if (request.status === 'ready') resultRef.current.querySelector('h2').focus();
  }, [request.status]);
  return (
    <section id="results" className="panel results" ref={resultRef} aria-label="Resultado de la consulta">
      {request.status === 'loading' && <p role="status">Consultando tu red…</p>}
      {request.status === 'error' && <QueryError message={request.message} retry={request.retry} />}
      {request.status === 'ready' && (section === 'lugares'
        ? <Recommendations matches={request.data.matches} profile={profile} />
        : <GuideConnection path={request.data.path} />)}
    </section>
  );
}

function Detail({ section, entry, titleRef, profile }) {
  const [open, setOpen] = useState(false);
  const copy = sections[section];
  return (
    <>
      <a className="back" href={`#${section}`}>← Volver a {section === 'lugares' ? 'lugares' : 'guías locales'}</a>
      <div className="detail">
        <div>
          <p className="context">{entry.type}</p>
          <h1 tabIndex={-1} ref={titleRef}>{entry.name}</h1>
          {entry.focus && <p className="intro">{entry.focus}</p>}
        </div>
        <aside aria-label="Ubicación"><h2>Ubicación</h2><p className="muted">{entry.area}</p></aside>
      </div>
      <section className="panel query" aria-labelledby="query-title">
        <h2 id="query-title">{copy.question}</h2>
        <p className="muted">{copy.hint}</p>
        <button type="button" className="button" aria-expanded={open} aria-controls="results" onClick={() => setOpen(value => !value)}>
          {copy.query}
        </button>
      </section>
      {open ? <Results section={section} entry={entry} profile={profile} /> : <div id="results" hidden />}
    </>
  );
}

function App() {
  const [hash, setHash] = useState(() => window.location.hash);
  const titleRef = useRef(null);
  const request = useApi('/api/catalogo');
  useEffect(() => {
    const readHash = () => setHash(window.location.hash);
    window.addEventListener('hashchange', readHash);
    return () => window.removeEventListener('hashchange', readHash);
  }, []);

  const [requested, id] = hash.slice(1).split('/');
  const section = Object.hasOwn(sections, requested) ? requested : 'lugares';
  const entries = request.data?.[sections[section].entries] ?? [];
  const entry = entries.find(item => item.id === id);
  const pageTitle = entry?.name ?? sections[section].title;
  useEffect(() => {
    document.title = `${pageTitle} · Red de viaje`;
    if (hash && titleRef.current) {
      titleRef.current.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }, [pageTitle, hash, request.status]);

  return (
    <>
      <Header section={section} entry={entry} profile={request.data?.profile} />
      <main className="wrap">
        {request.status === 'loading' && <p role="status">Cargando la red de viaje…</p>}
        {request.status === 'error' && <QueryError message={request.message} retry={request.retry} />}
        {request.status === 'ready' && (entry
          ? <Detail key={`${section}/${entry.id}`} section={section} entry={entry} titleRef={titleRef} profile={request.data.profile} />
          : <Catalog section={section} entries={entries} titleRef={titleRef} />)}
      </main>
    </>
  );
}

createRoot(document.getElementById('root')).render(<App />);
