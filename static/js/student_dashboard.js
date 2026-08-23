// QR Scanner instance
let html5QrcodeScanner = null;

// Subject list for each semester (same as teacher dashboard)
const subjectsBySemester = {
    '1': [
        'Engineering Mathematics I',
        'Engineering Physics',
        'Engineering Chemistry',
        'Basic Electrical Engineering',
        'Programming in C'
    ],
    '2': [
        'Engineering Mathematics II',
        'Engineering Graphics',
        'Data Structures',
        'Digital Electronics',
        'Object Oriented Programming'
    ],
    '3': [
        'Engineering Mathematics III',
        'Database Management Systems',
        'Computer Organization',
        'Operating Systems',
        'Discrete Mathematics'
    ],
    '4': [
        'Engineering Mathematics IV',
        'Computer Networks',
        'Software Engineering',
        'Design and Analysis of Algorithms',
        'Microprocessors'
    ],
    '5': [
        'Theory of Computation',
        'Web Technologies',
        'Machine Learning',
        'Computer Graphics',
        'Artificial Intelligence'
    ],
    '6': [
        'Compiler Design',
        'Mobile Application Development',
        'Cloud Computing',
        'Information Security',
        'Data Mining'
    ],
    '7': [
        'Big Data Analytics',
        'Internet of Things',
        'Blockchain Technology',
        'Deep Learning',
        'DevOps'
    ],
    '8': [
        'Project Work',
        'Cyber Security',
        'Natural Language Processing',
        'Advanced Database Systems',
        'Entrepreneurship'
    ]
};

// Check authentication on page load
document.addEventListener('DOMContentLoaded', async () => {
    console.log('Dashboard page loading...');
    
    // Check authentication
    if (!isAuthenticated()) {
        console.log('Not authenticated, redirecting to home');
        alert('You must be logged in to access the student dashboard.');
        window.location.href = '/';
        return;
    }
    
    // Check user type
    const userType = getUserType();
    if (userType !== 'student') {
        console.error('Invalid user type for student dashboard:', userType);
        alert('You must be logged in as a student to access this page. Please login as a student.');
        clearAuthData();
        window.location.href = '/';
        return;
    }

    // Show cached profile immediately after login/registration
    // This ensures all registration details are displayed instantly
    const cachedProfile = getUserData();
    if (cachedProfile) {
        console.log('Loading cached profile data:', cachedProfile);
        // Always update profile with cached data first to ensure something is displayed
        updateProfile(cachedProfile);
    } else {
        console.warn('No cached profile data found on page load');
        // If no cached data, show loading state
        showLoadingState();
    }

    // Load fresh data from API to ensure all details are up-to-date
    // This fetches all student details including registration information
    // If API fails, cached data will remain displayed
    try {
        await loadDashboard();
    } catch (error) {
        console.error('Critical error loading dashboard:', error);
        // Ensure we still have data displayed
        const fallbackProfile = getUserData();
        if (fallbackProfile) {
            console.log('Using fallback cached data after error');
            updateProfile(fallbackProfile);
        }
    }
    
    // Show scanner instructions
    showScannerInstructions();
});

// Show loading state when no data is available
function showLoadingState() {
    const profileFields = ['profileFullName', 'profileStudentId', 'profileEmail', 'profileBranch', 'profileSemester', 'profileDivision', 'profileYear', 'profilePhone'];
    profileFields.forEach(fieldId => {
        const element = document.getElementById(fieldId);
        if (element) {
            element.textContent = 'Loading...';
        }
    });
}

