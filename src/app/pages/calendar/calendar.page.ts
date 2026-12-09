import { Component, OnInit, computed, signal, ChangeDetectionStrategy } from '@angular/core';

import { FormsModule } from '@angular/forms';
import { DataStoreService } from '../../services/data-store.service';
import { SyncStatusComponent } from '../../shared/sync-status.component';
import { toDateKey } from '../../services/timer.service';
import { TimeEntry } from '../../models/time-entry.model';

const WEEKLY_TARGET_HOURS = 40;

interface DayCell {
  date: Date;
  key: string;
  inMonth: boolean;
  isToday: boolean;
  hours: number;
  hourColor: string;
  dots: string[];
}

interface WeekRow {
  kw: number;
  days: DayCell[];
  hours: number;
  isCurrent: boolean;
  inMonth: boolean;
  barPct: number;
  over: boolean;
}

@Component({
    selector: 'app-calendar-page',
    imports: [FormsModule, SyncStatusComponent],
    changeDetection: ChangeDetectionStrategy.Eager,
    template: `
    <div class="page">
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <h1>Calendar</h1>
        <app-sync-status />
      </div>

      <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:1rem;">
        <button class="btn" (click)="prevMonth()">‹ Prev</button>
        <div style="display:flex; align-items:baseline; gap:12px;">
          <h2>{{ monthLabel() }}</h2>
          <span class="muted" style="font-size:13px;">
            Month total <b style="color:var(--text); font-weight:600;">{{ monthHours().toFixed(1) }}h</b>
          </span>
        </div>
        <button class="btn" (click)="nextMonth()">Next ›</button>
      </div>

      <div class="card">
        <div style="display:grid; grid-template-columns:repeat(7, minmax(0, 1fr)) 124px; gap:6px; margin-bottom:8px;">
          @for (d of weekdayLabels; track d) {
            <div class="muted" style="text-align:center; font-size:12px;">{{ d }}</div>
          }
          <div class="muted" style="text-align:right; font-size:12px; padding-left:10px;">Week total</div>
        </div>

        @for (week of weeks(); track week.kw + '-' + week.days[0].key) {
          <div
            style="display:grid; grid-template-columns:repeat(7, minmax(0, 1fr)) 124px; gap:6px; margin-bottom:6px;"
            [style.opacity]="week.inMonth ? 1 : 0.35"
          >
            @for (cell of week.days; track cell.key) {
              <button
                type="button"
                (click)="selectDay(cell.key)"
                style="border:none; border-radius:8px; padding:8px 6px; min-height:64px; cursor:pointer; text-align:left;"
                [style.background]="cell.key === selectedKey() ? 'var(--accent-tint)' : 'transparent'"
                [style.opacity]="cell.inMonth ? 1 : 0.35"
              >
                <div [style.font-weight]="cell.isToday ? 700 : 400">{{ cell.date.getDate() }}</div>
                @if (cell.hours > 0) {
                  <div style="font-size:12px; font-weight:600; margin-top:2px;" [style.color]="cell.hourColor">
                    {{ cell.hours.toFixed(1) }}h
                  </div>
                  <div style="display:flex; gap:3px; margin-top:4px;">
                    @for (dot of cell.dots; track $index) {
                      <span
                        style="width:5px; height:5px; border-radius:50%; display:inline-block;"
                        [style.background]="dot"
                      ></span>
                    }
                  </div>
                }
              </button>
            }

            <div
              style="display:flex; flex-direction:column; justify-content:center; gap:6px; padding-left:10px; border-left:1px solid var(--border);"
            >
              <div style="display:flex; justify-content:flex-end; align-items:baseline; gap:6px;">
                <span class="muted" style="font-size:11px;">KW {{ week.kw }}</span>
                <span
                  style="font-size:15px; font-variant-numeric:tabular-nums;"
                  [style.font-weight]="week.isCurrent ? 700 : 400"
                  [style.color]="week.isCurrent ? '#A01441' : 'var(--text)'"
                  >{{ week.hours.toFixed(1) }}h</span
                >
              </div>
              <div style="height:4px; border-radius:2px; background:var(--border); overflow:hidden;">
                <div
                  style="height:100%; border-radius:2px;"
                  [style.width.%]="week.barPct"
                  [style.background]="week.over ? '#6F6F6F' : '#A01441'"
                ></div>
              </div>
              <div class="muted" style="font-size:11px; text-align:right;">{{ targetLabel(week) }}</div>
            </div>
          </div>
        }
      </div>

      @if (selectedKey(); as key) {
        <div class="card" style="margin-top:1.5rem;">
          <h3>{{ key }}</h3>

          <table style="margin-bottom:1rem;">
            <thead>
              <tr>
                <th>Project</th>
                <th>Start</th>
                <th>End</th>
                <th>Notes</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              @for (e of selectedEntries(); track e.id) {
                <tr>
                  <td>
                    <select [ngModel]="e.projectId" (ngModelChange)="updateEntry(e.id, { projectId: $event })">
                      @for (p of store.projects(); track p.id) {
                        <option [value]="p.id">{{ p.name }}</option>
                      }
                    </select>
                  </td>
                  <td>
                    <input
                      type="time"
                      [ngModel]="timeInputValue(e.start)"
                      (ngModelChange)="updateEntryTime(e, 'start', $event)"
                    />
                  </td>
                  <td>
                    <input
                      type="time"
                      [ngModel]="timeInputValue(e.end)"
                      (ngModelChange)="updateEntryTime(e, 'end', $event)"
                    />
                  </td>
                  <td>
                    <input [ngModel]="e.notes" (ngModelChange)="updateEntry(e.id, { notes: $event })" />
                  </td>
                  <td style="text-align:right;">
                    <button class="btn btn-danger" (click)="store.deleteEntry(e.id)">Delete</button>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="5" class="muted">No entries this day.</td>
                </tr>
              }
            </tbody>
          </table>

          <h4>Add manual entry</h4>
          <div style="display:flex; gap:10px; align-items:flex-end; flex-wrap:wrap;">
            <div class="field" style="margin-bottom:0;">
              <label for="np">Project</label>
              <select id="np" name="np" [(ngModel)]="newProjectId">
                @for (p of store.projects(); track p.id) {
                  <option [value]="p.id">{{ p.name }}</option>
                }
              </select>
            </div>
            <div class="field" style="margin-bottom:0;">
              <label for="ns">Start</label>
              <input id="ns" name="ns" type="time" [(ngModel)]="newStart" />
            </div>
            <div class="field" style="margin-bottom:0;">
              <label for="ne">End</label>
              <input id="ne" name="ne" type="time" [(ngModel)]="newEnd" />
            </div>
            <button class="btn btn-primary" (click)="addManualEntry(key)" [disabled]="!canAddManual()">Add</button>
          </div>
        </div>
      }
    </div>
  `
})
export class CalendarPageComponent implements OnInit {
  weekdayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  viewMonth = signal(startOfMonth(new Date()));
  selectedKey = signal<string | null>(null);

