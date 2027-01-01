import type { Content, GameState } from '@nooklings/core';
import { residentsAtHome } from '@nooklings/core';
import { artUrl, charKey } from './assets';
import { sound } from './sound/sound';
import { hourTint } from './ui/story';

/**
 * The title screen. It is the same element that has been on screen since the page opened (see index.html): the garden
 * and the player's own friends arrive behind the name while the room loads, and then it waits for a tap. That first
 * tap is also what lets a phone play music.
 */
export class Title {
  private readonly root = document.getElementById('opening');
  private readonly bar = document.getElementById('opening-bar');
  private readonly go = document.getElementById('opening-start') as HTMLButtonElement | null;
  private ready = false;
  private gone = false;

  constructor(private readonly onStart: () => void) {
    const start = () => this.start();
    this.root?.addEventListener('click', start);
    window.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') start(); });
  }

  /** Put the garden and the friends at home behind the name. Nothing waits for these pictures. */
  dress(state: GameState, content: Content): void {
    const scene = this.root?.querySelector<HTMLElement>('.op-scene');
    if (!scene) return;
    const hour = new Date().getHours();
    const night = hour >= 20 || hour < 6;
    const back = artUrl(night ? 'game_lantern_backdrop' : 'room_yard_background');
    if (back) {
      const img = new Image();
      img.onload = () => {
        scene.style.backgroundImage = `url("${back}")`;
        scene.classList.add('shown', night ? 'night' : 'day');
        if (!night) scene.style.setProperty('--tint', hourTint(hour));
      };
      img.src = back;
    }
    const friends = this.root!.querySelector<HTMLElement>('.op-friends')!;
    const home = content.roomOrder.flatMap((room) => residentsAtHome(state, room));
    // The friends from the first room are downloaded for the room anyway; a few more join them.
    for (const [i, id] of home.slice(0, 7).entries()) {
      const r = state.residents[id]!;
      const key = charKey(id, home.length === 1 ? 'sleep' : i % 3 === 1 ? 'happy' : 'idle', r.form === 'decorated', r.costume) ?? charKey(id, 'idle', r.form === 'decorated', r.costume);
      const url = key ? artUrl(key) : null;
      if (!url) continue;
      const img = document.createElement('img');
      img.alt = '';
      img.style.animationDelay = `${i * 90}ms, ${i * 310}ms`;
      img.onload = () => img.classList.add('in');
      img.src = url;
      friends.append(img);
    }
  }

  progress(share: number): void {
    if (this.ready) return;
    if (this.bar) this.bar.style.width = `${Math.round(8 + share * 92)}%`;
    if (share < 1) return;
    this.ready = true;
    this.root?.classList.add('ready');
    if (this.go) this.go.hidden = false;
  }

  private start(): void {
    if (!this.ready || this.gone || !this.root) return;
    this.gone = true;
    sound.play('open');
    this.root.classList.add('done');
    window.setTimeout(() => this.root?.remove(), 650);
    this.onStart();
  }
}
