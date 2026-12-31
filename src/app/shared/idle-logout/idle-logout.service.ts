import { Injectable, NgZone, signal } from '@angular/core';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { Auth } from '../../services/auth/auth';

/**
 * Inactivity logout for staff sessions (web).
 *
 * - Any mouse / key / touch / scroll input counts as activity. The last
 *   activity time lives in localStorage, so input in one tab keeps every tab
 *   alive and an idle logout in one tab ends them all.
 * - After IDLE_TIMEOUT_MS without input a 60-second warning opens; "Stay logged
 *   in" resets it, otherwise the user is logged out.
 * - While the user is active the session is refreshed at least every
 *   HEARTBEAT_MS. The server (auth.helpers.ts) rejects a refresh token unused
 *   for IDLE_TIMEOUT_MINUTES + 5, which logs out closed tabs and sleeping
 *   laptops. Keep IDLE_TIMEOUT_MS in step with the backend IDLE_TIMEOUT_MINUTES.
 *
 * External-auditor sessions are out of scope (separate portal and token).
 */
const IDLE_TIMEOUT_MS = 15 * 60 * 1000;
const WARNING_MS = 60 * 1000;
const HEARTBEAT_MS = 4 * 60 * 1000;
const TICK_MS = 1000;
const ACTIVITY_WRITE_THROTTLE_MS = 5000;

const LAST_ACTIVITY_KEY = 'sa.lastActivity';
const LAST_REFRESH_KEY = 'sa.lastRefreshAt';
const ACTIVITY_EVENTS = ['mousemove', 'mousedown', 'keydown', 'touchstart', 'wheel', 'scroll'];

@Injectable({ providedIn: 'root' })
export class IdleLogoutService {
  /** Seconds left before logout while the warning is open; null when closed. */
  readonly secondsLeft = signal<number | null>(null);

  private started = false;
  private lastWrite = 0;

  constructor(
    private auth: Auth,
    private router: Router,
    private zone: NgZone,
    private msg: MessageService,
  ) {}

  start(): void {
    if (this.started || typeof window === 'undefined') return;
    this.started = true;

    this.zone.runOutsideAngular(() => {
      for (const ev of ACTIVITY_EVENTS) {
        window.addEventListener(ev, () => this.onActivity(), { capture: true, passive: true });
      }
      setInterval(() => this.tick(), TICK_MS);
    });

    // A logout in another tab clears localStorage — follow it here.
    window.addEventListener('storage', (e) => {
      if ((e.key === null || e.key === 'user') && e.newValue === null && this.isStaffSession()) {
        this.auth.clearSession();
        this.secondsLeft.set(null);
        this.router.navigate(['/login']);
      }
    });
  }

  /** "Stay logged in" in the warning dialog. */
  stayLoggedIn(): void {
    this.recordActivity(true);
    this.secondsLeft.set(null);
    this.heartbeat();
  }

  private isStaffSession(): boolean {
    return this.auth.isLoggedIn() && localStorage.getItem('userType') !== 'EXTERNAL';
  }

  private onActivity(): void {
    // While the warning is open only the button counts, so a stray mouse
    // movement does not silently cancel it.
    if (this.secondsLeft() !== null || !this.isStaffSession()) return;
    this.recordActivity(false);
    this.heartbeat();
  }

  private recordActivity(force: boolean): void {
    const now = Date.now();
    if (!force && now - this.lastWrite < ACTIVITY_WRITE_THROTTLE_MS) return;
    this.lastWrite = now;
    localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
  }

  // Keep the server-side session fresh while the user is working. The time is
  // claimed in localStorage before the call so other tabs don't refresh at the
  // same moment (refresh tokens rotate; a parallel refresh would be rejected).
  private heartbeat(): void {
    const last = Number(localStorage.getItem(LAST_REFRESH_KEY) || 0);
    if (Date.now() - last < HEARTBEAT_MS) return;
    localStorage.setItem(LAST_REFRESH_KEY, String(Date.now()));
    this.auth.refresh().subscribe({ error: () => {} });
  }

  private tick(): void {
    if (!this.isStaffSession()) {
      if (this.secondsLeft() !== null) this.secondsLeft.set(null);
      return;
    }

    const stored = Number(localStorage.getItem(LAST_ACTIVITY_KEY) || 0);
    if (!stored) {
      // Fresh login (logout clears localStorage) — the clock starts now.
      this.recordActivity(true);
      return;
    }

    const idleMs = Date.now() - stored;
    if (idleMs >= IDLE_TIMEOUT_MS) {
      this.zone.run(() => this.logoutForInactivity());
    } else if (idleMs >= IDLE_TIMEOUT_MS - WARNING_MS) {
      this.secondsLeft.set(Math.ceil((IDLE_TIMEOUT_MS - idleMs) / 1000));
    } else if (this.secondsLeft() !== null) {
      // Activity in another tab, or "Stay logged in".
      this.secondsLeft.set(null);
    }
  }

  private logoutForInactivity(): void {
    this.secondsLeft.set(null);
    this.auth.logout();
    this.router.navigate(['/login']);
    this.msg.add({
      severity: 'info',
      summary: 'Logged out',
      detail: 'You were logged out after 15 minutes of inactivity.',
      sticky: true,
    });
  }
}
