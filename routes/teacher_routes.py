from flask import Blueprint, request, jsonify
from models import db, Teacher, Session, Attendance, Student, LessonPlan, WiFiNetwork
from utils.auth import verify_password, generate_token, token_required
from datetime import datetime, date, time
from sqlalchemy import func, text

teacher_bp = Blueprint('teacher', __name__)


@teacher_bp.route('/login', methods=['POST'])
def login_teacher():
    """Teacher login"""
    try:
        data = request.get_json()
        
        if not data:
            return jsonify({'error': 'No data provided'}), 400
        
        email = data.get('email')
        password = data.get('password')
        
        if not email or not password:
            return jsonify({'error': 'Email and password are required'}), 400
        
        # Test database connection first
        try:
            db.session.execute(text('SELECT 1'))
        except Exception as db_error:
            import traceback
            print(f"Database connection error: {str(db_error)}")
            print(traceback.format_exc())
            return jsonify({
                'error': 'Database connection failed',
                'details': 'The server cannot connect to the database. Please check if the database server is running and accessible.',
                'technical': str(db_error)
            }), 503
        
        # Find teacher
        try:
            teacher = Teacher.query.filter_by(email=email).first()
        except Exception as query_error:
            import traceback
            print(f"Database query error: {str(query_error)}")
            print(traceback.format_exc())
            return jsonify({
                'error': 'Database query failed',
                'details': 'The server encountered an error while querying the database.',
                'technical': str(query_error)
            }), 503
        
        if not teacher:
            return jsonify({'error': 'Invalid email or password'}), 401
        
        if not teacher.password_hash:
            return jsonify({'error': 'Account error: No password set'}), 401
        
        # Verify password
        if not verify_password(password, teacher.password_hash):
            return jsonify({'error': 'Invalid email or password'}), 401
        
        # Generate token
        token = generate_token(teacher.id, 'teacher')
        
        return jsonify({
            'message': 'Login successful',
            'token': token,
            'teacher': teacher.to_dict()
        }), 200
        
    except Exception as e:
        import traceback
        print(f"Teacher login error: {str(e)}")
        print(traceback.format_exc())
        return jsonify({'error': f'Login failed: {str(e)}'}), 500


@teacher_bp.route('/profile', methods=['GET'])
@token_required('teacher')
def get_teacher_profile(current_user):
    """Get teacher profile"""
    try:
        teacher = Teacher.query.get(current_user['user_id'])
        
        if not teacher:
            return jsonify({'error': 'Teacher not found'}), 404
        
        return jsonify({'teacher': teacher.to_dict()}), 200
        
    except Exception as e:
        return jsonify({'error': f'Failed to fetch profile: {str(e)}'}), 500


@teacher_bp.route('/sessions', methods=['GET'])
@token_required('teacher')
def get_teacher_sessions(current_user):
    """Get all sessions for teacher"""
    try:
        teacher_id = current_user['user_id']
        
        sessions = Session.query.filter_by(teacher_id=teacher_id).order_by(
            Session.session_date.desc()
        ).all()
        
        sessions_data = []
        for session in sessions:
            sessions_data.append(session.to_dict())
        
        return jsonify({'sessions': sessions_data}), 200
        
    except Exception as e:
        return jsonify({'error': f'Failed to fetch sessions: {str(e)}'}), 500


@teacher_bp.route('/session/<int:session_id>/attendance', methods=['GET'])
@token_required('teacher')
def get_session_attendance(current_user, session_id):
    """Get attendance for a specific session"""
    try:
        teacher_id = current_user['user_id']
        
        # Verify session belongs to teacher
        session = Session.query.filter_by(id=session_id, teacher_id=teacher_id).first()
        
        if not session:
            return jsonify({'error': 'Session not found'}), 404
        
        # Get attendance records with student details
        attendance_records = db.session.query(
            Attendance, Student
        ).join(
            Student, Attendance.student_id == Student.id
        ).filter(
            Attendance.session_id == session_id
        ).all()
        
        attendance_data = []
        for att, student in attendance_records:
            attendance_data.append({
                'attendance_id': att.id,
                'student_id': student.student_id,
                'student_name': student.full_name,
                'status': att.status,
                'marked_at': att.marked_at.isoformat() if att.marked_at else None
            })
        
        return jsonify({
            'session': session.to_dict(),
            'attendance': attendance_data,
            'total_present': len([a for a in attendance_data if a['status'] == 'Present'])
        }), 200
        
    except Exception as e:
        return jsonify({'error': f'Failed to fetch attendance: {str(e)}'}), 500


