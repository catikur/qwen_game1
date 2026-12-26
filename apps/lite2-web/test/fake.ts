/** Oturum testlerinin sahte diski, elle ilerleyen saati ve robotu. */
import assert from 'node:assert/strict';
import { apply, type Game, type Move } from '@capital/lite2-model';
import { Session, type Disk } from '../src/session';

export const HOUR = 3_600_000;

export class FakeDisk implements Disk {
  full = false;
  writes = 0;
  constructor(public text: string | null = null) {}
  read(): string | null {
    return this.text;
  }
  write(text: string): boolean {
    if (this.full) return false;
    this.writes += 1;
    this.text = text;
    return true;
  }
}

/** Bir cihaz: diski, saati ve oturumu. */
export class Phone {
  session: Session;
  constructor(public now: number, readonly root = 12345, readonly disk = new FakeDisk()) {
    this.session = this.open();
  }
  /** Sayfa yeniden açılıyor. */
  open(): Session {
    return (this.session = new Session(this.disk, () => this.root, () => this.now));
  }
  /** Kart oynamadan (`n` hamle ya da şehrin sonuna dek). */
  idle(n = Infinity): void {
    for (let i = 0; i < n && this.session.game!.phase !== 'end'; i++) assert.ok(this.session.play(step(this.session.game!)).ok);
  }
  /** Sıradaki şehri satıp aday seçimine dönüyor. */
  city(): void {
    if (!this.session.game) assert.ok(this.session.open(this.session.offers()[0]!));
    this.idle();
    this.session.leave();
  }
}

export const step = (g: Game): Move => (g.phase === 'paper' ? ['ready', 0] : g.phase === 'card' ? ['pass'] : g.phase === 'done' ? ['next'] : ['sleep', 0]);

/** Hiç kart oynamadan bitiren hamleler. */
export function idleMoves(game: Game): Move[] {
  const moves: Move[] = [];
  for (let g = game; g.phase !== 'end'; ) {
    const move = step(g);
    const out = apply(g, move);
    assert.ok(out.ok);
    moves.push(move);
    g = out.game;
  }
  return moves;
}