  newProjectId = '';
  newStart = '';
  newEnd = '';

  days = computed<DayCell[]>(() => {
    const month = this.viewMonth();
    const first = startOfMonth(month);
    const startOffset = (first.getDay() + 6) % 7; // Monday = 0
    const gridStart = new Date(first);
    gridStart.setDate(first.getDate() - startOffset);

    const todayKey = toDateKey(new Date());
    const cells: DayCell[] = [];
    for (let i = 0; i < 42; i++) {
      const date = new Date(gridStart);
      date.setDate(gridStart.getDate() + i);
      const key = toDateKey(date);
      const { hourColor, dots } = this.projectColorsFor(key);
      cells.push({
        date,
        key,
        inMonth: date.getMonth() === month.getMonth(),
        isToday: key === todayKey,
        hours: this.hoursFor(key),
        hourColor,
        dots,
      });
    }
    return cells;
  });

  weeks = computed<WeekRow[]>(() => {
    const days = this.days();
    const rows: WeekRow[] = [];
    for (let i = 0; i < days.length; i += 7) {
      const week = days.slice(i, i + 7);
      const hours = week.reduce((sum, d) => sum + d.hours, 0);
      rows.push({
        kw: isoWeek(week[0].date),
        days: week,
        hours,
        isCurrent: week.some((d) => d.isToday),
        inMonth: week.some((d) => d.inMonth),
        barPct: Math.min(100, (hours / WEEKLY_TARGET_HOURS) * 100),
        over: hours > WEEKLY_TARGET_HOURS,
      });
    }
    return rows;
  });