@teacher_bp.route('/lesson-plans', methods=['GET', 'POST'])
@token_required('teacher')
def manage_lesson_plans(current_user):
    """Get or create lesson plans"""
    try:
        teacher_id = current_user['user_id']
        
        if request.method == 'GET':
            # Get all lesson plans for teacher
            lesson_plans = LessonPlan.query.filter_by(teacher_id=teacher_id).order_by(
                LessonPlan.lesson_date.desc()
            ).all()
            
            plans_data = [plan.to_dict() for plan in lesson_plans]
            return jsonify({'lesson_plans': plans_data}), 200
            
        elif request.method == 'POST':
            # Create new lesson plan
            data = request.get_json()
            
            new_plan = LessonPlan(
                teacher_id=teacher_id,
                subject=data['subject'],
                topic=data['topic'],
                branch=data['branch'],
                semester=data['semester'],
                lesson_date=datetime.strptime(data['lesson_date'], '%Y-%m-%d').date(),
                duration_minutes=data.get('duration_minutes'),
                objectives=data.get('objectives'),
                content=data.get('content'),
                resources=data.get('resources')
            )
            
            db.session.add(new_plan)
            db.session.commit()
            
            return jsonify({
                'message': 'Lesson plan created successfully',
                'lesson_plan': new_plan.to_dict()
            }), 201
            
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': f'Failed to manage lesson plans: {str(e)}'}), 500


@teacher_bp.route('/dashboard/stats', methods=['GET'])
@token_required('teacher')
def get_teacher_dashboard_stats(current_user):
    """Get teacher dashboard statistics"""
    try:
        teacher_id = current_user['user_id']
        teacher = Teacher.query.get(teacher_id)
        
        if not teacher:
            return jsonify({'error': 'Teacher not found'}), 404
        
        # Get total sessions
        total_sessions = Session.query.filter_by(teacher_id=teacher_id).count()
        
        # Get active sessions
        active_sessions = Session.query.filter_by(
            teacher_id=teacher_id,
            is_active=True
        ).count()
        
        # Get session statistics
        session_stats = db.session.query(
            Session.subject,
            func.count(Session.id).label('total_sessions'),
            func.sum(Session.present_count).label('total_present'),
            func.sum(Session.total_students).label('total_students')
        ).filter(
            Session.teacher_id == teacher_id
        ).group_by(
            Session.subject
        ).all()
        
        subject_stats = []
        for subject, sessions, present, total in session_stats:
            attendance_rate = (present / total * 100) if total and total > 0 else 0
            subject_stats.append({
                'subject': subject,
                'total_sessions': sessions,
                'attendance_rate': round(attendance_rate, 2)
            })
        
        # Get recent sessions (ordered by creation time desc to get most recent first)
        recent_sessions = Session.query.filter_by(
            teacher_id=teacher_id
        ).order_by(
            Session.id.desc()
        ).limit(10).all()
        
        recent_sessions_data = [session.to_dict() for session in recent_sessions]
        
        return jsonify({
            'profile': teacher.to_dict(),
            'statistics': {
                'total_sessions': total_sessions,
                'active_sessions': active_sessions
            },
            'subject_stats': subject_stats,
            'recent_sessions': recent_sessions_data
        }), 200
        
    except Exception as e:
        return jsonify({'error': f'Failed to fetch dashboard stats: {str(e)}'}), 500


@teacher_bp.route('/wifi-networks', methods=['GET', 'POST'])
@token_required('teacher')
def manage_wifi_networks(current_user):
    """Get or create WiFi networks for attendance authentication"""
    try:
        teacher_id = current_user['user_id']
        
        if request.method == 'GET':
            # Get all WiFi networks
            wifi_networks = WiFiNetwork.query.filter_by(is_active=True).order_by(
                WiFiNetwork.created_at.desc()
            ).all()
            
            networks_data = [network.to_dict() for network in wifi_networks]
            return jsonify({'wifi_networks': networks_data}), 200
            
        elif request.method == 'POST':
            # Create new WiFi network
            data = request.get_json()
            
            # Validate required fields
            required_fields = ['ssid', 'location', 'branch']
            for field in required_fields:
                if field not in data:
                    return jsonify({'error': f'{field} is required'}), 400
            
            # Check if SSID already exists
            existing_network = WiFiNetwork.query.filter_by(ssid=data['ssid']).first()
            if existing_network:
                return jsonify({'error': 'WiFi network with this SSID already exists'}), 400
            
            new_network = WiFiNetwork(
                ssid=data['ssid'],
                bssid=data.get('bssid'),
                location=data['location'],
                branch=data['branch'],
                room_number=data.get('room_number'),
                is_active=True,
                created_by=teacher_id
            )
            
            db.session.add(new_network)
            db.session.commit()
            
            return jsonify({
                'message': 'WiFi network added successfully',
                'wifi_network': new_network.to_dict()
            }), 201
            
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': f'Failed to manage WiFi networks: {str(e)}'}), 500


