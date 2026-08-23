// ============================================
// ADVANCED ANALYTICS DASHBOARD
// ============================================

// Open Advanced Analytics Modal
async function openAdvancedAnalytics() {
    const modal = document.getElementById('advancedAnalyticsModal');
    const content = document.getElementById('advancedAnalyticsContent');
    
    modal.style.display = 'block';
    document.body.classList.add('modal-open');
    content.innerHTML = '<div class="spinner"></div>';
    
    enableModalScrolling(modal);
    
    try {
        // Fetch analytics data from dedicated endpoint
        const analyticsData = await TeacherAPI.getAnalytics();
        const stats = await TeacherAPI.getDashboardStats();
        
        // Use backend-calculated analytics or fallback to frontend calculation
        const analytics = analyticsData || {
            totalSessions: 0,
            totalStudents: 0,
            averageAttendance: 0,
            trends: [],
            subjectComparison: [],
            lowAttendanceStudents: [],
            weeklyTrend: [],
            monthlyTrend: []
        };
        
        // Render analytics dashboard
        renderAdvancedAnalytics(analytics, stats);
        
    } catch (error) {
        console.error('Error loading analytics:', error);
        content.innerHTML = `
            <div style="text-align: center; padding: 2rem; color: #ef4444;">
                <p>❌ Failed to load analytics</p>
                <p style="color: #6b7280;">${error.message || 'Please try again later'}</p>
                <button class="btn btn-primary" onclick="closeAdvancedAnalytics()" style="margin-top: 1rem;">Close</button>
            </div>
        `;
    }
}

// Calculate advanced analytics
function calculateAdvancedAnalytics(sessions) {
    if (!sessions || sessions.length === 0) {
        return {
            totalSessions: 0,
            totalStudents: 0,
            averageAttendance: 0,
            trends: [],
            subjectComparison: [],
            lowAttendanceStudents: [],
            weeklyTrend: [],
            monthlyTrend: []
        };
    }
    
    // Calculate trends
    const trends = sessions.map(s => ({
        date: s.session_date,
        attendance: s.total_students > 0 ? ((s.present_count / s.total_students) * 100) : 0,
        subject: s.subject
    })).sort((a, b) => new Date(a.date) - new Date(b.date));
    
    // Subject comparison
    const subjectMap = {};
    sessions.forEach(s => {
        if (!subjectMap[s.subject]) {
            subjectMap[s.subject] = { total: 0, present: 0, sessions: 0 };
        }
        subjectMap[s.subject].total += s.total_students;
        subjectMap[s.subject].present += s.present_count;
        subjectMap[s.subject].sessions += 1;
    });
    
    const subjectComparison = Object.keys(subjectMap).map(subject => ({
        subject,
        attendance: subjectMap[subject].total > 0 
            ? ((subjectMap[subject].present / subjectMap[subject].total) * 100).toFixed(1)
            : 0,
        sessions: subjectMap[subject].sessions
    }));
    
    // Weekly trend (last 4 weeks)
    const weeklyTrend = calculateWeeklyTrend(sessions);
    
    // Monthly trend
    const monthlyTrend = calculateMonthlyTrend(sessions);
    
    // Average attendance
    const totalAttendance = sessions.reduce((sum, s) => {
        return sum + (s.total_students > 0 ? (s.present_count / s.total_students) * 100 : 0);
    }, 0);
    const averageAttendance = sessions.length > 0 ? (totalAttendance / sessions.length).toFixed(1) : 0;
    
    return {
        totalSessions: sessions.length,
        totalStudents: sessions[0]?.total_students || 0,
        averageAttendance,
        trends,
        subjectComparison,
        weeklyTrend,
        monthlyTrend
    };
}

// Calculate weekly trend
function calculateWeeklyTrend(sessions) {
    const weeks = {};
    sessions.forEach(s => {
        const date = new Date(s.session_date);
        const weekKey = `${date.getFullYear()}-W${getWeekNumber(date)}`;
        if (!weeks[weekKey]) {
            weeks[weekKey] = { total: 0, present: 0 };
        }
        weeks[weekKey].total += s.total_students;
        weeks[weekKey].present += s.present_count;
    });
    
    return Object.keys(weeks).sort().slice(-4).map(week => ({
        week,
        attendance: weeks[week].total > 0 
            ? ((weeks[week].present / weeks[week].total) * 100).toFixed(1)
            : 0
    }));
}