  monthHours = computed(() => this.days().filter((d) => d.inMonth).reduce((sum, d) => sum + d.hours, 0));

  selectedEntries = computed<TimeEntry[]>(() => {
    const key = this.selectedKey();
    if (!key) {
      return [];
    }
    return this.store
      .entriesForDate(key)
      .slice()
      .sort((a, b) => a.start.localeCompare(b.start));
  });

  constructor(public store: DataStoreService) {}

  async ngOnInit(): Promise<void> {
    await this.store.ensureLoaded();
    if (this.store.projects().length) {
      this.newProjectId = this.store.projects()[0].id;
    }
    this.selectDay(toDateKey(new Date()));
  }

  monthLabel(): string {
    return this.viewMonth().toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  }

  targetLabel(week: WeekRow): string {
    return week.over
      ? `+${(week.hours - WEEKLY_TARGET_HOURS).toFixed(1)}h over ${WEEKLY_TARGET_HOURS}h`
      : `${Math.round((week.hours / WEEKLY_TARGET_HOURS) * 100)}% of ${WEEKLY_TARGET_HOURS}h`;
  }

  prevMonth(): void {
    const m = this.viewMonth();
    this.viewMonth.set(new Date(m.getFullYear(), m.getMonth() - 1, 1));
  }

  nextMonth(): void {
    const m = this.viewMonth();
    this.viewMonth.set(new Date(m.getFullYear(), m.getMonth() + 1, 1));
  }

  selectDay(key: string): void {
    this.selectedKey.set(key);
  }

  hoursFor(key: string): number {
    const minutes = this.store
      .entriesForDate(key)
      .reduce((sum, e) => sum + e.durationMinutes, 0);
    return minutes / 60;
  }

  /** Dominant project color (most minutes) for the hours label, plus up to 4 project dots. */
  private projectColorsFor(key: string): { hourColor: string; dots: string[] } {
    const minutesByProject = new Map<string, number>();
    for (const e of this.store.entriesForDate(key)) {
      minutesByProject.set(e.projectId, (minutesByProject.get(e.projectId) ?? 0) + e.durationMinutes);
    }
    let hourColor = 'var(--text-muted)';
    let best = 0;
    const dots: string[] = [];
    for (const [pid, min] of minutesByProject) {
      const color = this.store.projects().find((p) => p.id === pid)?.color;
      if (color) {
        dots.push(color);
      }
      if (min > best) {
        best = min;
        hourColor = color ?? 'var(--text-muted)';
      }
    }
    return { hourColor, dots: dots.slice(0, 4) };
  }

  updateEntry(id: string, changes: Partial<TimeEntry>): void {
    this.store.updateEntry(id, changes);
  }

  timeInputValue(iso: string): string {
    const d = new Date(iso);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  updateEntryTime(entry: TimeEntry, field: 'start' | 'end', hhmm: string): void {
    const [h, m] = hhmm.split(':').map(Number);
    const base = new Date(entry[field]);
    base.setHours(h, m, 0, 0);
    const newIso = base.toISOString();
    const start = field === 'start' ? newIso : entry.start;
    const end = field === 'end' ? newIso : entry.end;
    const durationMinutes = Math.max(0, Math.round((new Date(end).getTime() - new Date(start).getTime()) / 60000));
    this.store.updateEntry(entry.id, { [field]: newIso, durationMinutes } as Partial<TimeEntry>);
  }

  canAddManual(): boolean {
    return !!(this.newProjectId && this.newStart && this.newEnd);
  }

  addManualEntry(dateKey: string): void {
    const [sh, sm] = this.newStart.split(':').map(Number);
    const [eh, em] = this.newEnd.split(':').map(Number);
    const [y, mo, d] = dateKey.split('-').map(Number);
    const start = new Date(y, mo - 1, d, sh, sm);
    const end = new Date(y, mo - 1, d, eh, em);
    const durationMinutes = Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000));
    this.store.addEntry({
      projectId: this.newProjectId,
      date: dateKey,
      start: start.toISOString(),
      end: end.toISOString(),
      durationMinutes,
    });
    this.newStart = '';
    this.newEnd = '';
  }
}

function startOfMonth(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), 1);
}

function isoWeek(d: Date): number {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  return Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
}