// Load all dashboard data
async function loadDashboard() {
    let profileData = null;
    const token = getAuthToken();
    
    if (!token) {
        console.error('No authentication token found');
        const cachedProfile = getUserData();
        if (cachedProfile) {
            updateProfile(cachedProfile);
        }
        return;
    }
    
    try {
        console.log('Fetching dashboard data from API...');
        const stats = await StudentAPI.getDashboardStats();
        
        if (!stats) {
            console.error('No response from dashboard/stats API');
            throw new Error('No response from API');
        }
        
        if (!stats.profile) {
            console.error('Invalid dashboard data received - no profile field:', stats);
            // Fallback to profile endpoint
            throw new Error('Dashboard stats incomplete - missing profile');
        }
        
        console.log('Dashboard data received successfully:', {
            hasProfile: !!stats.profile,
            studentId: stats.profile?.student_id,
            fullName: stats.profile?.full_name
        });
        
        profileData = stats.profile;
        
        // Update profile information with all registration details
        // This ensures all fields entered during registration are displayed
        updateProfile(stats.profile);
        
        // Save updated profile to cache for faster loading next time
        // This ensures data persists across page reloads
        if (stats.profile) {
            console.log('Saving profile data to cache');
            saveAuthData(token, getUserType(), stats.profile);
        }
        
        // Update statistics
        if (stats.attendance) {
            updateStatistics(stats.attendance, stats.profile);
        }
        
        // Update subject-wise attendance
        if (stats.subject_wise_attendance) {
            updateSubjectAttendance(stats.subject_wise_attendance);
        }
        
        // Update quick overview
        updateQuickOverview(stats, stats.subject_wise_attendance);
        
        console.log('Dashboard loaded successfully');
        
    } catch (error) {
        console.error('Error loading dashboard stats:', error);
        console.error('Error details:', {
            message: error.message,
            stack: error.stack
        });
        
        // Fallback: Try to get profile directly
        try {
            console.log('Attempting to fetch profile directly from /student/profile...');
            const profileResponse = await StudentAPI.getProfile();
            
            if (profileResponse && profileResponse.student) {
                console.log('Profile data received from profile endpoint:', {
                    studentId: profileResponse.student.student_id,
                    fullName: profileResponse.student.full_name
                });
                
                profileData = profileResponse.student;
                updateProfile(profileResponse.student);
                
                // Save to cache - CRITICAL for page reloads
                console.log('Saving profile data to cache from profile endpoint');
                saveAuthData(token, getUserType(), profileResponse.student);
                
                // Update quick overview with available data
                if (profileResponse.student) {
                    updateQuickOverview(null, null);
                }
                
                console.log('Profile loaded successfully from fallback endpoint');
            } else {
                console.error('Profile endpoint returned invalid data:', profileResponse);
                throw new Error('Profile endpoint returned invalid data');
            }
        } catch (profileError) {
            console.error('Error fetching profile:', profileError);
            console.error('Profile error details:', {
                message: profileError.message,
                stack: profileError.stack
            });
            
            // Last resort: Use cached data if available
            const cachedProfile = getUserData();
            if (cachedProfile) {
                console.log('Using cached profile data as final fallback');
                console.log('Cached data:', {
                    studentId: cachedProfile.student_id,
                    fullName: cachedProfile.full_name
                });
                updateProfile(cachedProfile);
            } else {
                console.error('No cached data available and all API calls failed');
                console.error('Available localStorage keys:', Object.keys(localStorage));
                showAlert('scannerAlert', 'Failed to load student details. Please try logging in again.', 'danger');
            }
        }
    }
}

// Update profile information
function updateProfile(profile) {
    if (!profile) {
        console.error('Profile data is missing');
        // Try to get from cache as last resort
        const cachedProfile = getUserData();
        if (cachedProfile) {
            console.log('Using cached profile as fallback');
            profile = cachedProfile;
        } else {
            console.error('No profile data available');
            return;
        }
    }
    
    // Validate essential fields
    if (!profile.student_id && !profile.teacher_id) {
        console.error('Profile missing ID field:', profile);
        return;
    }
    
    console.log('Updating profile with data:', {
        studentId: profile.student_id,
        fullName: profile.full_name,
        email: profile.email
    });
    
    // Update navbar - ensure name is always displayed
    const fullName = profile.full_name || 'Student';
    const nameElement = document.getElementById('studentName');
    const welcomeElement = document.getElementById('welcomeName');
    if (nameElement) {
        nameElement.textContent = fullName;
        console.log('Updated navbar name:', fullName);
    }
    if (welcomeElement) {
        welcomeElement.textContent = fullName;
        console.log('Updated welcome name:', fullName);
    }
    
    // Update profile section - ensure all registration fields are displayed
    // Use safe defaults for all fields
    const profileFields = {
        'profileFullName': profile.full_name || 'Not available',
        'profileStudentId': profile.student_id || 'Not available',
        'profileEmail': profile.email || 'Not available',
        'profileBranch': profile.branch || 'Not available',
        'profileSemester': profile.semester !== undefined && profile.semester !== null ? profile.semester : 'Not available',
        'profileDivision': profile.division || 'Not available',
        'profileYear': profile.year !== undefined && profile.year !== null ? profile.year : 'Not available',
        'profilePhone': profile.phone || 'Not available'
    };
    
    // Update each profile field
    let fieldsUpdated = 0;
    Object.keys(profileFields).forEach(fieldId => {
        const element = document.getElementById(fieldId);
        if (element) {
            element.textContent = profileFields[fieldId];
            fieldsUpdated++;
        } else {
            console.warn(`Element not found for field: ${fieldId}`);
        }
    });
    console.log(`Updated ${fieldsUpdated} profile fields`);
    
    // Update fee details with safe defaults
    const totalFee = parseFloat(profile.total_fee) || 0;
    const paidFee = parseFloat(profile.paid_fee) || 0;
    const remaining = Math.max(0, totalFee - paidFee);
    
    const totalFeeElement = document.getElementById('totalFee');
    const paidFeeElement = document.getElementById('paidFee');
    const remainingFeeElement = document.getElementById('remainingFee');
    
    if (totalFeeElement) totalFeeElement.textContent = `₹${totalFee.toLocaleString('en-IN')}`;
    if (paidFeeElement) paidFeeElement.textContent = `₹${paidFee.toLocaleString('en-IN')}`;
    if (remainingFeeElement) remainingFeeElement.textContent = `₹${remaining.toLocaleString('en-IN')}`;
    
    // Update fee status badge
    const feeStatusElement = document.getElementById('feeStatus');
    if (feeStatusElement) {
        const feeStatus = profile.fee_status || 'Pending';
        let badgeClass = 'badge-warning';
        if (feeStatus === 'Paid') badgeClass = 'badge-success';
        else if (feeStatus === 'Partial') badgeClass = 'badge-warning';
        else badgeClass = 'badge-danger';
        
        feeStatusElement.innerHTML = `<span class="badge ${badgeClass}">${feeStatus}</span>`;
    }
    
    // Update backlogs and CGPA with safe defaults
    const backlogsElement = document.getElementById('backlogs');
    const cgpaElement = document.getElementById('cgpa');
    
    if (backlogsElement) {
        const backlogs = parseInt(profile.backlogs) || 0;
        backlogsElement.textContent = backlogs;
    }
    if (cgpaElement) {
        const cgpa = parseFloat(profile.cgpa) || 0;
        cgpaElement.textContent = cgpa.toFixed(2);
    }
    
    console.log('Profile update completed successfully');
}