// Calculate monthly trend
function calculateMonthlyTrend(sessions) {
    const months = {};
    sessions.forEach(s => {
        const date = new Date(s.session_date);
        const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        if (!months[monthKey]) {
            months[monthKey] = { total: 0, present: 0 };
        }
        months[monthKey].total += s.total_students;
        months[monthKey].present += s.present_count;
    });
    
    return Object.keys(months).sort().map(month => ({
        month,
        attendance: months[month].total > 0 
            ? ((months[month].present / months[month].total) * 100).toFixed(1)
            : 0
    }));
}

// Get week number
function getWeekNumber(date) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

// Render Advanced Analytics Dashboard
function renderAdvancedAnalytics(analytics, stats) {
    const content = document.getElementById('advancedAnalyticsContent');
    const isMobile = window.innerWidth <= 768;
    
    let html = `
        <div style="display: grid; gap: 1.5rem;">
            <!-- Summary Cards -->
            <div style="display: grid; grid-template-columns: ${isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)'}; gap: 1rem;">
                <div style="background: var(--bg-card); padding: 1.5rem; border-radius: 8px; border: 1px solid var(--border-primary);">
                    <div style="font-size: 2rem; font-weight: bold; color: var(--primary-color);">${analytics.totalSessions}</div>
                    <div style="color: var(--text-secondary); margin-top: 0.5rem;">Total Sessions</div>
                </div>
                <div style="background: var(--bg-card); padding: 1.5rem; border-radius: 8px; border: 1px solid var(--border-primary);">
                    <div style="font-size: 2rem; font-weight: bold; color: var(--success-color);">${analytics.averageAttendance}%</div>
                    <div style="color: var(--text-secondary); margin-top: 0.5rem;">Avg Attendance</div>
                </div>
                <div style="background: var(--bg-card); padding: 1.5rem; border-radius: 8px; border: 1px solid var(--border-primary);">
                    <div style="font-size: 2rem; font-weight: bold; color: var(--primary-color);">${analytics.subjectComparison.length}</div>
                    <div style="color: var(--text-secondary); margin-top: 0.5rem;">Subjects</div>
                </div>
                <div style="background: var(--bg-card); padding: 1.5rem; border-radius: 8px; border: 1px solid var(--border-primary);">
                    <div style="font-size: 2rem; font-weight: bold; color: var(--warning-color);">${stats?.active_sessions || 0}</div>
                    <div style="color: var(--text-secondary); margin-top: 0.5rem;">Active Sessions</div>
                </div>
            </div>
            
            <!-- Charts Row -->
            <div style="display: grid; grid-template-columns: ${isMobile ? '1fr' : '1fr 1fr'}; gap: 1.5rem;">
                <!-- Attendance Trends -->
                <div style="background: var(--bg-card); padding: 1.5rem; border-radius: 8px; border: 1px solid var(--border-primary);">
                    <h3 style="margin-top: 0; color: var(--text-primary);">📈 Attendance Trends</h3>
                    <div style="position: relative; height: 300px;">
                        <canvas id="attendanceTrendsChart"></canvas>
                    </div>
                </div>
                
                <!-- Subject Comparison -->
                <div style="background: var(--bg-card); padding: 1.5rem; border-radius: 8px; border: 1px solid var(--border-primary);">
                    <h3 style="margin-top: 0; color: var(--text-primary);">📊 Subject Comparison</h3>
                    <div style="position: relative; height: 300px;">
                        <canvas id="subjectComparisonChart"></canvas>
                    </div>
                </div>
            </div>
            
            <!-- Weekly & Monthly Trends -->
            <div style="display: grid; grid-template-columns: ${isMobile ? '1fr' : '1fr 1fr'}; gap: 1.5rem;">
                <div style="background: var(--bg-card); padding: 1.5rem; border-radius: 8px; border: 1px solid var(--border-primary);">
                    <h3 style="margin-top: 0; color: var(--text-primary);">📅 Weekly Trend</h3>
                    <div style="position: relative; height: 250px;">
                        <canvas id="weeklyTrendChart"></canvas>
                    </div>
                </div>
                
                <div style="background: var(--bg-card); padding: 1.5rem; border-radius: 8px; border: 1px solid var(--border-primary);">
                    <h3 style="margin-top: 0; color: var(--text-primary);">📆 Monthly Trend</h3>
                    <div style="position: relative; height: 250px;">
                        <canvas id="monthlyTrendChart"></canvas>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    content.innerHTML = html;
    
    // Create charts
    setTimeout(() => {
        createAnalyticsCharts(analytics);
    }, 100);
}

// Create analytics charts
function createAnalyticsCharts(analytics) {
    const textColor = getComputedStyle(document.documentElement).getPropertyValue('--text-primary');
    
    // Attendance Trends Chart
    const trendsCtx = document.getElementById('attendanceTrendsChart');
    if (trendsCtx && analytics.trends.length > 0) {
        new Chart(trendsCtx, {
            type: 'line',
            data: {
                labels: analytics.trends.map(t => new Date(t.date).toLocaleDateString()),
                datasets: [{
                    label: 'Attendance %',
                    data: analytics.trends.map(t => t.attendance),
                    borderColor: '#B8A8D9',
                    backgroundColor: 'rgba(184, 168, 217, 0.1)',
                    tension: 0.4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        max: 100,
                        ticks: { color: textColor }
                    },
                    x: { ticks: { color: textColor } }
                }
            }
        });
    }
    
    // Subject Comparison Chart
    const subjectCtx = document.getElementById('subjectComparisonChart');
    if (subjectCtx && analytics.subjectComparison.length > 0) {
        new Chart(subjectCtx, {
            type: 'bar',
            data: {
                labels: analytics.subjectComparison.map(s => s.subject),
                datasets: [{
                    label: 'Attendance %',
                    data: analytics.subjectComparison.map(s => s.attendance),
                    backgroundColor: '#B8A8D9',
                    borderColor: '#6B5B8A'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false }
                },
                scales: {
                    y: {
                        beginAtZero: true,
                        max: 100,
                        ticks: { color: textColor }
                    },
                    x: { ticks: { color: textColor } }
                }
            }
        });
    }
    
    // Weekly Trend Chart
    const weeklyCtx = document.getElementById('weeklyTrendChart');
    if (weeklyCtx && analytics.weeklyTrend.length > 0) {
        new Chart(weeklyCtx, {
            type: 'bar',
            data: {
                labels: analytics.weeklyTrend.map(w => `Week ${w.week.split('-W')[1]}`),
                datasets: [{
                    label: 'Attendance %',
                    data: analytics.weeklyTrend.map(w => w.attendance),
                    backgroundColor: '#10b981'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    y: { beginAtZero: true, max: 100, ticks: { color: textColor } },
                    x: { ticks: { color: textColor } }
                }
            }
        });
    }
    
    // Monthly Trend Chart
    const monthlyCtx = document.getElementById('monthlyTrendChart');
    if (monthlyCtx && analytics.monthlyTrend.length > 0) {
        new Chart(monthlyCtx, {
            type: 'line',
            data: {
                labels: analytics.monthlyTrend.map(m => m.month),
                datasets: [{
                    label: 'Attendance %',
                    data: analytics.monthlyTrend.map(m => m.attendance),
                    borderColor: '#f59e0b',
                    backgroundColor: 'rgba(245, 158, 11, 0.1)',
                    tension: 0.4
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: {
                    y: { beginAtZero: true, max: 100, ticks: { color: textColor } },
                    x: { ticks: { color: textColor } }
                }
            }
        });
    }
}

// Close Advanced Analytics
function closeAdvancedAnalytics() {
    const modal = document.getElementById('advancedAnalyticsModal');
    modal.style.display = 'none';
    document.body.classList.remove('modal-open');
}

// ============================================
// AUTOMATED REPORTS
// ============================================

// Open Reports Modal
async function openReports() {
    const modal = document.getElementById('reportsModal');
    const content = document.getElementById('reportsContent');
    
    modal.style.display = 'block';
    document.body.classList.add('modal-open');
    
    enableModalScrolling(modal);
    
    const isMobile = window.innerWidth <= 768;
    
    let html = `
        <div style="display: grid; gap: 1.5rem;">
            <div style="background: var(--bg-card); padding: 1.5rem; border-radius: 8px; border: 1px solid var(--border-primary);">
                <h3 style="margin-top: 0; color: var(--text-primary);">📄 Report Options</h3>
                
                <div style="display: grid; gap: 1rem; margin-top: 1rem;">
                    <div class="form-group">
                        <label style="color: var(--text-primary); font-weight: 500;">Report Type</label>
                        <select id="reportType" class="form-control" style="width: 100%; padding: 0.75rem; border: 1px solid var(--border-primary); border-radius: 6px; background: var(--bg-card); color: var(--text-primary);">
                            <option value="weekly">Weekly Report</option>
                            <option value="monthly">Monthly Report</option>
                            <option value="custom">Custom Date Range</option>
                            <option value="subject">Subject-wise Report</option>
                        </select>
                    </div>
                    
                    <div id="dateRangeContainer" style="display: none;">
                        <div class="form-group">
                            <label style="color: var(--text-primary); font-weight: 500;">Start Date</label>
                            <input type="date" id="startDate" class="form-control" style="width: 100%; padding: 0.75rem; border: 1px solid var(--border-primary); border-radius: 6px; background: var(--bg-card); color: var(--text-primary);">
                        </div>
                        <div class="form-group">
                            <label style="color: var(--text-primary); font-weight: 500;">End Date</label>
                            <input type="date" id="endDate" class="form-control" style="width: 100%; padding: 0.75rem; border: 1px solid var(--border-primary); border-radius: 6px; background: var(--bg-card); color: var(--text-primary);">
                        </div>
                    </div>
                    
                    <div id="subjectSelectContainer" style="display: none;">
                        <div class="form-group">
                            <label style="color: var(--text-primary); font-weight: 500;">Subject</label>
                            <select id="subjectSelect" class="form-control" style="width: 100%; padding: 0.75rem; border: 1px solid var(--border-primary); border-radius: 6px; background: var(--bg-card); color: var(--text-primary);">
                                <option value="">Loading subjects...</option>
                            </select>
                        </div>
                    </div>
                    
                    <div class="form-group">
                        <label style="color: var(--text-primary); font-weight: 500;">Format</label>
                        <select id="reportFormat" class="form-control" style="width: 100%; padding: 0.75rem; border: 1px solid var(--border-primary); border-radius: 6px; background: var(--bg-card); color: var(--text-primary);">
                            <option value="pdf">PDF</option>
                            <option value="excel">Excel (CSV)</option>
                            <option value="json">JSON</option>
                        </select>
                    </div>
                    
                    <button class="btn btn-primary" onclick="generateReport()" style="width: 100%; padding: 0.75rem; margin-top: 1rem;">
                        📥 Generate & Download Report
                    </button>
                </div>
            </div>
            
            <div style="background: var(--bg-card); padding: 1.5rem; border-radius: 8px; border: 1px solid var(--border-primary);">
                <h3 style="margin-top: 0; color: var(--text-primary);">ℹ️ Report Information</h3>
                <p style="color: var(--text-secondary); line-height: 1.6;">
                    Generate comprehensive attendance reports with detailed statistics, student-wise breakdown, and subject-wise analysis. 
                    Reports can be exported in PDF, Excel, or JSON format for easy sharing and record-keeping.
                </p>
            </div>
        </div>
    `;
    
    content.innerHTML = html;
    
    // Load subjects for subject-wise report
    loadSubjectsForReport();
    
    // Show/hide date range and subject select based on report type
    document.getElementById('reportType').addEventListener('change', function() {
        const dateContainer = document.getElementById('dateRangeContainer');
        const subjectContainer = document.getElementById('subjectSelectContainer');
        
        if (this.value === 'custom') {
            dateContainer.style.display = 'block';
            subjectContainer.style.display = 'none';
        } else if (this.value === 'subject') {
            dateContainer.style.display = 'none';
            subjectContainer.style.display = 'block';
        } else {
            dateContainer.style.display = 'none';
            subjectContainer.style.display = 'none';
        }
    });
}

// Generate Report
async function generateReport() {
    const reportType = document.getElementById('reportType').value;
    const reportFormat = document.getElementById('reportFormat').value;
    const startDate = document.getElementById('startDate').value;
    const endDate = document.getElementById('endDate').value;
    
    try {
        showAlert('reportsContent', 'Generating report...', 'info');
        
        // Build report parameters
        const params = {
            type: reportType,
            format: reportFormat
        };
        
        if (reportType === 'custom' && startDate && endDate) {
            params.start_date = startDate;
            params.end_date = endDate;
        }
        
        if (reportType === 'subject') {
            const subjectSelect = document.getElementById('subjectSelect');
            if (subjectSelect && subjectSelect.value) {
                params.subject = subjectSelect.value;
            }
        }
        
        // Use dedicated report generation endpoint
        if (reportFormat === 'csv') {
            // For CSV, the backend returns the file directly
            const queryString = new URLSearchParams(params).toString();
            const url = `${API_BASE_URL}/teacher/reports?${queryString}`;
            const token = getAuthToken();
            
            const response = await fetch(url, {
                method: 'GET',
                headers: {
                    'Authorization': `Bearer ${token}`
                }
            });
            
            if (!response.ok) {
                throw new Error('Failed to generate report');
            }
            
            const blob = await response.blob();
            const downloadUrl = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = downloadUrl;
            a.download = `attendance-report-${new Date().toISOString().split('T')[0]}.csv`;
            a.click();
            URL.revokeObjectURL(downloadUrl);
        } else {
            // For JSON, use the API endpoint
            const reportData = await TeacherAPI.generateReport(params);
            
            if (reportFormat === 'json') {
                downloadJSON(reportData, `attendance-report-${new Date().toISOString().split('T')[0]}.json`);
            } else {
                // PDF would require a library like jsPDF
                showAlert('reportsContent', 'PDF generation requires additional setup. Please use Excel or JSON format.', 'warning');
            }
        }
        
        showAlert('reportsContent', '✓ Report generated successfully!', 'success');
        
    } catch (error) {
        console.error('Error generating report:', error);
        showAlert('reportsContent', `❌ Error: ${error.message}`, 'danger');
    }
}

// Format report data
function formatReportData(stats, sessions, params) {
    return {
        generated_at: new Date().toISOString(),
        report_type: params.type,
        period: params.start_date && params.end_date 
            ? `${params.start_date} to ${params.end_date}`
            : params.type,
        summary: {
            total_sessions: sessions.length,
            active_sessions: stats.active_sessions || 0,
            total_students: sessions[0]?.total_students || 0
        },
        sessions: sessions.map(s => ({
            session_id: s.session_id,
            subject: s.subject,
            branch: s.branch,
            division: s.division,
            date: s.session_date,
            present: s.present_count,
            total: s.total_students,
            attendance_percentage: s.total_students > 0 
                ? ((s.present_count / s.total_students) * 100).toFixed(1)
                : 0
        }))
    };
}

// Download JSON
function downloadJSON(data, filename) {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}

// Download CSV
function downloadCSV(data, filename) {
    let csv = 'Session ID,Subject,Branch,Division,Date,Present,Total,Attendance %\n';
    data.sessions.forEach(s => {
        csv += `${s.session_id},${s.subject},${s.branch},${s.division || 'N/A'},${s.date},${s.present},${s.total},${s.attendance_percentage}%\n`;
    });
    
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
}

// Load subjects for report dropdown
async function loadSubjectsForReport() {
    try {
        const sessions = await TeacherAPI.getSessions();
        const subjects = [...new Set((sessions.sessions || []).map(s => s.subject))].sort();
        
        const subjectSelect = document.getElementById('subjectSelect');
        if (subjectSelect) {
            subjectSelect.innerHTML = '<option value="">All Subjects</option>';
            subjects.forEach(subject => {
                const option = document.createElement('option');
                option.value = subject;
                option.textContent = subject;
                subjectSelect.appendChild(option);
            });
        }
    } catch (error) {
        console.error('Error loading subjects:', error);
    }
}

// Close Reports
function closeReports() {
    const modal = document.getElementById('reportsModal');
    modal.style.display = 'none';
    document.body.classList.remove('modal-open');
}

