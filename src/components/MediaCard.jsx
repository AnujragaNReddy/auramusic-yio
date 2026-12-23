import { Link } from 'react-router-dom';
import './MediaCard.css';

/** A live JioSaavn album or playlist tile that opens /collection/:type/:id. */
export default function MediaCard({ item }) {
  const sub = item.type === 'playlist'
    ? item.songCount ? `${item.songCount} songs` : item.curator
    : [item.artist, item.year].filter(Boolean).join(' · ');
  return (
    <Link to={`/collection/${item.type}/${item.id}`} className="media-card">
      <span className="media-card-cover">
        <img src={item.image} alt="" loading="lazy" />
      </span>
      <strong>{item.title}</strong>
      <small>{sub}</small>
    </Link>
  );
}