@teacher_bp.route('/wifi-networks/<int:network_id>', methods=['PUT', 'DELETE'])
@token_required('teacher')
def update_delete_wifi_network(current_user, network_id):
    """Update or delete a WiFi network"""
    try:
        teacher_id = current_user['user_id']
        
        # Get the WiFi network
        wifi_network = WiFiNetwork.query.get(network_id)
        
        if not wifi_network:
            return jsonify({'error': 'WiFi network not found'}), 404
        
        if request.method == 'PUT':
            # Update WiFi network
            data = request.get_json()
            
            if 'ssid' in data:
                wifi_network.ssid = data['ssid']
            if 'bssid' in data:
                wifi_network.bssid = data['bssid']
            if 'location' in data:
                wifi_network.location = data['location']
            if 'branch' in data:
                wifi_network.branch = data['branch']
            if 'room_number' in data:
                wifi_network.room_number = data['room_number']
            if 'is_active' in data:
                wifi_network.is_active = data['is_active']
            
            db.session.commit()
            
            return jsonify({
                'message': 'WiFi network updated successfully',
                'wifi_network': wifi_network.to_dict()
            }), 200
            
        elif request.method == 'DELETE':
            # Soft delete by setting is_active to False
            wifi_network.is_active = False
            db.session.commit()
            
            return jsonify({
                'message': 'WiFi network deleted successfully'
            }), 200
            
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': f'Failed to update/delete WiFi network: {str(e)}'}), 500


@teacher_bp.route('/wifi-networks/branch/<branch>', methods=['GET'])
@token_required('teacher')
def get_wifi_networks_by_branch(current_user, branch):
    """Get WiFi networks by branch"""
    try:
        wifi_networks = WiFiNetwork.query.filter_by(
            branch=branch,
            is_active=True
        ).all()
        
        networks_data = [network.to_dict() for network in wifi_networks]
        
        return jsonify({'wifi_networks': networks_data}), 200
        
    except Exception as e:
        return jsonify({'error': f'Failed to fetch WiFi networks: {str(e)}'}), 500


@teacher_bp.route('/analytics', methods=['GET'])
@token_required('teacher')
def get_teacher_analytics(current_user):
    """Get advanced analytics data for teacher"""
    try:
        teacher_id = current_user['user_id']
        
        # Get all sessions for teacher
        sessions = Session.query.filter_by(teacher_id=teacher_id).order_by(
            Session.session_date.desc()
        ).all()
        
        if not sessions:
            return jsonify({
                'total_sessions': 0,
                'total_students': 0,
                'average_attendance': 0,
                'trends': [],
                'subject_comparison': [],
                'weekly_trend': [],
                'monthly_trend': [],
                'low_attendance_students': []
            }), 200
        
        # Calculate trends
        trends = []
        for session in sessions:
            attendance_pct = 0
            if session.total_students and session.total_students > 0:
                attendance_pct = (session.present_count / session.total_students) * 100
            
            trends.append({
                'date': session.session_date.isoformat() if session.session_date else None,
                'attendance': round(attendance_pct, 2),
                'subject': session.subject
            })
        
        # Sort trends by date
        trends.sort(key=lambda x: x['date'] if x['date'] else '')
        
        # Subject comparison
        subject_map = {}
        for session in sessions:
            if session.subject not in subject_map:
                subject_map[session.subject] = {
                    'total': 0,
                    'present': 0,
                    'sessions': 0
                }
            subject_map[session.subject]['total'] += session.total_students or 0
            subject_map[session.subject]['present'] += session.present_count or 0
            subject_map[session.subject]['sessions'] += 1
        
        subject_comparison = []
        for subject, data in subject_map.items():
            attendance_pct = 0
            if data['total'] > 0:
                attendance_pct = (data['present'] / data['total']) * 100
            
            subject_comparison.append({
                'subject': subject,
                'attendance': round(attendance_pct, 2),
                'sessions': data['sessions']
            })
        
        # Weekly trend (last 4 weeks)
        weekly_trend = calculate_weekly_trend(sessions)
        
        # Monthly trend
        monthly_trend = calculate_monthly_trend(sessions)
        
        # Average attendance
        total_attendance = sum(
            (s.present_count / s.total_students * 100) if s.total_students and s.total_students > 0 else 0
            for s in sessions
        )
        average_attendance = round(total_attendance / len(sessions), 2) if sessions else 0
        
        # Get low attendance students (students with attendance < 75%)
        low_attendance_students = get_low_attendance_students(teacher_id, sessions)
        
        return jsonify({
            'total_sessions': len(sessions),
            'total_students': sessions[0].total_students if sessions else 0,
            'average_attendance': average_attendance,
            'trends': trends,
            'subject_comparison': subject_comparison,
            'weekly_trend': weekly_trend,
            'monthly_trend': monthly_trend,
            'low_attendance_students': low_attendance_students
        }), 200
        
    except Exception as e:
        import traceback
        print(f"Error in get_teacher_analytics: {str(e)}")
        print(traceback.format_exc())
        return jsonify({'error': f'Failed to fetch analytics: {str(e)}'}), 500


