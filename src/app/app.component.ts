import { ChangeDetectionStrategy, Component } from '@angular/core';
import { DashboardComponent } from './components/dashboard/dashboard.component';

@Component({
  selector: 'tc-root',
  standalone: true,
  imports: [DashboardComponent],
  template: `<tc-dashboard />`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AppComponent {}
