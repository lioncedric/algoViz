import type { Structure, VizState } from '@algoviz/shared';
import type { Player } from '../player';
import { ArrayView } from './ArrayView';
import { GraphView } from './GraphView';
import { GridView } from './GridView';
import { markColor, markLabel } from './marks';
import { PlotView } from './PlotView';

const SPEEDS = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 5000];

function usedKinds(state: VizState): string[] {
  const s = new Set<string>();
  for (const st of Object.values(state.structures)) {
    if (st.kind === 'array') {
      if (st.compare) s.add('compare');
      if (st.swap) s.add('swap');
      if (st.touched !== null) s.add('touched');
      Object.values(st.marks).forEach((k) => s.add(k));
    } else if (st.kind === 'grid') {
      Object.values(st.marks).forEach((k) => s.add(k));
    } else if (st.kind === 'graph') {
      Object.values(st.nodeKinds).forEach((k) => s.add(k));
      Object.values(st.edgeKinds).forEach((k) => s.add(k));
    }
  }
  return [...s];
}

function StructureView({ s }: { s: Structure }) {
  switch (s.kind) {
    case 'array':
      return <ArrayView a={s} />;
    case 'grid':
      return <GridView g={s} />;
    case 'graph':
      return <GraphView g={s} />;
    case 'plot':
      return <PlotView p={s} />;
  }
}

interface Props {
  player: Player;
  vizEnabled: boolean;
  onToggleViz: () => void;
  eventCount: number;
  degraded: boolean;
  running: boolean;
}

export function VizPanel({ player, vizEnabled, onToggleViz, eventCount, degraded, running }: Props) {
  const { state, cursor, events, live, playing, speed } = player;
  const total = events.length;
  const kinds = usedKinds(state);
  const vars = Object.entries(state.vars);
  const speedIdx = SPEEDS.reduce((best, s, i) => (Math.abs(s - speed) < Math.abs(SPEEDS[best] - speed) ? i : best), 0);

  return (
    <section className="viz-panel" aria-label="Visualisation">
      <div className="viz-toolbar">
        <button className={vizEnabled ? 'btn' : 'btn btn-primary'} onClick={onToggleViz} title="Masquer l'affichage n'arrête pas l'algorithme">
          {vizEnabled ? '◉ Masquer la visu' : '◎ Afficher la visu'}
        </button>
        <div className="playback" role="group" aria-label="Lecture">
          <button className="icon-btn" onClick={() => player.stepBy(-cursor)} disabled={!vizEnabled || cursor === 0} title="Début">⏮</button>
          <button className="icon-btn" onClick={() => player.stepBy(-1)} disabled={!vizEnabled || cursor === 0} title="Pas précédent">◀</button>
          <button
            className="icon-btn"
            onClick={() => player.setPlaying(!(playing || live))}
            disabled={!vizEnabled}
            title={playing || live ? 'Pause de la lecture' : 'Lecture'}
          >
            {playing || live ? '⏸' : '▶'}
          </button>
          <button className="icon-btn" onClick={() => player.stepBy(1)} disabled={!vizEnabled || cursor >= total} title="Pas suivant">▶︎|</button>
          <button
            className={live ? 'chip chip-live on' : 'chip chip-live'}
            onClick={() => player.setLive(!live)}
            disabled={!vizEnabled}
            title="Direct : affiche toujours le dernier état reçu"
          >
            ● Direct
          </button>
        </div>
        <label className="speed" title="Vitesse de relecture (événements par seconde)">
          <span>Vitesse</span>
          <input
            type="range"
            min={0}
            max={SPEEDS.length - 1}
            value={speedIdx}
            disabled={!vizEnabled}
            onChange={(e) => player.setSpeed(SPEEDS[Number(e.target.value)])}
          />
          <span className="mono">{live ? 'direct' : `${SPEEDS[speedIdx]}/s`}</span>
        </label>
      </div>

      <div className="timeline">
        <input
          type="range"
          min={0}
          max={Math.max(total, 1)}
          value={cursor}
          disabled={!vizEnabled || total === 0}
          onChange={(e) => {
            player.setLive(false);
            player.setPlaying(false);
            player.seek(Number(e.target.value));
          }}
          aria-label="Position dans l'exécution"
        />
        <span className="mono timeline-count">
          {cursor.toLocaleString('fr')} / {total.toLocaleString('fr')}
          {eventCount > total ? ` (reçus : ${eventCount.toLocaleString('fr')})` : ''}
        </span>
      </div>
      {(degraded || player.truncated) && vizEnabled && (
        <div className="notice">
          Beaucoup d'événements : affichage par instantanés périodiques. Le retour arrière ne couvre que le début de
          l'exécution.
        </div>
      )}

      {!vizEnabled ? (
        <div className="viz-hidden">
          <div className="viz-hidden-icon">◎</div>
          <p>
            Visualisation masquée. {running ? "L'algorithme continue de tourner" : "L'exécution est terminée"}, aucun
            événement n'est envoyé au navigateur.
          </p>
          <p className="mono">{eventCount.toLocaleString('fr')} événements émis</p>
          <button className="btn btn-primary" onClick={onToggleViz}>
            Réafficher l'état courant
          </button>
        </div>
      ) : (
        <div className="viz-scroll">
          {state.step && <div className="step-caption">{state.step}</div>}
          {vars.length > 0 && (
            <div className="vars">
              {vars.map(([k, v]) => (
                <div key={k} className="var">
                  <span className="var-name">{k}</span>
                  <span className="var-value mono">{v === null ? 'null' : typeof v === 'number' ? String(Number(v.toPrecision(12))) : String(v)}</span>
                </div>
              ))}
            </div>
          )}
          {state.order.map((id) => (
            <StructureView key={id} s={state.structures[id]} />
          ))}
          {state.order.length === 0 && !state.step && vars.length === 0 && (
            <div className="empty">
              <p>Lancez un programme pour voir l'algorithme s'animer ici.</p>
              <p className="muted">
                Ajoutez des appels à la bibliothèque <code>viz</code> dans votre code (voir l'onglet « API »), ou utilisez le
                mode <b>auto-trace</b> en Python.
              </p>
            </div>
          )}
          {kinds.length > 0 && (
            <div className="legend legend-marks">
              {kinds.map((k) => (
                <span key={k} className="legend-item">
                  <span className="legend-swatch" style={{ background: markColor(k) }} />
                  {markLabel(k)}
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
