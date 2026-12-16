import { Component, OnInit, ChangeDetectorRef, ViewChild, ElementRef, AfterViewInit, Inject, PLATFORM_ID, NgZone, OnDestroy } from '@angular/core';
import { isPlatformBrowser, CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { AdminSidebar } from '../admin-sidebar/admin-sidebar';
import { Chart, registerables } from 'chart.js';
import { of } from 'rxjs';
import { catchError, timeout } from 'rxjs/operators';
import { LanguageService } from '../../../../shared/language.service';

Chart.register(...registerables);

@Component({
  selector: 'app-admin-dashbored',
  standalone: true,
  imports: [CommonModule, AdminSidebar],
  templateUrl: './admin-dashbored.html',
  styleUrl: './admin-dashbored.css'
})
export class AdminDashbored implements OnInit, AfterViewInit, OnDestroy {
  user: any = null;
  activeSession: any = null;
  quotaCards: any[] = [];
  private pollInterval: any;
  
  stats = {
    totalLeaves: 0,
    pendingLeaves: 0,
    hodApprovedLeaves: 0,
    finalApprovedLeaves: 0,
    rejectedLeaves: 0
  };

  staffStats = {
    totalStaff: 0,
    departments: {} as Record<string, number>
  };

  dataReady = false;
  private viewReady = false;

  @ViewChild('leaveChart') leaveChartRef!: ElementRef;
  @ViewChild('staffChart') staffChartRef!: ElementRef;

  leaveChart: any;
  staffChart: any;

  constructor(
    private router: Router,
    private http: HttpClient,
    private cdr: ChangeDetectorRef,
    private ngZone: NgZone,
    public langService: LanguageService,
    @Inject(PLATFORM_ID) private platformId: Object
  ) { }

  t(key: string): string {
    return this.langService.translate(key);
  }

  ngOnInit() {
    if (isPlatformBrowser(this.platformId)) {
      const savedUser = sessionStorage.getItem('user');
      if (savedUser) {
        this.user = JSON.parse(savedUser);
        this.fetchDashboardData();
        // Start polling for real-time admin notifications
        this.pollInterval = setInterval(() => this.fetchDashboardData(true), 120000); // 2 mins
        this.requestNotificationPermission();
      }
    }
  }

  fetchDashboardData(isPoll = false) {
    if (!isPoll) this.dataReady = false;

    this.http.get<any>(`/api/dashboard/${this.user.empCode}`).pipe(
      timeout(15000),
      catchError(() => of(null))
    ).subscribe({
      next: (res) => {
        if (!res) {
          this.dataReady = true;
          this.cdr.detectChanges();
          return;
        }
        try {
          this.activeSession = res.session;
          const sessionName = res.session?.sessionName || 'Not Set';
          if (isPlatformBrowser(this.platformId)) {
            sessionStorage.setItem('activeSessionName', sessionName);
          }

          // Stats from all leaves (no date filter needed — session already scoped server-side)
          this.calculateSystemStats(res.leaves, res.staff, new Date(0), new Date('2099-01-01'));

          // Build quota cards from server-computed balances
          this.quotaCards = Object.entries(res.balances || {}).map(([name, b]: [string, any]) => ({
            name,
            limit: b.limit,
            remaining: b.balance,
            percent: b.limit > 0 ? (b.used / b.limit) * 100 : 0,
            isIncrementing: false,
            isCarryForward: b.can_carry_forward,
            carryForward: 0,
            used: b.used
          }));

          this.dataReady = true;
          this.cdr.detectChanges();
          this.tryRenderCharts();
          this.checkActionableLeaves(res.leaves);
        } catch (e) {
          console.error('Dashboard calculation error:', e);
          this.dataReady = true;
          this.cdr.detectChanges();
        }
      },
      error: (err) => {
        console.error('Dashboard API error:', err);
        this.dataReady = true;
        this.cdr.detectChanges();
      }
    });
  }

  calculateSystemStats(leaves: any[], staff: any[], start: Date, end: Date) {
    this.staffStats.totalStaff = staff.length;
    const depts: Record<string, number> = {};
    staff.forEach(s => {
      const d = s.department || s.dept_code || 'Others';
      depts[d] = (depts[d] || 0) + 1;
    });
    this.staffStats.departments = depts;

    const sessionLeaves = leaves.filter(l => {
      const d = new Date(l.From || l.From_Date);
      return d >= start && d <= end;
    });

    this.stats = {
      totalLeaves: sessionLeaves.length,
      pendingLeaves: sessionLeaves.filter(l => l.Status === 'Pending').length,
      hodApprovedLeaves: sessionLeaves.filter(l => l.Status === 'HOD Approved').length,
      finalApprovedLeaves: sessionLeaves.filter(l => l.Status === 'Approved' || l.Status === 'Final Approved').length,
      rejectedLeaves: sessionLeaves.filter(l => l.Status === 'Rejected').length
    };
  }

  getLeaveTypeName(l: any) { 
    const n = l['Type of Leave'] || l.Type_of_Leave || l.leave_name || l.Type || '';
    return n.toString().trim().toUpperCase(); 
  }
  getDays(l: any) { return Number(l['Total Days'] || l.Total_Days || 0); }
  isApproved(s: string) { return ['approved', 'final approved', 'hod approved'].includes(s?.toLowerCase().trim()); }

  private tryRenderCharts() {
    if (!isPlatformBrowser(this.platformId) || !this.dataReady || !this.viewReady) return;
    this.ngZone.runOutsideAngular(() => {
      setTimeout(() => {
        if (this.leaveChartRef) this.renderLeaveChart();
        if (this.staffChartRef) this.renderStaffChart();
      }, 100);
    });
  }

  renderLeaveChart() {
    if (this.leaveChart) this.leaveChart.destroy();
    const ctx = this.leaveChartRef.nativeElement.getContext('2d');
    this.leaveChart = new Chart(ctx, {
      type: 'pie',
      data: {
        labels: [this.t('PENDING'), this.t('HOD_APP'), this.t('APPROVED'), this.t('REJECTED')],
        datasets: [{
          data: [this.stats.pendingLeaves, this.stats.hodApprovedLeaves, this.stats.finalApprovedLeaves, this.stats.rejectedLeaves],
          backgroundColor: ['#ffc107', '#17a2b8', '#198754', '#dc3545'],
          borderWidth: 2, borderColor: '#ffffff'
        }]
      },
      options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }
    });
  }

  renderStaffChart() {
    if (this.staffChart) this.staffChart.destroy();
    const ctx = this.staffChartRef.nativeElement.getContext('2d');
    this.staffChart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels: Object.keys(this.staffStats.departments),
        datasets: [{ label: this.t('STAFF_COUNT'), data: Object.values(this.staffStats.departments), backgroundColor: '#0d6efd', borderRadius: 8 }]
      },
      options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } } }
    });
  }

  ngAfterViewInit() { this.viewReady = true; this.tryRenderCharts(); }
  ngOnDestroy() { 
    if (this.leaveChart) this.leaveChart.destroy(); 
    if (this.staffChart) this.staffChart.destroy(); 
    if (this.pollInterval) clearInterval(this.pollInterval);
  }

  // --- ADMIN NOTIFICATION LOGIC ---
  private requestNotificationPermission() {
    if (isPlatformBrowser(this.platformId) && 'Notification' in window) {
      if (Notification.permission === 'default') Notification.requestPermission();
    }
  }

  private checkActionableLeaves(leaves: any[]) {
    if (!isPlatformBrowser(this.platformId)) return;

    const storageKey = `elms_admin_notified_${this.user.empCode}`;
    const previousKnownIdsStr = localStorage.getItem(storageKey);
    const previousKnown: Record<string, string> = previousKnownIdsStr ? JSON.parse(previousKnownIdsStr) : {};
    
    let currentKnown: Record<string, string> = {};
    
    leaves.forEach(l => {
      const id = l._id;
      const status = l.Status;
      currentKnown[id] = status;

      // Notify if it's a NEW Pending or NEW HOD Approved that we haven't seen in this state yet
      if (['Pending', 'HOD Approved'].includes(status) && previousKnown[id] !== status) {
        this.triggerAdminNotification(l);
      }
    });

    localStorage.setItem(storageKey, JSON.stringify(currentKnown));
  }

  private triggerAdminNotification(l: any) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;

    const title = l.Status === 'Pending' ? '🆕 New Leave Application' : '✅ HOD Approved Leave';
    const body = `${l.Name} (${l.Emp_CODE || l.Employee_Code || 'N/A'}) applied for ${this.getLeaveTypeName(l)} | Status: ${l.Status}`;
    
    new Notification(title, { body, icon: 'assets/favicon.ico' });
  }
}