// Update statistics
function updateStatistics(attendance, profile) {
    document.getElementById('attendancePercentage').textContent = `${attendance.percentage}%`;
    document.getElementById('totalSessions').textContent = attendance.total_sessions;
    
    // Update stat card color based on attendance percentage
    const attendanceCard = document.querySelector('.stat-card.success');
    if (attendance.percentage < 75) {
        attendanceCard.classList.remove('success');
        attendanceCard.classList.add('danger');
    }
}

// Update subject-wise attendance
function updateSubjectAttendance(subjectAttendance) {
    const container = document.getElementById('subjectAttendanceContainer');
    
    // Get current semester from profile
    const profile = getUserData();
    const currentSemester = profile?.semester ? String(profile.semester) : null;
    
    if (!currentSemester) {
        container.innerHTML = `
            <div style="text-align: center; padding: 2rem; color: var(--text-secondary); background: var(--bg-card); border-radius: 8px; border: 1px solid var(--border-primary);">
                <p style="margin: 0; font-size: 1rem;">Unable to determine current semester</p>
            </div>
        `;
        return;
    }
    
    // Get all subjects for current semester
    const semesterSubjects = subjectsBySemester[currentSemester] || [];
    
    if (semesterSubjects.length === 0) {
        container.innerHTML = `
            <div style="text-align: center; padding: 2rem; color: var(--text-secondary); background: var(--bg-card); border-radius: 8px; border: 1px solid var(--border-primary);">
                <p style="margin: 0; font-size: 1rem;">No subjects defined for Semester ${currentSemester}</p>
            </div>
        `;
        return;
    }
    
    // Create a map of attendance data by subject name
    const attendanceMap = {};
    if (subjectAttendance && subjectAttendance.length > 0) {
        subjectAttendance.forEach(subj => {
            attendanceMap[subj.subject] = subj;
        });
    }
    
    // Merge semester subjects with attendance data
    // Show all subjects for the semester, with 0% if no attendance data exists
    const allSubjects = semesterSubjects.map(subjectName => {
        const attendance = attendanceMap[subjectName];
        if (attendance) {
            return {
                subject: subjectName,
                total_sessions: attendance.total_sessions || 0,
                present: attendance.present || 0,
                percentage: parseFloat(attendance.percentage) || 0
            };
        } else {
            // No attendance data for this subject
            return {
                subject: subjectName,
                total_sessions: 0,
                present: 0,
                percentage: 0
            };
        }
    });
    
    const isMobile = window.innerWidth <= 768;
    
    let html = `
        <div style="margin-bottom: 1rem; color: var(--text-secondary); font-size: 0.875rem;">
            Showing attendance for <strong style="color: var(--text-primary);">Semester ${currentSemester}</strong>
        </div>
        <div style="overflow-x: auto; -webkit-overflow-scrolling: touch;">
            <table class="table" style="width: 100%; min-width: ${isMobile ? '100%' : '600px'};">
                <thead>
                    <tr>
                        <th style="text-align: left; padding: 1rem; background: var(--bg-secondary); color: var(--text-primary); font-weight: 600; border-bottom: 2px solid var(--border-primary);">#</th>
                        <th style="text-align: left; padding: 1rem; background: var(--bg-secondary); color: var(--text-primary); font-weight: 600; border-bottom: 2px solid var(--border-primary);">Subject</th>
                        <th style="text-align: center; padding: 1rem; background: var(--bg-secondary); color: var(--text-primary); font-weight: 600; border-bottom: 2px solid var(--border-primary);">Present</th>
                        <th style="text-align: center; padding: 1rem; background: var(--bg-secondary); color: var(--text-primary); font-weight: 600; border-bottom: 2px solid var(--border-primary);">Total Sessions</th>
                        <th style="text-align: center; padding: 1rem; background: var(--bg-secondary); color: var(--text-primary); font-weight: 600; border-bottom: 2px solid var(--border-primary);">Attendance %</th>
                        <th style="text-align: center; padding: 1rem; background: var(--bg-secondary); color: var(--text-primary); font-weight: 600; border-bottom: 2px solid var(--border-primary);">Status</th>
                    </tr>
                </thead>
                <tbody>
    `;
    
    // Sort by percentage (lowest first) to highlight subjects needing attention
    const sortedSubjects = [...allSubjects].sort((a, b) => a.percentage - b.percentage);
    
    sortedSubjects.forEach((subject, index) => {
        const percentage = parseFloat(subject.percentage) || 0;
        let badgeClass = 'badge-success';
        let statusText = 'Good';
        let rowStyle = '';
        
        if (percentage < 75) {
            badgeClass = 'badge-danger';
            statusText = 'Low';
            rowStyle = 'background-color: rgba(239, 68, 68, 0.05);';
        } else if (percentage < 85) {
            badgeClass = 'badge-warning';
            statusText = 'Warning';
            rowStyle = 'background-color: rgba(245, 158, 11, 0.05);';
        }
        
        if (subject.total_sessions === 0) {
            badgeClass = 'badge';
            statusText = 'No Data';
            rowStyle = 'background-color: rgba(107, 114, 128, 0.05);';
        }
        
        html += `
            <tr style="${rowStyle}">
                <td style="padding: 1rem; color: var(--text-primary); border-bottom: 1px solid var(--border-primary);">${index + 1}</td>
                <td style="padding: 1rem; color: var(--text-primary); font-weight: 500; border-bottom: 1px solid var(--border-primary);">${subject.subject}</td>
                <td style="padding: 1rem; text-align: center; color: var(--text-primary); border-bottom: 1px solid var(--border-primary);">
                    <strong>${subject.present}</strong>
                </td>
                <td style="padding: 1rem; text-align: center; color: var(--text-primary); border-bottom: 1px solid var(--border-primary);">
                    ${subject.total_sessions}
                </td>
                <td style="padding: 1rem; text-align: center; border-bottom: 1px solid var(--border-primary);">
                    <div style="display: flex; align-items: center; justify-content: center; gap: 0.5rem;">
                        <span class="badge ${badgeClass}" style="font-size: ${isMobile ? '0.75rem' : '0.875rem'};">
                            ${subject.total_sessions === 0 ? 'N/A' : percentage.toFixed(1) + '%'}
                        </span>
                        ${subject.total_sessions > 0 ? `
                            <div style="width: 60px; height: 6px; background: var(--bg-secondary); border-radius: 3px; overflow: hidden;">
                                <div style="height: 100%; width: ${Math.min(percentage, 100)}%; background: ${percentage >= 75 ? '#10b981' : percentage >= 50 ? '#f59e0b' : '#ef4444'}; transition: width 0.3s ease;"></div>
                            </div>
                        ` : ''}
                    </div>
                </td>
                <td style="padding: 1rem; text-align: center; border-bottom: 1px solid var(--border-primary);">
                    ${subject.total_sessions === 0 
                        ? '<span style="color: var(--text-secondary); font-size: 0.875rem;">📝 No sessions</span>' 
                        : percentage >= 75 
                            ? '<span style="color: #10b981; font-size: 0.875rem;">✅ Good</span>' 
                            : percentage >= 50 
                                ? '<span style="color: #f59e0b; font-size: 0.875rem;">⚠️ Warning</span>' 
                                : '<span style="color: #ef4444; font-size: 0.875rem;">❌ Low</span>'}
                </td>
            </tr>
        `;
    });
    
    html += `
                </tbody>
            </table>
        </div>
    `;
    
    container.innerHTML = html;
}