def calculate_weekly_trend(sessions):
    """Calculate weekly attendance trend"""
    from collections import defaultdict
    
    weeks = defaultdict(lambda: {'total': 0, 'present': 0})
    
    for session in sessions:
        if not session.session_date:
            continue
        
        date = session.session_date
        # Get ISO week number
        year, week, _ = date.isocalendar()
        week_key = f"{year}-W{week:02d}"
        
        weeks[week_key]['total'] += session.total_students or 0
        weeks[week_key]['present'] += session.present_count or 0
    
    # Get last 4 weeks
    sorted_weeks = sorted(weeks.keys())[-4:]
    
    weekly_trend = []
    for week_key in sorted_weeks:
        data = weeks[week_key]
        attendance_pct = 0
        if data['total'] > 0:
            attendance_pct = (data['present'] / data['total']) * 100
        
        weekly_trend.append({
            'week': week_key,
            'attendance': round(attendance_pct, 2)
        })
    
    return weekly_trend


def calculate_monthly_trend(sessions):
    """Calculate monthly attendance trend"""
    from collections import defaultdict
    
    months = defaultdict(lambda: {'total': 0, 'present': 0})
    
    for session in sessions:
        if not session.session_date:
            continue
        
        date = session.session_date
        month_key = f"{date.year}-{date.month:02d}"
        
        months[month_key]['total'] += session.total_students or 0
        months[month_key]['present'] += session.present_count or 0
    
    # Sort by month
    sorted_months = sorted(months.keys())
    
    monthly_trend = []
    for month_key in sorted_months:
        data = months[month_key]
        attendance_pct = 0
        if data['total'] > 0:
            attendance_pct = (data['present'] / data['total']) * 100
        
        monthly_trend.append({
            'month': month_key,
            'attendance': round(attendance_pct, 2)
        })
    
    return monthly_trend


def get_low_attendance_students(teacher_id, sessions):
    """Get students with low attendance (< 75%)"""
    try:
        # Get all unique students from sessions
        student_ids = set()
        session_ids = [s.id for s in sessions]
        
        if not session_ids:
            return []
        
        # Get all attendance records for these sessions
        attendance_records = Attendance.query.filter(
            Attendance.session_id.in_(session_ids)
        ).all()
        
        # Calculate attendance per student
        student_attendance = {}
        for att in attendance_records:
            student_id = att.student_id
            if student_id not in student_attendance:
                student_attendance[student_id] = {'present': 0, 'total': 0}
            
            student_attendance[student_id]['total'] += 1
            if att.status == 'Present':
                student_attendance[student_id]['present'] += 1
        
        # Filter students with < 75% attendance
        low_attendance = []
        for student_id, data in student_attendance.items():
            if data['total'] > 0:
                attendance_pct = (data['present'] / data['total']) * 100
                if attendance_pct < 75:
                    # Get student details
                    student = Student.query.get(student_id)
                    if student:
                        low_attendance.append({
                            'student_id': student.student_id,
                            'name': student.full_name,
                            'attendance': round(attendance_pct, 2),
                            'present': data['present'],
                            'total': data['total']
                        })
        
        # Sort by attendance (lowest first)
        low_attendance.sort(key=lambda x: x['attendance'])
        
        return low_attendance[:20]  # Return top 20
        
    except Exception as e:
        import traceback
        print(f"Error in get_low_attendance_students: {str(e)}")
        print(traceback.format_exc())
        return []


