import { Component, inject } from '@angular/core';
import { NotificationService, Notification } from '../../../core/services/notification.service';

@Component({
  selector: 'app-notification-toast',
  standalone: true,
  templateUrl: './notification-toast.component.html',
  styleUrl: './notification-toast.component.css',
})
export class NotificationToastComponent {
  notificationService = inject(NotificationService);

  get notifications(): Notification[] {
    return this.notificationService.notifications();
  }

  dismiss(id: string): void {
    this.notificationService.dismiss(id);
  }

  trackById(_: number, item: Notification): string {
    return item.id;
  }
}