// Update Quick Overview & Alerts
function updateQuickOverview(stats, subjectAttendance) {
    const container = document.getElementById('quickOverviewContainer');
    const profile = getUserData();
    const currentSemester = profile?.semester ? String(profile.semester) : null;
    
    if (!container) return;
    
    const isMobile = window.innerWidth <= 768;
    const cardPadding = isMobile ? '1rem' : '1.5rem';
    
    // Calculate alerts (subjects with low attendance)
    const lowAttendanceSubjects = [];
    if (subjectAttendance && subjectAttendance.length > 0) {
        subjectAttendance.forEach(subj => {
            const percentage = parseFloat(subj.percentage) || 0;
            if (percentage > 0 && percentage < 75) {
                lowAttendanceSubjects.push({
                    subject: subj.subject,
                    percentage: percentage
                });
            }
        });
    }
    
    // Get overall attendance stats
    const overallAttendance = stats?.attendance?.percentage || 0;
    const totalSessions = stats?.attendance?.total_sessions || 0;
    const presentCount = stats?.attendance?.present || 0;
    
    // Get semester subjects count
    const semesterSubjects = currentSemester ? (subjectsBySemester[currentSemester] || []) : [];
    const totalSubjects = semesterSubjects.length;
    
    let html = `
        <div style="display: grid; gap: 1.5rem;">
            <!-- Quick Stats Grid -->
            <div style="display: grid; grid-template-columns: ${isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)'}; gap: 1rem;">
                <div style="background: var(--bg-secondary); padding: ${cardPadding}; border-radius: 8px; border: 1px solid var(--border-primary); text-align: center;">
                    <div style="font-size: ${isMobile ? '1.5rem' : '2rem'}; font-weight: bold; color: var(--primary-color); margin-bottom: 0.5rem;">
                        ${overallAttendance.toFixed(1)}%
                    </div>
                    <div style="color: var(--text-secondary); font-size: ${isMobile ? '0.75rem' : '0.875rem'};">Overall Attendance</div>
                </div>
                <div style="background: var(--bg-secondary); padding: ${cardPadding}; border-radius: 8px; border: 1px solid var(--border-primary); text-align: center;">
                    <div style="font-size: ${isMobile ? '1.5rem' : '2rem'}; font-weight: bold; color: var(--success-color); margin-bottom: 0.5rem;">
                        ${presentCount}
                    </div>
                    <div style="color: var(--text-secondary); font-size: ${isMobile ? '0.75rem' : '0.875rem'};">Present Sessions</div>
                </div>
                <div style="background: var(--bg-secondary); padding: ${cardPadding}; border-radius: 8px; border: 1px solid var(--border-primary); text-align: center;">
                    <div style="font-size: ${isMobile ? '1.5rem' : '2rem'}; font-weight: bold; color: var(--primary-color); margin-bottom: 0.5rem;">
                        ${totalSessions}
                    </div>
                    <div style="color: var(--text-secondary); font-size: ${isMobile ? '0.75rem' : '0.875rem'};">Total Sessions</div>
                </div>
                <div style="background: var(--bg-secondary); padding: ${cardPadding}; border-radius: 8px; border: 1px solid var(--border-primary); text-align: center;">
                    <div style="font-size: ${isMobile ? '1.5rem' : '2rem'}; font-weight: bold; color: var(--warning-color); margin-bottom: 0.5rem;">
                        ${totalSubjects}
                    </div>
                    <div style="color: var(--text-secondary); font-size: ${isMobile ? '0.75rem' : '0.875rem'};">Total Subjects</div>
                </div>
            </div>
            
            <!-- Attendance Alerts -->
            ${lowAttendanceSubjects.length > 0 ? `
                <div style="background: rgba(239, 68, 68, 0.1); border: 2px solid #ef4444; border-radius: 8px; padding: ${cardPadding};">
                    <div style="display: flex; align-items: center; gap: 0.5rem; margin-bottom: 1rem;">
                        <span style="font-size: 1.5rem;">⚠️</span>
                        <h3 style="margin: 0; color: #991b1b; font-size: ${isMobile ? '0.9375rem' : '1rem'};">
                            Low Attendance Alert
                        </h3>
                    </div>
                    <p style="margin: 0 0 1rem 0; color: #991b1b; font-size: ${isMobile ? '0.8125rem' : '0.875rem'};">
                        The following subjects have attendance below 75%. Please attend classes regularly to improve your attendance:
                    </p>
                    <div style="display: grid; gap: 0.5rem;">
                        ${lowAttendanceSubjects.map(subj => `
                            <div style="background: white; padding: 0.75rem; border-radius: 6px; border-left: 4px solid #ef4444; display: flex; justify-content: space-between; align-items: center;">
                                <span style="color: var(--text-primary); font-weight: 500; font-size: ${isMobile ? '0.8125rem' : '0.875rem'};">
                                    ${subj.subject}
                                </span>
                                <span class="badge badge-danger" style="font-size: ${isMobile ? '0.75rem' : '0.875rem'};">
                                    ${subj.percentage.toFixed(1)}%
                                </span>
                            </div>
                        `).join('')}
                    </div>
                </div>
            ` : `
                <div style="background: rgba(16, 185, 129, 0.1); border: 2px solid #10b981; border-radius: 8px; padding: ${cardPadding};">
                    <div style="display: flex; align-items: center; gap: 0.5rem;">
                        <span style="font-size: 1.5rem;">✅</span>
                        <div>
                            <h3 style="margin: 0; color: #065f46; font-size: ${isMobile ? '0.9375rem' : '1rem'};">
                                Great Job!
                            </h3>
                            <p style="margin: 0.5rem 0 0 0; color: #065f46; font-size: ${isMobile ? '0.8125rem' : '0.875rem'};">
                                All your subjects have good attendance. Keep it up!
                            </p>
                        </div>
                    </div>
                </div>
            `}
            
            <!-- Quick Tips -->
            <div style="background: var(--bg-card); border: 1px solid var(--border-primary); border-radius: 8px; padding: ${cardPadding};">
                <h3 style="margin-top: 0; color: var(--text-primary); font-size: ${isMobile ? '0.9375rem' : '1rem'}; margin-bottom: 1rem;">
                    💡 Quick Tips
                </h3>
                <div style="display: grid; gap: 0.75rem;">
                    <div style="display: flex; gap: 0.75rem; align-items: start;">
                        <span style="font-size: 1.2rem; flex-shrink: 0;">📱</span>
                        <div>
                            <strong style="color: var(--text-primary); font-size: ${isMobile ? '0.8125rem' : '0.875rem'};">Scan QR Code</strong>
                            <p style="margin: 0.25rem 0 0 0; color: var(--text-secondary); font-size: ${isMobile ? '0.75rem' : '0.8125rem'};">
                                Use the "Mark Attendance" section above to scan QR codes during class
                            </p>
                        </div>
                    </div>
                    <div style="display: flex; gap: 0.75rem; align-items: start;">
                        <span style="font-size: 1.2rem; flex-shrink: 0;">📊</span>
                        <div>
                            <strong style="color: var(--text-primary); font-size: ${isMobile ? '0.8125rem' : '0.875rem'};">Track Progress</strong>
                            <p style="margin: 0.25rem 0 0 0; color: var(--text-secondary); font-size: ${isMobile ? '0.75rem' : '0.8125rem'};">
                                Monitor your attendance percentage for each subject in the table above
                            </p>
                        </div>
                    </div>
                    <div style="display: flex; gap: 0.75rem; align-items: start;">
                        <span style="font-size: 1.2rem; flex-shrink: 0;">🎯</span>
                        <div>
                            <strong style="color: var(--text-primary); font-size: ${isMobile ? '0.8125rem' : '0.875rem'};">Target: 75%+</strong>
                            <p style="margin: 0.25rem 0 0 0; color: var(--text-secondary); font-size: ${isMobile ? '0.75rem' : '0.8125rem'};">
                                Maintain at least 75% attendance in all subjects to avoid any issues
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    `;
    
    container.innerHTML = html;
}