@teacher_bp.route('/reports', methods=['GET'])
@token_required('teacher')
def generate_teacher_report(current_user):
    """Generate attendance report for teacher"""
    try:
        teacher_id = current_user['user_id']
        
        # Get query parameters
        report_type = request.args.get('type', 'weekly')  # weekly, monthly, custom, subject
        format_type = request.args.get('format', 'json')  # json, csv, pdf
        start_date = request.args.get('start_date')
        end_date = request.args.get('end_date')
        subject = request.args.get('subject')
        
        # Build query
        query = Session.query.filter_by(teacher_id=teacher_id)
        
        # Apply date filters based on report type
        if report_type == 'weekly':
            # Last 7 days
            from datetime import timedelta
            end = date.today()
            start = end - timedelta(days=7)
            query = query.filter(Session.session_date >= start, Session.session_date <= end)
        elif report_type == 'monthly':
            # Last 30 days
            from datetime import timedelta
            end = date.today()
            start = end - timedelta(days=30)
            query = query.filter(Session.session_date >= start, Session.session_date <= end)
        elif report_type == 'custom' and start_date and end_date:
            try:
                start = datetime.strptime(start_date, '%Y-%m-%d').date()
                end = datetime.strptime(end_date, '%Y-%m-%d').date()
                query = query.filter(Session.session_date >= start, Session.session_date <= end)
            except ValueError:
                return jsonify({'error': 'Invalid date format. Use YYYY-MM-DD'}), 400
        
        # Apply subject filter if provided
        if subject:
            query = query.filter_by(subject=subject)
        
        # Get sessions
        sessions = query.order_by(Session.session_date.desc()).all()
        
        # Build report data
        report_data = {
            'generated_at': datetime.now().isoformat(),
            'report_type': report_type,
            'period': f"{start_date} to {end_date}" if (start_date and end_date) else report_type,
            'summary': {
                'total_sessions': len(sessions),
                'total_students': sessions[0].total_students if sessions else 0,
                'total_present': sum(s.present_count or 0 for s in sessions),
                'total_absent': sum((s.total_students or 0) - (s.present_count or 0) for s in sessions),
                'average_attendance': 0
            },
            'sessions': []
        }
        
        # Calculate average attendance
        if sessions:
            total_attendance = sum(
                (s.present_count / s.total_students * 100) if s.total_students and s.total_students > 0 else 0
                for s in sessions
            )
            report_data['summary']['average_attendance'] = round(total_attendance / len(sessions), 2)
        
        # Add session details
        for session in sessions:
            attendance_pct = 0
            if session.total_students and session.total_students > 0:
                attendance_pct = (session.present_count / session.total_students) * 100
            
            report_data['sessions'].append({
                'session_id': session.session_id,
                'subject': session.subject,
                'branch': session.branch,
                'semester': session.semester,
                'division': session.division,
                'date': session.session_date.isoformat() if session.session_date else None,
                'present': session.present_count or 0,
                'absent': (session.total_students or 0) - (session.present_count or 0),
                'total': session.total_students or 0,
                'attendance_percentage': round(attendance_pct, 2)
            })
        
        # Return based on format
        if format_type == 'csv':
            # Generate CSV
            csv_lines = ['Session ID,Subject,Branch,Semester,Division,Date,Present,Absent,Total,Attendance %']
            for s in report_data['sessions']:
                csv_lines.append(
                    f"{s['session_id']},{s['subject']},{s['branch']},{s['semester']},"
                    f"{s['division'] or 'N/A'},{s['date']},{s['present']},{s['absent']},"
                    f"{s['total']},{s['attendance_percentage']}%"
                )
            
            from flask import Response
            return Response(
                '\n'.join(csv_lines),
                mimetype='text/csv',
                headers={'Content-Disposition': f'attachment; filename=attendance-report-{date.today().isoformat()}.csv'}
            )
        else:
            # Return JSON
            return jsonify(report_data), 200
        
    except Exception as e:
        import traceback
        print(f"Error in generate_teacher_report: {str(e)}")
        print(traceback.format_exc())
        return jsonify({'error': f'Failed to generate report: {str(e)}'}), 500

