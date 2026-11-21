import { applyEvent, cloneState, emptyState, type VizEvent, type VizState } from '@algoviz/shared';

const CHECKPOINT_EVERY = 2000;
/** Nombre max d'événements gardés en mémoire pour la relecture. */
const MAX_EVENTS = 400_000;

/**
 * Lecteur d'événements : conserve l'historique, permet la lecture en direct,
 * au ralenti, pas à pas, et le retour en arrière (via des points de contrôle).
 * Volontairement indépendant de React : React ne fait que s'abonner.
 */
export class Player {
  events: VizEvent[] = [];
  private checkpoints: { index: number; state: VizState }[] = [];
  /** Nombre d'événements appliqués à `state`. */
  cursor = 0;
  state: VizState = emptyState();
  /** Suit le dernier événement reçu. Par défaut on relit au ralenti : la plupart des algos finissent en quelques ms. */
  live = false;
  playing = true;
  /** Événements par seconde hors mode direct. */
  speed = 20;
  truncated = false;

  private budget = 0;
  private version = 0;
  private listeners = new Set<() => void>();
  private raf = 0;
  private lastTick = 0;
  private dirty = false;

  start() {
    if (this.raf) return;
    const loop = (t: number) => {
      this.tick(t);
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  dispose() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  };
  getVersion = () => this.version;

  private changed() {
    this.dirty = true;
  }

  reset() {
    this.events = [];
    this.checkpoints = [];
    this.cursor = 0;
    this.state = emptyState();
    this.live = false;
    this.playing = true;
    this.truncated = false;
    this.budget = 0;
    this.changed();
  }

  push(evts: VizEvent[]) {
    for (const e of evts) {
      if (this.events.length >= MAX_EVENTS) {
        // Mémoire pleine : on n'enregistre plus le détail, on applique seulement en direct.
        this.truncated = true;
        if (this.live) {
          applyEvent(this.state, e);
          this.changed();
        }
        continue;
      }
      this.events.push(e);
    }
    this.changed();
  }

  private advanceTo(n: number) {
    n = Math.min(n, this.events.length);
    while (this.cursor < n) {
      applyEvent(this.state, this.events[this.cursor]);
      this.cursor++;
      const last = this.checkpoints.at(-1)?.index ?? 0;
      if (this.cursor % CHECKPOINT_EVERY === 0 && this.cursor > last) {
        this.checkpoints.push({ index: this.cursor, state: cloneState(this.state) });
      }
    }
  }

  seek(n: number) {
    n = Math.max(0, Math.min(n, this.events.length));
    if (n < this.cursor) {
      let cp: { index: number; state: VizState } | undefined;
      for (let k = this.checkpoints.length - 1; k >= 0; k--) {
        if (this.checkpoints[k].index <= n) {
          cp = this.checkpoints[k];
          break;
        }
      }
      this.state = cp ? cloneState(cp.state) : emptyState();
      this.cursor = cp ? cp.index : 0;
    }
    this.advanceTo(n);
    this.live = n >= this.events.length && this.live;
    this.changed();
  }

  stepBy(delta: number) {
    this.live = false;
    this.playing = false;
    this.seek(this.cursor + delta);
  }

  goLive() {
    this.live = true;
    this.playing = true;
    this.changed();
  }

  setPlaying(p: boolean) {
    this.playing = p;
    if (p && this.live) this.changed();
    if (!p) this.live = false;
    this.changed();
  }

  setSpeed(s: number) {
    this.speed = s;
    this.live = false;
    this.changed();
  }

  setLive(l: boolean) {
    this.live = l;
    if (l) this.playing = true;
    this.changed();
  }

  private tick(t: number) {
    const dt = this.lastTick ? Math.min(0.25, (t - this.lastTick) / 1000) : 0;
    this.lastTick = t;
    if (this.live) {
      if (this.cursor < this.events.length) {
        this.advanceTo(this.events.length);
        this.dirty = true;
      }
    } else if (this.playing && this.cursor < this.events.length) {
      this.budget += dt * this.speed;
      const n = Math.floor(this.budget);
      if (n > 0) {
        this.budget -= n;
        this.advanceTo(this.cursor + n);
        this.dirty = true;
      }
    }
    if (this.dirty) {
      this.dirty = false;
      this.version++;
      for (const l of this.listeners) l();
    }
  }
}
