import { useState } from 'react';
import './DashboardCharts.css';

function fmtDuration(sec) {
  if (sec < 60) return sec > 0 ? '<1m' : '0m';
  const h = Math.floor(sec / 3600);
  const m = Math.round((sec % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
}

/** A tidy axis maximum and its unit for a list of second values. */
function niceScale(maxSec) {
  if (maxSec <= 0) return { max: 3600, unit: 'h', step: 1800 };
  if (maxSec < 3600) {
    const mins = Math.max(10, Math.ceil(maxSec / 60 / 10) * 10);
    return { max: mins * 60, unit: 'm', step: (mins / 2) * 60 };
  }
  const hours = Math.ceil(maxSec / 3600 / 2) * 2;
  return { max: hours * 3600, unit: 'h', step: (hours / 3) * 3600 };
}

/** Minutes/hours listened per day of the week: one series, one hue. */
export function ListeningChart({ days }) {
  const [hover, setHover] = useState(null);
  const { max, unit, step } = niceScale(Math.max(...days.map((d) => d.sec)));
  const ticks = [];
  for (let v = max; v >= 0; v -= step) ticks.push(v);
  if (ticks[ticks.length - 1] !== 0) ticks.push(0);
  const tickLabel = (v) => (unit === 'h' ? `${+(v / 3600).toFixed(1)}h` : `${Math.round(v / 60)}m`);

  return (
    <div className="lchart">
      <div className="lchart-plot">
        <div className="lchart-axis" aria-hidden="true">
          {ticks.map((t) => (
            <span key={t} style={{ bottom: `${(t / max) * 100}%` }}>{tickLabel(t)}</span>
          ))}
        </div>
        <div className="lchart-bars">
          {ticks.map((t) => (
            <i key={t} className="lchart-grid" style={{ bottom: `${(t / max) * 100}%` }} aria-hidden="true" />
          ))}
          {days.map((d, i) => (
            <div
              key={d.key}
              className="lchart-col"
              onPointerEnter={() => setHover(i)}
              onPointerLeave={() => setHover((h) => (h === i ? null : h))}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              tabIndex={0}
              aria-label={`${d.label}: ${fmtDuration(d.sec)}`}
            >
              <div
                className={`lchart-bar ${d.isToday ? 'today' : ''} ${hover === i ? 'hover' : ''}`}
                style={{ height: d.sec > 0 ? `max(6px, ${(d.sec / max) * 100}%)` : 0 }}
              />
              {hover === i && (
                <div className="chart-tip" role="tooltip">
                  <strong>{d.isToday ? 'Today' : d.label}</strong>
                  <span>{d.isFuture ? 'Not yet' : fmtDuration(d.sec)}</span>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="lchart-labels" aria-hidden="true">
        <span />
        {days.map((d) => (
          <span key={d.key} className={d.isToday ? 'today' : ''}>{d.label}</span>
        ))}
      </div>
      <table className="visually-hidden">
        <caption>Listening time per day</caption>
        <tbody>
          {days.map((d) => (
            <tr key={d.key}><th scope="row">{d.label}</th><td>{fmtDuration(d.sec)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