// Start QR code scanner with camera (mobile-friendly version)
async function startScanner() {
    try {
        // Check if HTML5 QR Code library is loaded
        if (typeof Html5Qrcode === 'undefined') {
            throw new Error('QR scanner library not loaded. Please refresh the page and try again.');
        }
        
        // Check if we're on mobile
        const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);
        
        // Always try mobile-friendly approach first
        showAlert('scannerAlert', '📷 Requesting camera access...', 'info');
        
        // Small delay to show message
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        // Hide scan button, show camera section
        document.getElementById('scanBtn').style.display = 'none';
        document.getElementById('cameraSection').style.display = 'block';
        document.getElementById('scannerAlert').innerHTML = '';
        
        // Initialize scanner
        html5QrcodeScanner = new Html5Qrcode("qr-reader");
        
        // Get available cameras with better error handling
        let cameras = [];
        try {
            cameras = await Html5Qrcode.getCameras();
        } catch (cameraError) {
            console.error('Camera enumeration error:', cameraError);
            throw new Error('Unable to access camera. Please ensure camera permissions are granted.');
        }
        
        if (!cameras || cameras.length === 0) {
            throw new Error('No cameras found on this device. Please ensure your device has a camera.');
        }
        
        // Prefer back camera if available
        const backCamera = cameras.find(camera => 
            camera.label.toLowerCase().includes('back') || 
            camera.label.toLowerCase().includes('rear') ||
            camera.label.toLowerCase().includes('environment')
        );
        
        const cameraId = backCamera ? backCamera.id : cameras[0].id;
        
        console.log('Available cameras:', cameras.map(c => c.label));
        console.log('Using camera:', backCamera ? backCamera.label : cameras[0].label);
        
        // Start scanning with better error handling
        try {
            await html5QrcodeScanner.start(
                cameraId,
                {
                    fps: 10,    // Frames per second
                    qrbox: { width: 250, height: 250 },  // Scanning box size
                    aspectRatio: 1.0  // Square aspect ratio for better QR detection
                },
                onScanSuccess,
                onScanFailure
            );
            
            showAlert('scannerAlert', '📷 Camera active - Point at QR code', 'success');
            
        } catch (startError) {
            console.error('Camera start error:', startError);
            
            // Try with different camera if first one fails
            if (cameras.length > 1) {
                console.log('Trying alternative camera...');
                const alternativeCameraId = cameras[1].id;
                
                try {
                    await html5QrcodeScanner.start(
                        alternativeCameraId,
                        {
                            fps: 10,
                            qrbox: { width: 250, height: 250 },
                            aspectRatio: 1.0
                        },
                        onScanSuccess,
                        onScanFailure
                    );
                    
                    showAlert('scannerAlert', '📷 Camera active - Point at QR code', 'success');
                    
                } catch (altError) {
                    console.error('Alternative camera also failed:', altError);
                    throw new Error('Camera access denied. Please grant camera permissions and try again.');
                }
            } else {
                throw new Error('Camera access denied. Please grant camera permissions and try again.');
            }
        }
        
    } catch (error) {
        console.error('Scanner error:', error);
        
        // Better error messages
        let errorMessage = 'Camera access failed. ';
        
        if (error.message.includes('Permission denied') || error.message.includes('NotAllowedError')) {
            errorMessage += 'Please grant camera permissions in your browser settings and try again.';
        } else if (error.message.includes('NotFoundError')) {
            errorMessage += 'No camera found on this device.';
        } else if (error.message.includes('NotSupportedError')) {
            errorMessage += 'Camera not supported on this device.';
        } else if (error.message.includes('NotReadableError')) {
            errorMessage += 'Camera is being used by another application.';
        } else {
            errorMessage += error.message || 'Please ensure camera access is enabled.';
        }
        
        showAlert('scannerAlert', `❌ ${errorMessage}`, 'danger');
        
        stopScanner();
    }
}

