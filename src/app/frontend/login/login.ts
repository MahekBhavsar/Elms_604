import { Component } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, CommonModule],
  templateUrl: './login.html'
})
export class Login {
  loginForm = { email: '', password: '' };
  rememberMe = false;
  errorMsg = '';
  loading = false;
  loadingMsg = 'Connecting...';
  warmupDone = false;

  constructor(private http: HttpClient, private router: Router) {}

  ngOnInit() {
    const saved = localStorage.getItem('remembered_user');
    if (saved) {
      try {
        const { email, password } = JSON.parse(saved);
        this.loginForm.email = email;
        this.loginForm.password = password;
        this.rememberMe = true;
      } catch {}
    }
    // Prime the Atlas connection in background so login is faster
    this.http.get('/api/warmup').subscribe({ next: () => this.warmupDone = true, error: () => {} });
  }

  onLogin(retryCount = 0) {
    if (this.loading) return;
    this.loading = true;
    this.errorMsg = '';
    this.loadingMsg = retryCount > 0 ? `Retrying... (${retryCount})` : 'Connecting...';

    this.http.post('/api/login', this.loginForm).subscribe({
      next: (res: any) => {
        this.loadingMsg = 'Success!';
        sessionStorage.setItem('user', JSON.stringify(res));

        if (this.rememberMe) {
          localStorage.setItem('remembered_user', JSON.stringify(this.loginForm));
        } else {
          localStorage.removeItem('remembered_user');
        }

        if (res.role?.includes('Admin')) {
          this.router.navigate(['/admin-dashboard']);
        } else {
          this.router.navigate(['/staff-dashboard']);
        }
      },
      error: (err) => {
        const status = err?.status;
        // Auto-retry once on 504 (Vercel cold start timeout)
        if ((status === 504 || status === 0) && retryCount < 2) {
          this.loadingMsg = `Server warming up, retrying...`;
          setTimeout(() => {
            this.loading = false;
            this.onLogin(retryCount + 1);
          }, 2000);
          return;
        }
        this.loading = false;
        const raw = err?.error?.error || err?.error?.message || err?.message || err?.statusText;
        this.errorMsg = typeof raw === 'string' ? raw : 'Connection failed. Please check your credentials and try again.';
      }
    });
  }
}
