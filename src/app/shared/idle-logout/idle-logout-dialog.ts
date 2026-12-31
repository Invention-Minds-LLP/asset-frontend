import { Component, computed } from '@angular/core';
import { DialogModule } from 'primeng/dialog';
import { ButtonModule } from 'primeng/button';
import { IdleLogoutService } from './idle-logout.service';

/** "You will be logged out" warning. Mounted once in app.html. */
@Component({
  selector: 'app-idle-logout-dialog',
  standalone: true,
  imports: [DialogModule, ButtonModule],
  template: `
    <p-dialog header="Are you still there?" [visible]="visible()" [modal]="true" [closable]="false"
      [draggable]="false" [resizable]="false" [style]="{ width: '24rem' }" appendTo="body">
      <p style="margin: 0 0 1.25rem">
        You've been inactive for a while. For security you will be logged out in
        <b>{{ idle.secondsLeft() }}</b> seconds.
      </p>
      <div style="display: flex; justify-content: flex-end">
        <p-button label="Stay logged in" icon="pi pi-check" (onClick)="idle.stayLoggedIn()" />
      </div>
    </p-dialog>
  `,
})
export class IdleLogoutDialog {
  readonly visible = computed(() => this.idle.secondsLeft() !== null);

  constructor(public idle: IdleLogoutService) {}
}