// Stop QR code scanner
async function stopScanner() {
    try {
        if (html5QrcodeScanner) {
            await html5QrcodeScanner.stop();
            html5QrcodeScanner.clear();
            html5QrcodeScanner = null;
        }
    } catch (error) {
        console.error('Error stopping scanner:', error);
    }
    
    // Show scan button, hide camera section
    document.getElementById('scanBtn').style.display = 'block';
    document.getElementById('cameraSection').style.display = 'none';
}

// Callback when QR code is successfully scanned
async function onScanSuccess(decodedText, decodedResult) {
    // Stop scanner immediately
    await stopScanner();
    
    // Show what was scanned
    showAlert('scannerAlert', '✓ QR Code detected! Processing...', 'success');
    
    // Mark attendance with scanned data
    await markAttendanceWithData(decodedText);
}

// Callback for scan failures (can be ignored)
function onScanFailure(error) {
    // This is called very frequently, so we don't show errors
    // Only log to console if needed
    // console.warn('Scan error:', error);
}

// Mark attendance with QR data (works for both camera and manual)
async function markAttendanceWithData(qrData) {
    if (!qrData) {
        showAlert('scannerAlert', 'No QR code data provided', 'danger');
        return;
    }
    
    try {
        // Get location if available
        let latitude = null;
        let longitude = null;
        
        if (navigator.geolocation) {
            try {
                const position = await new Promise((resolve, reject) => {
                    navigator.geolocation.getCurrentPosition(resolve, reject, {
                        timeout: 5000
                    });
                });
                latitude = position.coords.latitude;
                longitude = position.coords.longitude;
            } catch (geoError) {
                console.log('Location access denied or unavailable');
            }
        }
        
        // Mark attendance
        const response = await AttendanceAPI.markAttendance({
            qr_data: qrData,
            latitude,
            longitude
        });
        
        showAlert('scannerAlert', `✓ ${response.message} - ${response.session.subject}`, 'success');
        
        // Reload dashboard data
        setTimeout(() => {
            loadDashboard();
        }, 2000);
        
    } catch (error) {
        showAlert('scannerAlert', error.message || 'Failed to mark attendance', 'danger');
    }
}

// ========== WiFi Detection for Attendance ==========

// Get current WiFi SSID (Note: This requires special browser APIs or extensions)
async function getWiFiInfo() {
    // Note: Browser security prevents direct WiFi SSID access
    // This would typically require a browser extension or native app
    // For testing, WiFi is optional - return null if not available
    
    try {
        // Attempt to get network information if available
        if ('connection' in navigator && navigator.connection) {
            // Limited network info available
            const connection = navigator.connection;
            console.log('Network connection info:', connection);
        }
    } catch (error) {
        console.log('WiFi detection not available:', error);
    }
    
    // Return null - WiFi check is optional
    // If WiFi networks are configured, the server will prompt for it
    return {
        wifi_ssid: null,
        wifi_bssid: null
    };
}

// Mark attendance with QR data (UPDATED with WiFi validation - optional)
async function markAttendanceWithData(qrData) {
    if (!qrData) {
        showAlert('scannerAlert', 'No QR code data provided', 'danger');
        return;
    }
    
    // Verify user is authenticated as a student before marking attendance
    if (!isAuthenticated()) {
        showAlert('scannerAlert', 'You are not logged in. Please login again.', 'danger');
        setTimeout(() => {
            window.location.href = '/';
        }, 2000);
        return;
    }
    
    const userType = getUserType();
    if (userType !== 'student') {
        showAlert('scannerAlert', 'You must be logged in as a student to mark attendance. Please login as a student.', 'danger');
        clearAuthData();
        setTimeout(() => {
            window.location.href = '/';
        }, 2000);
        return;
    }
    
    try {
        // Try to get WiFi information (optional)
        let wifi_ssid = null;
        let wifi_bssid = null;
        
        try {
            const wifiInfo = await getWiFiInfo();
            wifi_ssid = wifiInfo?.wifi_ssid || null;
            wifi_bssid = wifiInfo?.wifi_bssid || null;
        } catch (wifiError) {
            console.log('WiFi info not available, proceeding without WiFi check');
        }
        
        // Get location if available
        let latitude = null;
        let longitude = null;
        
        if (navigator.geolocation) {
            try {
                const position = await new Promise((resolve, reject) => {
                    navigator.geolocation.getCurrentPosition(resolve, reject, {
                        timeout: 5000
                    });
                });
                latitude = position.coords.latitude;
                longitude = position.coords.longitude;
            } catch (geoError) {
                console.log('Location access denied or unavailable');
            }
        }
        
        // Mark attendance (WiFi is optional - will be checked on server if required)
        const response = await AttendanceAPI.markAttendance({
            qr_data: qrData,
            latitude,
            longitude,
            wifi_ssid: wifi_ssid,
            wifi_bssid: wifi_bssid
        });
        
        const wifiMsg = response.wifi_location ? `<br>WiFi: ${response.wifi_location}` : '';
        showAlert('scannerAlert', 
            `✓ ${response.message} - ${response.session.subject}${wifiMsg}`, 
            'success'
        );
        
        // Reload dashboard data
        setTimeout(() => {
            loadDashboard();
        }, 2000);
        
    } catch (error) {
        console.error('Attendance marking error:', error);
        let errorMsg = error.message || 'Failed to mark attendance';
        
        // The error from apiCall should already have the details
        // But let's make sure we show helpful messages
        if (errorMsg.includes('Unauthorized access')) {
            // Check if it's a branch/semester mismatch or WiFi issue
            if (errorMsg.includes('branch')) {
                errorMsg = '❌ Branch Mismatch: ' + (errorMsg.split(':')[1] || 'This session is not for your branch');
            } else if (errorMsg.includes('semester')) {
                errorMsg = '❌ Semester Mismatch: ' + (errorMsg.split(':')[1] || 'This session is not for your semester');
            } else if (errorMsg.includes('WiFi')) {
                errorMsg = '❌ WiFi Network Issue: ' + (errorMsg.split(':')[1] || 'The WiFi network is not authorized');
            }
        }
        
        showAlert('scannerAlert', errorMsg, 'danger');
    }
}


// Show scanner instructions
function showScannerInstructions() {
    const scannerAlert = document.getElementById('scannerAlert');
    if (!scannerAlert) return;

    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent);


    if (isMobile) {
        scannerAlert.innerHTML = `
            <div id="mobileScannerInfo" style="padding: 15px; background: #DCD6F7; border: 2px solid #B8A8D9; border-radius: 8px; margin-bottom: 15px;">
                <h4 style="margin: 0 0 10px 0; color: #6B5B8A;">📱 Mobile QR Scanner Ready</h4>
                <p style="margin: 0 0 10px 0; color: #6B5B8A;">
                    Tap "Scan QR Code" to open the camera. Grant permission if prompted.
                </p>
                <button id="cameraPermissionBtn" onclick="requestCameraPermission()" style="background: #10b981; color: white; padding: 8px 16px; border: none; border-radius: 4px; cursor: pointer; margin-right: 10px;">
                    📷 Request Camera Permission
                </button>
            </div>
        `;
    } else {
        scannerAlert.innerHTML = `
            <div style="padding: 15px; background: #d1fae5; border: 2px solid #10b981; border-radius: 8px; margin-bottom: 15px;">
                <h4 style="margin: 0 0 10px 0; color: #065f46;">✅ Scan QR Codes Instantly</h4>
                <p style="margin: 0 0 10px 0; color: #065f46;">
                    Click "Scan QR Code" to open the built-in scanner.
                </p>
            </div>
        `;
    }
}

// Force camera permission request
async function requestCameraPermission() {
    try {
        showAlert('scannerAlert', '📷 Requesting camera permission...', 'info');
        
        // Try to access camera directly to trigger permission request
        const stream = await navigator.mediaDevices.getUserMedia({ 
            video: { 
                facingMode: 'environment' // Prefer back camera
            } 
        });
        
        // If we get here, permission was granted
        showAlert('scannerAlert', '✅ Camera permission granted! You can now scan QR codes.', 'success');
        
        // Stop the stream immediately (we just needed permission)
        stream.getTracks().forEach(track => track.stop());
        
        // Enable the scan button
        setTimeout(() => {
            const scanBtn = document.getElementById('scanBtn');
            if (scanBtn) {
                scanBtn.style.display = 'block';
            }
        }, 2000);
        
    } catch (error) {
        console.error('Camera permission error:', error);
        
        if (error.name === 'NotAllowedError') {
            showAlert('scannerAlert', '❌ Camera permission denied. Please allow camera access in your browser settings.', 'danger');
        } else if (error.name === 'NotFoundError') {
            showAlert('scannerAlert', '❌ No camera found on this device.', 'danger');
        } else {
            showAlert('scannerAlert', `❌ Camera error: ${error.message}`, 'danger');
        }
    }
}

// Alert function


// Cleanup when leaving page
window.addEventListener('beforeunload', () => {
    if (html5QrcodeScanner) {
        stopScanner();
    }
});

// Dark Mode Toggle (shared with teacher dashboard)
function toggleDarkMode() {
    const html = document.documentElement;
    const currentTheme = html.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    
    html.setAttribute('data-theme', newTheme);
    localStorage.setItem('theme', newTheme);
    
    // Update icon
    const themeIcon = document.getElementById('themeIcon');
    if (themeIcon) {
        themeIcon.textContent = newTheme === 'dark' ? '☀️' : '🌙';
    }
}

// Initialize theme on page load
function initializeTheme() {
    const savedTheme = localStorage.getItem('theme') || 'light';
    const html = document.documentElement;
    html.setAttribute('data-theme', savedTheme);
    
    const themeIcon = document.getElementById('themeIcon');
    if (themeIcon) {
        themeIcon.textContent = savedTheme === 'dark' ? '☀️' : '🌙';
    }
}

// Initialize theme when page loads
document.addEventListener('DOMContentLoaded', function() {
    initializeTheme();
});


