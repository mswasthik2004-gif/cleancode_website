# backend/main.py — FastAPI backend server with SQLite for Cleancode Club
from fastapi import FastAPI, Request, Response, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import aiosqlite
import jwt
import os
import math
import random
import string
import datetime
import bcrypt
import json
import subprocess
from typing import Optional

app = FastAPI()

# CORS configuration matching the Node server
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

JWT_SECRET = os.getenv("JWT_SECRET", "cleancode_super_secret_key_2026")
DB_PATH = os.path.join(os.path.dirname(__file__), "data", "database.db")

def get_hash(password: str) -> str:
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode('utf-8'), salt).decode('utf-8')

def verify_hash(password: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(password.encode('utf-8'), hashed.encode('utf-8'))
    except Exception:
        return False

# Database helper functions
async def db_get(sql: str, params: list = []):
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("PRAGMA foreign_keys = ON;")
        await db.execute("PRAGMA journal_mode = WAL;")
        db.row_factory = aiosqlite.Row
        async with db.execute(sql, params) as cursor:
            row = await cursor.fetchone()
            return dict(row) if row else None

async def db_all(sql: str, params: list = []):
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("PRAGMA foreign_keys = ON;")
        await db.execute("PRAGMA journal_mode = WAL;")
        db.row_factory = aiosqlite.Row
        async with db.execute(sql, params) as cursor:
            rows = await cursor.fetchall()
            return [dict(r) for r in rows]

async def db_run(sql: str, params: list = []):
    async with aiosqlite.connect(DB_PATH) as db:
        await db.execute("PRAGMA foreign_keys = ON;")
        await db.execute("PRAGMA journal_mode = WAL;")
        async with db.execute(sql, params) as cursor:
            await db.commit()
            return {"lastID": cursor.lastrowid, "changes": db.total_changes}

@app.get("/api")
async def api_ping():
    return {"status": "active", "engine": "FastAPI-Uvicorn-SQLite-Cleancode-2026"}

@app.api_route("/api/index.php", methods=["GET", "POST"])
async def multiplexer(request: Request):
    action = request.query_params.get("action")
    body = {}
    
    if request.method == "POST":
        try:
            body = await request.json()
            if not action:
                action = body.get("action")
        except Exception:
            pass
            
    if not action:
        return Response(content=json.dumps({"success": False, "msg": "Action parameter is required."}), media_type="application/json", status_code=400)

    # Auth Middleware token decoding
    auth_header = request.headers.get("authorization")
    user = None
    if auth_header and auth_header.startswith("Bearer "):
        token = auth_header.split(" ")[1]
        try:
            user = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
        except Exception:
            pass

    # Helper role validator
    def check_auth(required_role: str):
        if not user:
            raise HTTPException(status_code=401, detail="Unauthorized access. Please login.")
        roles = {'employee': 1, 'team': 1, 'team_head': 2, 'hr': 3, 'admin': 4}
        user_role_val = roles.get(user.get("role"), 0)
        req_role_val = roles.get(required_role, 0)
        if user_role_val < req_role_val:
            raise HTTPException(status_code=403, detail="Unauthorized. Insufficient permissions.")

    try:
        # ─── AUTHENTICATION ──────────────────────────────────────────
        if action == 'login':
            userid = body.get("userid")
            password = body.get("password")
            if not userid or not password:
                return Response(content=json.dumps({"success": False, "msg": "User ID and password required."}), media_type="application/json", status_code=400)
                
            user_row = await db_get("SELECT * FROM users WHERE userid = ?", [userid])
            if not user_row:
                return Response(content=json.dumps({"success": False, "msg": "Invalid user ID or password."}), media_type="application/json", status_code=401)
                
            if user_row.get("is_locked") == 1:
                return Response(content=json.dumps({"success": False, "msg": "Account is locked due to multiple failed login attempts. Contact Administrator."}), media_type="application/json", status_code=403)
                
            hashed = user_row.get("password")
            if not verify_hash(password, hashed):
                attempts = (user_row.get("failed_attempts") or 0) + 1
                if attempts >= 5:
                    await db_run("UPDATE users SET failed_attempts = ?, is_locked = 1 WHERE userid = ?", [attempts, userid])
                    return Response(content=json.dumps({"success": False, "msg": "Account locked. 5 failed login attempts reached. Contact Administrator."}), media_type="application/json", status_code=403)
                else:
                    await db_run("UPDATE users SET failed_attempts = ? WHERE userid = ?", [attempts, userid])
                    return Response(content=json.dumps({"success": False, "msg": f"Invalid credentials. Attempt {attempts} of 5."}), media_type="application/json", status_code=401)
                    
            await db_run("UPDATE users SET failed_attempts = 0 WHERE userid = ?", [userid])
            await db_run("INSERT INTO login_logs (userid, role, at) VALUES (?, ?, datetime('now', 'localtime'))", [userid, user_row.get("role")])
            
            token_payload = {
                "userid": user_row.get("userid"),
                "fullname": user_row.get("fullname"),
                "role": user_row.get("role"),
                "empid": user_row.get("empid"),
                "teamid": user_row.get("teamid")
            }
            # Access token 15 min, refresh token 7 days
            access_token = jwt.encode({**token_payload, "exp": datetime.datetime.utcnow() + datetime.timedelta(minutes=15)}, JWT_SECRET, algorithm="HS256")
            refresh_token = jwt.encode({"userid": userid, "exp": datetime.datetime.utcnow() + datetime.timedelta(days=7)}, JWT_SECRET, algorithm="HS256")
            
            await db_run("UPDATE users SET refresh_token = ? WHERE userid = ?", [refresh_token, userid])
            
            return {
                "success": True,
                "msg": "Login successful.",
                "session": {
                    **token_payload,
                    "csrf_token": access_token,
                    "refresh_token": refresh_token
                }
            }

        elif action == 'impersonate_user':
            check_auth('admin')
            userid_target = body.get("userid")
            requester_id = user.get("userid") if user else 'anonymous'
            ip = request.client.host if request.client else 'unknown'
            
            if not userid_target:
                return Response(content=json.dumps({"success": False, "msg": "User ID required."}), media_type="application/json", status_code=400)
                
            target_user = await db_get("SELECT * FROM users WHERE userid = ?", [userid_target])
            if not target_user:
                return Response(content=json.dumps({"success": False, "msg": "User not found."}), media_type="application/json", status_code=404)
                
            token_payload = {
                "userid": target_user.get("userid"),
                "fullname": target_user.get("fullname"),
                "role": target_user.get("role"),
                "empid": target_user.get("empid"),
                "teamid": target_user.get("teamid")
            }
            access_token = jwt.encode({**token_payload, "exp": datetime.datetime.utcnow() + datetime.timedelta(minutes=15)}, JWT_SECRET, algorithm="HS256")
            refresh_token = jwt.encode({"userid": userid_target, "exp": datetime.datetime.utcnow() + datetime.timedelta(days=7)}, JWT_SECRET, algorithm="HS256")
            
            await db_run("UPDATE users SET refresh_token = ? WHERE userid = ?", [refresh_token, userid_target])
            await db_run(
                "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (NULL, 'User Impersonation', ?, ?, datetime('now', 'localtime'))",
                [requester_id, f"Target: {userid_target}, IP: {ip}"]
            )
            
            return {
                "success": True,
                "msg": "Impersonation successful.",
                "session": {
                    **token_payload,
                    "csrf_token": access_token,
                    "refresh_token": refresh_token
                }
            }

        elif action == 'signup':
            userid = body.get("userid")
            password = body.get("password")
            fullname = body.get("fullname")
            email = body.get("email")
            phone = body.get("phone")
            
            if not userid or not password or not fullname:
                return Response(content=json.dumps({"success": False, "msg": "Full Name, User ID, and password required."}), media_type="application/json", status_code=400)
                
            existing = await db_get("SELECT userid FROM users WHERE userid = ?", [userid])
            if existing:
                return Response(content=json.dumps({"success": False, "msg": "User ID already exists."}), media_type="application/json", status_code=400)
                
            hashed = get_hash(password)
            await db_run(
                "INSERT INTO users (userid, password, temp_password, fullname, role, phone) VALUES (?, ?, ?, ?, 'client', ?)",
                [userid.strip(), hashed, password, fullname.strip(), phone or None]
            )
            return {"success": True, "msg": "Account registered successfully."}

        elif action == 'unlock_user':
            check_auth('admin')
            userid_target = body.get("userid")
            await db_run("UPDATE users SET is_locked = 0, failed_attempts = 0 WHERE userid = ?", [userid_target])
            return {"success": True, "msg": f"User account '{userid_target}' unlocked."}

        elif action == 'change_password':
            userid = body.get("userid")
            password = body.get("password")
            if not user or (user.get("userid") != userid and user.get("role") != 'admin'):
                return Response(content=json.dumps({"success": False, "msg": "Access denied."}), media_type="application/json", status_code=403)
                
            hashed = get_hash(password)
            await db_run("UPDATE users SET password = ?, temp_password = ? WHERE userid = ?", [hashed, password, userid])
            return {"success": True, "msg": "Password updated successfully."}

        # ─── SYSTEM STATS ─────────────────────────────────────────────
        elif action == 'get_stats':
            total_emp = (await db_get("SELECT COUNT(*) as count FROM employees")).get("count", 0)
            total_proj = (await db_get("SELECT COUNT(*) as count FROM projects")).get("count", 0)
            total_teams = (await db_get("SELECT COUNT(*) as count FROM teams")).get("count", 0)
            total_profiles = (await db_get("SELECT COUNT(*) as count FROM empprofiles")).get("count", 0)
            pending_reqs = (await db_get("SELECT COUNT(*) as count FROM requests WHERE status = 'pending'")).get("count", 0)
            allocated = (await db_get("SELECT COUNT(DISTINCT empid) as count FROM team_members")).get("count", 0)
            locked_users = (await db_get("SELECT COUNT(*) as count FROM users WHERE is_locked = 1")).get("count", 0)
            
            project_status = await db_all("SELECT status, COUNT(*) as count FROM projects GROUP BY status")
            role_dist = await db_all("SELECT designation, COUNT(*) as count FROM employees WHERE designation IS NOT NULL AND designation != '' GROUP BY designation ORDER BY count DESC LIMIT 6")
            tech_dist = await db_all("""
                SELECT t.techdesc as tech, COUNT(*) as count 
                FROM empprofiles p 
                LEFT JOIN technologies t ON p.techid = t.techid 
                WHERE t.techdesc IS NOT NULL 
                GROUP BY p.techid 
                ORDER BY count DESC 
                LIMIT 5
            """)
            recent_logs = await db_all("""
                SELECT l.logid, l.userid, l.role, l.at, COALESCE(u.fullname, 'System/External') as fullname 
                FROM login_logs l 
                LEFT JOIN users u ON l.userid = u.userid 
                ORDER BY l.at DESC 
                LIMIT 5
            """)
            locked_accounts = await db_all("SELECT userid, fullname, empid FROM users WHERE is_locked = 1")
            
            return {
                "total": total_emp,
                "profiles": total_profiles,
                "teams": total_teams,
                "projects": total_proj,
                "pendingRequests": pending_reqs,
                "allocated": allocated,
                "benched": total_emp - allocated,
                "lockedUsers": locked_users,
                "projectStatus": project_status,
                "roleDistribution": role_dist,
                "techDistribution": tech_dist,
                "recentLogs": recent_logs,
                "lockedAccounts": locked_accounts
            }

        # ─── EXTENDED HR ANALYTICS & DIRECTORIES ───────────────────────
        elif action == 'get_hr_analytics':
            check_auth('hr')
            
            total_emp = (await db_get("SELECT COUNT(*) as count FROM employees")).get("count", 0)
            allocated = (await db_get("SELECT COUNT(DISTINCT empid) as count FROM team_members")).get("count", 0)
            on_leave = (await db_get("SELECT COUNT(*) as count FROM attendance_logs WHERE month = strftime('%Y-%m', 'now') AND leaves_taken > 0"))
            on_leave = on_leave.get("count", 0) if on_leave else 0
            
            availability = [
                {"name": 'Allocated', "value": allocated},
                {"name": 'Available (Bench)', "value": max(0, total_emp - allocated - on_leave)},
                {"name": 'On Leave', "value": on_leave}
            ]
            
            dept_dist = await db_all("SELECT department as name, COUNT(*) as value FROM employees GROUP BY department")
            skills_dist = await db_all("""
                SELECT t.techdesc as name, COUNT(*) as value 
                FROM empprofiles p 
                JOIN technologies t ON p.techid = t.techid 
                GROUP BY p.techid 
                ORDER BY value DESC 
                LIMIT 8
            """)
            exp_dist = await db_all("""
                SELECT 
                  CASE 
                    WHEN exp <= 2 THEN '0-2 Yrs (Junior)'
                    WHEN exp <= 5 THEN '3-5 Yrs (Mid)'
                    WHEN exp <= 8 THEN '6-8 Yrs (Senior)'
                    ELSE '9+ Yrs (Lead)'
                  END as name,
                  COUNT(*) as value
                FROM empprofiles
                GROUP BY name
            """)
            cert_stats = await db_all("SELECT issuer as name, COUNT(*) as value FROM certifications WHERE status = 'approved' GROUP BY issuer")
            project_status_dist = await db_all("SELECT status as name, COUNT(*) as value FROM projects GROUP BY status")
            
            monthly_completion = [
                {"name": 'Jan', "completed": 2, "active": 4},
                {"name": 'Feb', "completed": 3, "active": 5},
                {"name": 'Mar', "completed": 5, "active": 6},
                {"name": 'Apr', "completed": 4, "active": 7},
                {"name": 'May', "completed": 6, "active": 8},
                {"name": 'Jun', "completed": 8, "active": 9}
            ]
            project_timeline = await db_all("SELECT name, startdate, enddate, status FROM projects WHERE startdate IS NOT NULL LIMIT 8")
            team_util = await db_all("""
                SELECT t.teamname as name, COUNT(m.empid) as value
                FROM teams t
                LEFT JOIN team_members m ON t.teamid = m.teamid
                GROUP BY t.teamid
            """)
            perf_data = await db_all("SELECT target_id, target_type, rating, period FROM performance_reviews LIMIT 10")
            recruitment_trend = [
                {"name": '2022', "hired": 15},
                {"name": '2023', "hired": 25},
                {"name": '2024', "hired": 35},
                {"name": '2025', "hired": 40}
            ]
            
            return {
                "availability": availability,
                "deptDist": dept_dist,
                "skillsDist": skills_dist,
                "expLevelDist": exp_dist,
                "certStats": cert_stats,
                "projectStatusDist": project_status_dist,
                "monthlyCompletion": monthly_completion,
                "projectTimeline": project_timeline,
                "teamUtilization": team_util,
                "performanceData": perf_data,
                "recruitmentTrend": recruitment_trend
            }

        elif action == 'get_client_requests':
            check_auth('hr')
            return await db_all("SELECT * FROM projects WHERE status = 'pending' ORDER BY projectid DESC")

        elif action == 'get_team_heads_directory':
            check_auth('hr')
            return await db_all("""
                SELECT e.empid, e.empname, e.designation, e.department, e.email,
                       COALESCE(p.rating, 8.5) as rating,
                       CASE WHEN t.teamid IS NOT NULL THEN 'Busy' ELSE 'Available' END as availability,
                       CASE WHEN t.teamid IS NOT NULL THEN 1 ELSE 0 END as workload
                FROM employees e
                LEFT JOIN (
                  SELECT target_id, AVG(rating) as rating 
                  FROM performance_reviews 
                  WHERE target_type = 'teamhead' OR target_type = 'employee'
                  GROUP BY target_id
                ) p ON e.empid = p.target_id
                LEFT JOIN teams t ON e.empid = (SELECT team_head_empid FROM projects WHERE teamid = t.teamid LIMIT 1)
                WHERE e.designation LIKE '%Lead%' OR e.designation LIKE '%Senior%' OR e.designation LIKE '%Manager%'
            """)

        elif action == 'recommend_team_heads':
            check_auth('hr')
            projectid = request.query_params.get("projectid")
            proj = await db_get("SELECT * FROM projects WHERE projectid = ?", [projectid])
            if not proj:
                return Response(content=json.dumps({"success": False, "msg": "Project not found"}), media_type="application/json", status_code=404)

            # 1. Fetch project required technologies
            req_skills = await db_all("SELECT techid FROM project_skills WHERE projectid = ?", [projectid])
            req_tech_ids = [s["techid"] for s in req_skills]

            if not req_tech_ids:
                all_tech = await db_all("SELECT techid, techdesc FROM technologies")
                search_space = f"{proj.get('name', '')} {proj.get('topic', '')} {proj.get('description', '')}".lower()
                for t in all_tech:
                    if t["techdesc"].lower() in search_space:
                        req_tech_ids.append(t["techid"])

            # 2. Load system weights
            w_skill_row = await db_get("SELECT setting_val FROM system_settings WHERE setting_key = 'weight_skill_overlap'")
            w_skill = float(w_skill_row["setting_val"]) if w_skill_row else 0.4
            
            w_cert_row = await db_get("SELECT setting_val FROM system_settings WHERE setting_key = 'weight_certification'")
            w_cert = float(w_cert_row["setting_val"]) if w_cert_row else 0.2
            
            w_rank_row = await db_get("SELECT setting_val FROM system_settings WHERE setting_key = 'weight_rank'")
            w_rank = float(w_rank_row["setting_val"]) if w_rank_row else 0.2
            
            w_perf_row = await db_get("SELECT setting_val FROM system_settings WHERE setting_key = 'weight_performance'")
            w_perf = float(w_perf_row["setting_val"]) if w_perf_row else 0.2
            
            penalty_row = await db_get("SELECT setting_val FROM system_settings WHERE setting_key = 'availability_penalty'")
            penalty_val = float(penalty_row["setting_val"]) if penalty_row else 40.0

            # 3. Select potential team head candidates
            candidates = await db_all("""
                SELECT e.empid, e.empname, e.designation, e.department,
                       (SELECT COUNT(*) FROM certifications WHERE empid = e.empid AND status = 'approved') as certsCount,
                       (SELECT AVG(rating) FROM performance_reviews WHERE target_id = e.empid) as perfRating,
                       (SELECT COUNT(*) FROM projects WHERE team_head_empid = e.empid AND status IN ('active', 'planning', 'awaiting_team')) as leadingCount,
                       (SELECT COUNT(*) FROM team_members WHERE empid = e.empid) as memberCount
                FROM employees e
                WHERE e.designation LIKE '%Lead%' OR e.designation LIKE '%Senior%' OR e.designation LIKE '%Manager%' OR e.designation LIKE '%Head%'
            """)

            recommendations = []
            for c in candidates:
                emp_profiles = await db_all("SELECT techid FROM empprofiles WHERE empid = ?", [c.get("empid")])
                emp_techs = [p["techid"] for p in emp_profiles]

                # Tech skills Jaccard match
                matched = len([t_id for t_id in req_tech_ids if t_id in emp_techs])
                union_set = set(req_tech_ids + emp_techs)
                skill_overlap = matched / len(union_set) if union_set else 0.4

                cert_score = min(100, (c.get("certsCount") or 0) * 25)

                rank_lower = (c.get("designation") or "").lower()
                rank_score = 50
                if "lead" in rank_lower or "head" in rank_lower:
                    rank_score = 100
                elif "manager" in rank_lower:
                    rank_score = 90
                elif "senior" in rank_lower:
                    rank_score = 75

                perf_val = float(c.get("perfRating")) if c.get("perfRating") is not None else 8.0
                perf_score = perf_val * 10

                has_penalty = (c.get("leadingCount") or 0) > 0 or (c.get("memberCount") or 0) > 0
                penalty = penalty_val if has_penalty else 0.0

                score = round(
                    (w_skill * skill_overlap * 100) +
                    (w_cert * cert_score) +
                    (w_rank * rank_score) +
                    (w_perf * perf_score) -
                    penalty
                )
                final_score = max(5, min(100, score))

                recommendations.append({
                    "empid": c.get("empid"),
                    "empname": c.get("empname"),
                    "designation": c.get("designation"),
                    "department": c.get("department"),
                    "matchPercent": final_score,
                    "confidence": round(final_score * 0.94),
                    "leadershipScore": str(round(perf_val, 1)),
                    "workload": 'Busy (Locked)' if has_penalty else 'Available (Bench)',
                    "availability": 'Busy' if has_penalty else 'Available',
                    "breakdown": {
                        "skillOverlap": round(skill_overlap * 100),
                        "certScore": cert_score,
                        "rankScore": rank_score,
                        "performanceScore": round(perf_score),
                        "penalty": penalty
                    }
                })

            recommendations.sort(key=lambda x: x["matchPercent"], reverse=True)
            return {"success": True, "recommendations": recommendations[:5]}

        elif action == 'recommend_employees':
            check_auth('hr')
            projectid = request.query_params.get("projectid")
            proj = await db_get("SELECT * FROM projects WHERE projectid = ?", [projectid])
            if not proj:
                return Response(content=json.dumps({"success": False, "msg": "Project not found"}), media_type="application/json", status_code=404)

            # 1. Fetch project required technologies
            req_skills = await db_all("SELECT techid FROM project_skills WHERE projectid = ?", [projectid])
            req_tech_ids = [s["techid"] for s in req_skills]

            if not req_tech_ids:
                all_tech = await db_all("SELECT techid, techdesc FROM technologies")
                search_space = f"{proj.get('name', '')} {proj.get('topic', '')} {proj.get('description', '')}".lower()
                for t in all_tech:
                    if t["techdesc"].lower() in search_space:
                        req_tech_ids.append(t["techid"])

            # 2. Load system weights
            w_skill_row = await db_get("SELECT setting_val FROM system_settings WHERE setting_key = 'weight_skill_overlap'")
            w_skill = float(w_skill_row["setting_val"]) if w_skill_row else 0.4
            
            w_cert_row = await db_get("SELECT setting_val FROM system_settings WHERE setting_key = 'weight_certification'")
            w_cert = float(w_cert_row["setting_val"]) if w_cert_row else 0.2
            
            w_rank_row = await db_get("SELECT setting_val FROM system_settings WHERE setting_key = 'weight_rank'")
            w_rank = float(w_rank_row["setting_val"]) if w_rank_row else 0.2
            
            w_perf_row = await db_get("SELECT setting_val FROM system_settings WHERE setting_key = 'weight_performance'")
            w_perf = float(w_perf_row["setting_val"]) if w_perf_row else 0.2
            
            penalty_row = await db_get("SELECT setting_val FROM system_settings WHERE setting_key = 'availability_penalty'")
            penalty_val = float(penalty_row["setting_val"]) if penalty_row else 40.0

            # 3. Find developer candidates
            candidates = await db_all("""
                SELECT e.empid, e.empname, e.designation, e.department,
                       (SELECT COUNT(*) FROM certifications WHERE empid = e.empid AND status = 'approved') as certsCount,
                       (SELECT AVG(rating) FROM performance_reviews WHERE target_id = e.empid) as perfRating,
                       (SELECT COUNT(*) FROM team_members WHERE empid = e.empid) as memberCount,
                       (SELECT COUNT(*) FROM projects WHERE team_head_empid = e.empid AND status IN ('active', 'planning')) as leadingCount
                FROM employees e
            """)

            recommendations = []
            for c in candidates:
                emp_profiles = await db_all("SELECT techid FROM empprofiles WHERE empid = ?", [c.get("empid")])
                emp_techs = [p["techid"] for p in emp_profiles]

                matched = len([t_id for t_id in req_tech_ids if t_id in emp_techs])
                union_set = set(req_tech_ids + emp_techs)
                skill_overlap = matched / len(union_set) if union_set else 0.4

                cert_score = min(100, (c.get("certsCount") or 0) * 25)

                rank_lower = (c.get("designation") or "").lower()
                rank_score = 60
                if "junior" in rank_lower or "trainee" in rank_lower:
                    rank_score = 40
                elif "senior" in rank_lower:
                    rank_score = 80

                perf_val = float(c.get("perfRating")) if c.get("perfRating") is not None else 8.0
                perf_score = perf_val * 10

                has_penalty = (c.get("memberCount") or 0) > 0 or (c.get("leadingCount") or 0) > 0
                penalty = penalty_val if has_penalty else 0.0

                score = round(
                    (w_skill * skill_overlap * 100) +
                    (w_cert * cert_score) +
                    (w_rank * rank_score) +
                    (w_perf * perf_score) -
                    penalty
                )
                final_score = max(5, min(100, score))

                recommendations.append({
                    "empid": c.get("empid"),
                    "empname": c.get("empname"),
                    "designation": c.get("designation"),
                    "department": c.get("department"),
                    "matchPercent": final_score,
                    "confidence": round(final_score * 0.94),
                    "ranking": 1,
                    "performanceRating": str(round(perf_val, 1)),
                    "workload": 'Locked' if has_penalty else 'Available',
                    "breakdown": {
                        "skillOverlap": round(skill_overlap * 100),
                        "certScore": cert_score,
                        "rankScore": rank_score,
                        "performanceScore": round(perf_score),
                        "penalty": penalty
                    }
                })

            recommendations.sort(key=lambda x: x["matchPercent"], reverse=True)
            for idx, r in enumerate(recommendations):
                r["ranking"] = idx + 1

            return {"success": True, "recommendations": recommendations[:10]}

        elif action == 'get_training_programs':
            return await db_all("""
                SELECT t.*, e.empname as assigneeName 
                FROM training_programs t
                LEFT JOIN employees e ON t.assigned_to = e.empid
                ORDER BY t.courseid DESC
            """)

        elif action == 'add_training_program':
            check_auth('hr')
            title = body.get("title")
            description = body.get("description")
            category = body.get("category")
            duration = body.get("duration")
            assigned_to = body.get("assigned_to")
            
            await db_run(
                "INSERT INTO training_programs (title, description, category, duration, assigned_to, status, learning_progress) VALUES (?, ?, ?, ?, ?, 'assigned', 0)",
                [title, description, category, duration, int(assigned_to) if assigned_to else None]
            )
            return {"success": True, "msg": "Training program assigned."}

        elif action == 'update_training_progress':
            courseid = body.get("courseid")
            status = body.get("status")
            progress = body.get("progress")
            
            await db_run(
                "UPDATE training_programs SET status = ?, learning_progress = ? WHERE courseid = ?",
                [status, int(progress), courseid]
            )
            return {"success": True, "msg": "Training progress updated."}

        elif action == 'get_calendar_events':
            return await db_all("SELECT * FROM calendar_events ORDER BY start_date ASC")

        elif action == 'add_calendar_event':
            title = body.get("title")
            event_type = body.get("type")
            start_date = body.get("start_date")
            end_date = body.get("end_date")
            description = body.get("description")
            projectid = body.get("projectid")
            
            await db_run(
                "INSERT INTO calendar_events (title, type, start_date, end_date, description, projectid) VALUES (?, ?, ?, ?, ?, ?)",
                [title, event_type, start_date, end_date or None, description or '', int(projectid) if projectid else None]
            )
            return {"success": True, "msg": "Calendar event scheduled."}

        elif action == 'get_resumes':
            check_auth('hr')
            return await db_all("""
                SELECT r.*, e.empname 
                FROM resumes r
                LEFT JOIN employees e ON r.empid = e.empid
                ORDER BY r.resumeid DESC
            """)

        elif action == 'upload_resume_db':
            empid = body.get("empid")
            filename = body.get("filename")
            filepath = body.get("filepath")
            ats_score = body.get("ats_score")
            
            await db_run(
                "INSERT INTO resumes (empid, filename, filepath, uploaded_at, ats_score, status, version) VALUES (?, ?, ?, datetime('now', 'localtime'), ?, 'approved', 1)",
                [int(empid), filename, filepath, int(ats_score or 70)]
            )
            return {"success": True, "msg": "Resume cataloged successfully."}

        elif action == 'get_communication_broadcasts':
            return await db_all("SELECT * FROM communication_broadcasts ORDER BY broadcastid DESC")

        elif action == 'send_broadcast':
            check_auth('hr')
            title = body.get("title")
            content = body.get("content")
            b_type = body.get("type")
            sender = user.get("fullname") if user else 'HR Manager'
            
            await db_run(
                "INSERT INTO communication_broadcasts (title, content, type, sent_by, sent_at) VALUES (?, ?, ?, ?, datetime('now', 'localtime'))",
                [title, content, b_type, sender]
            )
            return {"success": True, "msg": "Broadcast dispatched."}

        elif action == 'get_performance_data':
            check_auth('hr')
            return await db_all("""
                SELECT r.*, 
                       CASE 
                         WHEN r.target_type = 'employee' OR r.target_type = 'teamhead' THEN (SELECT empname FROM employees WHERE empid = r.target_id)
                         ELSE 'Engineering' 
                       END as targetName
                FROM performance_reviews r
                ORDER BY r.reviewid DESC
            """)

        elif action in ('add_performance_review', 'submit_performance_review'):
            check_auth('hr')
            target_id = body.get("target_id")
            target_type = body.get("target_type")
            rating = body.get("rating")
            period = body.get("period")
            feedback = body.get("feedback")
            reviewer = user.get("fullname") if user else 'HR Manager'
            
            await db_run(
                "INSERT INTO performance_reviews (target_id, target_type, rating, period, feedback, reviewed_by, reviewed_at) VALUES (?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))",
                [int(target_id), target_type, float(rating), period, feedback or '', reviewer]
            )
            return {"success": True, "msg": "Performance evaluation submitted."}

        # ─── MASTER DATA ──────────────────────────────────────────────
        elif action == 'get_roles':
            return await db_all("SELECT * FROM roles ORDER BY roleid ASC")

        elif action == 'add_role':
            check_auth('admin')
            roledesc = body.get("roledesc")
            if not roledesc:
                return Response(content=json.dumps({"success": False, "msg": "Role description required."}), media_type="application/json", status_code=400)
            await db_run("INSERT INTO roles (roledesc) VALUES (?)", [roledesc.strip()])
            return {"success": True, "msg": "Role added successfully."}

        elif action == 'delete_role':
            check_auth('admin')
            role_id = request.query_params.get("id")
            await db_run("DELETE FROM roles WHERE roleid = ?", [role_id])
            return {"success": True, "msg": "Role deleted successfully."}

        elif action == 'get_workareas':
            return await db_all("SELECT * FROM workareas ORDER BY workareaid ASC")

        elif action == 'add_workarea':
            check_auth('admin')
            workareadesc = body.get("workareadesc")
            if not workareadesc:
                return Response(content=json.dumps({"success": False, "msg": "Work area description required."}), media_type="application/json", status_code=400)
            await db_run("INSERT INTO workareas (workareadesc) VALUES (?)", [workareadesc.strip()])
            return {"success": True, "msg": "Work Area added."}

        elif action == 'delete_workarea':
            check_auth('admin')
            wa_id = request.query_params.get("id")
            await db_run("DELETE FROM workareas WHERE workareaid = ?", [wa_id])
            return {"success": True, "msg": "Work Area deleted."}

        elif action == 'get_technologies':
            return await db_all("SELECT * FROM technologies ORDER BY techid ASC")

        elif action == 'add_technology':
            check_auth('admin')
            techdesc = body.get("techdesc")
            if not techdesc:
                return Response(content=json.dumps({"success": False, "msg": "Tech description required."}), media_type="application/json", status_code=400)
            await db_run("INSERT INTO technologies (techdesc) VALUES (?)", [techdesc.strip()])
            return {"success": True, "msg": "Technology added."}

        elif action == 'delete_technology':
            check_auth('admin')
            tech_id = request.query_params.get("id")
            await db_run("DELETE FROM technologies WHERE techid = ?", [tech_id])
            return {"success": True, "msg": "Technology deleted."}

        # ─── EMPLOYEES & PROFILES ─────────────────────────────────────
        elif action == 'get_employees':
            return await db_all("SELECT e.*, r.roledesc as roleName FROM employees e LEFT JOIN roles r ON e.roleid = r.roleid ORDER BY e.empid DESC")

        elif action == 'get_employee':
            emp_id = request.query_params.get("id")
            emp = await db_get("SELECT e.*, r.roledesc as roleName FROM employees e LEFT JOIN roles r ON e.roleid = r.roleid WHERE e.empid = ?", [emp_id])
            if not emp:
                return Response(content=json.dumps({"success": False, "msg": "Employee not found."}), media_type="application/json", status_code=404)
            return emp

        elif action == 'add_employee':
            check_auth('hr')
            empname = body.get("empname")
            email = body.get("email")
            phone = body.get("phone")
            doj = body.get("doj")
            department = body.get("department")
            designation = body.get("designation")
            roleid = body.get("roleid")
            
            if not empname or not email or not roleid:
                return Response(content=json.dumps({"success": False, "msg": "Name, email, and role are required."}), media_type="application/json", status_code=400)
                
            initials = "".join([n[0] for n in empname.split(" ") if n]).upper()[:2]
            
            async with aiosqlite.connect(DB_PATH) as db:
                db.row_factory = aiosqlite.Row
                async with db.execute(
                    "INSERT INTO employees (empname, email, phone, doj, department, designation, avatar, roleid) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                    [empname.strip(), email.strip(), phone or None, doj or None, department or None, designation or None, initials, int(roleid)]
                ) as cursor:
                    empid = cursor.lastrowid
                    
                userid_new = f"emp_{str(empid).zfill(3)}"
                plain_pass = "abc@123"
                hashed_pass = get_hash(plain_pass)
                
                await db.execute(
                    "INSERT INTO users (userid, password, temp_password, fullname, role, empid) VALUES (?, ?, ?, ?, 'employee', ?)",
                    [userid_new, hashed_pass, plain_pass, empname.strip(), empid]
                )
                
                msg = f"Welcome {empname}! Your employee account credentials are: User ID: {userid_new} | Pass: {plain_pass}. Change your password on first login."
                await db.execute(
                    "INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) VALUES (?, 'hr_manager', 'HR Manager', '🔑 Account Created', ?, 'info', datetime('now', 'localtime'))",
                    [userid_new, msg]
                )
                await db.commit()
                
            return {"success": True, "msg": f"Employee added. User ID: {userid_new}", "empid": empid}

        elif action == 'delete_employee':
            check_auth('admin')
            emp_id = request.query_params.get("id")
            await db_run("DELETE FROM employees WHERE empid = ?", [emp_id])
            return {"success": True, "msg": "Employee profile deleted."}

        elif action == 'get_employee_profiles':
            empid = request.query_params.get("empid")
            return await db_all("""
                SELECT p.*, r.roledesc as roleName, w.workareadesc as areaName, t.techdesc as techName 
                FROM empprofiles p 
                LEFT JOIN roles r ON p.roleid = r.roleid 
                LEFT JOIN workareas w ON p.workareaid = w.workareaid 
                LEFT JOIN technologies t ON p.techid = t.techid 
                WHERE p.empid = ?
            """, [empid])

        elif action == 'add_skill_profile':
            empid = body.get("empid")
            roleid = body.get("roleid")
            workareaid = body.get("workareaid")
            techid = body.get("techid")
            wa_skill_lvl = body.get("wa_skill_lvl")
            tech_skill_lvl = body.get("tech_skill_lvl")
            exp = body.get("exp")
            
            if not user or (str(user.get("empid")) != str(empid) and user.get("role") not in ('hr', 'admin')):
                return Response(content=json.dumps({"success": False, "msg": "Access forbidden."}), media_type="application/json", status_code=403)
                
            dup = await db_get("SELECT memberid FROM empprofiles WHERE empid = ? AND roleid = ? AND workareaid = ? AND techid = ?", [empid, roleid, workareaid, techid])
            if dup:
                return Response(content=json.dumps({"success": False, "msg": "This exact competency combination already exists in the profile."}), media_type="application/json", status_code=400)
                
            await db_run(
                "INSERT INTO empprofiles (empid, roleid, workareaid, techid, wa_skill_lvl, tech_skill_lvl, exp) VALUES (?, ?, ?, ?, ?, ?, ?)",
                [int(empid), int(roleid), int(workareaid), int(techid), float(wa_skill_lvl), float(tech_skill_lvl), int(exp)]
            )
            return {"success": True, "msg": "Competency skill profile added."}

        elif action == 'delete_skill_profile':
            member_id = request.query_params.get("id")
            prof = await db_get("SELECT empid FROM empprofiles WHERE memberid = ?", [member_id])
            if not prof:
                return Response(content=json.dumps({"success": False, "msg": "Profile not found."}), media_type="application/json", status_code=404)
                
            if not user or (str(user.get("empid")) != str(prof.get("empid")) and user.get("role") not in ('hr', 'admin')):
                return Response(content=json.dumps({"success": False, "msg": "Access forbidden."}), media_type="application/json", status_code=403)
                
            await db_run("DELETE FROM empprofiles WHERE memberid = ?", [member_id])
            return {"success": True, "msg": "Skill profile entry removed."}

        elif action == 'get_certs':
            empid = request.query_params.get("empid")
            status = request.query_params.get("status", "approved")
            return await db_all("SELECT * FROM certifications WHERE empid = ? AND status = ? ORDER BY certid DESC", [empid, status])

        elif action == 'get_experiences':
            empid = request.query_params.get("empid")
            status = request.query_params.get("status", "approved")
            return await db_all("SELECT * FROM experiences WHERE empid = ? AND status = ? ORDER BY expid DESC", [empid, status])

        # ─── PROJECTS & PROPOSALS ─────────────────────────────────────
        elif action == 'get_public_projects':
            return await db_all("SELECT * FROM projects WHERE status IN ('active', 'completed') ORDER BY projectid DESC")

        elif action == 'get_projects':
            return await db_all("""
                SELECT p.*, e.empname as teamHeadName, t.teamname, u.userid as teamHeadUserId
                FROM projects p 
                LEFT JOIN employees e ON p.team_head_empid = e.empid 
                LEFT JOIN users u ON e.empid = u.empid
                LEFT JOIN teams t ON p.teamid = t.teamid 
                ORDER BY p.projectid DESC
            """)

        elif action == 'get_project_audit_logs':
            projectid = request.query_params.get("projectid")
            return await db_all("SELECT * FROM audit_logs WHERE projectid = ? ORDER BY timestamp DESC", [projectid])

        elif action == 'create_project':
            check_auth('hr')
            name = body.get("name")
            client = body.get("client")
            description = body.get("description")
            topic = body.get("topic")
            startdate = body.get("startdate")
            enddate = body.get("enddate")
            max_employees = body.get("max_employees", 10)
            skills = body.get("skills", [])
            client_phone = body.get("client_phone")
            client_email = body.get("client_email")
            client_address = body.get("client_address")
            auto_assign_head = body.get("auto_assign_head", False)
            
            if not name or not client:
                return Response(content=json.dumps({"success": False, "msg": "Project name and client name are required."}), media_type="application/json", status_code=400)
                
            hr_name = user.get("fullname") if user else 'HR Manager'
            
            async with aiosqlite.connect(DB_PATH) as db:
                db.row_factory = aiosqlite.Row
                async with db.execute(
                    "INSERT INTO projects (name, client, description, topic, status, startdate, enddate, hrid, max_employees, client_phone, client_email, client_address, createdAt) VALUES (?, ?, ?, ?, 'planning', ?, ?, 'hr_manager', ?, ?, ?, ?, date('now'))",
                    [name.strip(), client.strip(), description or None, topic or None, startdate or None, enddate or None, int(max_employees), client_phone or None, client_email or None, client_address or None]
                ) as cursor:
                    projectid = cursor.lastrowid
                    
                if skills and isinstance(skills, list):
                    for s in skills:
                        await db.execute(
                            "INSERT INTO project_skills (projectid, roleid, workareaid, techid, count, exp, wa_skill_lvl, tech_skill_lvl) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                            [projectid, int(s.get("roleid")), int(s.get("workareaid")), int(s.get("techid")), int(s.get("count", 1)), int(s.get("exp", 1)), float(s.get("wa_skill_lvl", 7.0)), float(s.get("tech_skill_lvl", 7.0))]
                        )
                        
                await db.execute(
                    "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Project Created', ?, ?, datetime('now', 'localtime'))",
                    [projectid, hr_name, f"Project proposed/created with max employee size: {max_employees}"]
                )
                
                auto_assigned_th = None
                
                if auto_assign_head:
                    # NLP requirements extraction
                    desc = f"{name} {description or ''} {topic or ''}".lower()
                    matrix = []
                    techs = []
                    
                    if any(k in desc for k in ('python', 'ml', 'ai', 'data', 'model', 'clustering')):
                        matrix.append({"role": "AI-ML Engineer", "tech": "Python / PyTorch", "count": 1, "exp": 4, "wa_lvl": 8.0, "tech_lvl": 8.5})
                        techs.extend(["Python", "PyTorch", "scikit-learn"])
                    if any(k in desc for k in ('react', 'frontend', 'web', 'ui', 'ux', 'design')):
                        matrix.append({"role": "UI-UX Designer", "tech": "React / Figma", "count": 1, "exp": 3, "wa_lvl": 7.5, "tech_lvl": 7.8})
                        techs.extend(["React.js", "Figma", "CSS3"])
                    if any(k in desc for k in ('node', 'backend', 'api', 'database', 'sqlite', 'sql', 'server')):
                        matrix.append({"role": "Backend Developer", "tech": "Node.js / Express", "count": 2, "exp": 4, "wa_lvl": 8.0, "tech_lvl": 8.2})
                        techs.extend(["Node.js", "Express.js", "SQLite"])
                    if any(k in desc for k in ('cloud', 'aws', 'devops', 'docker', 'deploy', 'ci/cd')):
                        matrix.append({"role": "DevOps Engineer", "tech": "AWS / Docker", "count": 1, "exp": 5, "wa_lvl": 8.5, "tech_lvl": 8.7})
                        techs.extend(["AWS", "Docker", "CI/CD"])
                    if any(k in desc for k in ('mobile', 'app', 'android', 'ios', 'react native', 'flutter')):
                        matrix.append({"role": "Mobile Developer", "tech": "React Native", "count": 1, "exp": 3, "wa_lvl": 7.5, "tech_lvl": 8.0})
                        techs.extend(["React Native", "Expo"])
                    if any(k in desc for k in ('security', 'cyber', 'penetration', 'hack', 'auth')):
                        matrix.append({"role": "Security Specialist", "tech": "OWASP / JWT", "count": 1, "exp": 5, "wa_lvl": 8.0, "tech_lvl": 9.0})
                        techs.extend(["JWT Auth", "OWASP Security"])
                    if any(k in desc for k in ('test', 'qa', 'jest', 'cypress', 'selenium')):
                        matrix.append({"role": "QA Engineer", "tech": "Jest / Cypress", "count": 1, "exp": 2, "wa_lvl": 7.0, "tech_lvl": 7.5})
                        techs.extend(["Jest", "Cypress"])
                        
                    if not matrix:
                        matrix.append({"role": "Backend Developer", "tech": "Node.js", "count": 1, "exp": 3, "wa_lvl": 7.5, "tech_lvl": 7.8})
                        matrix.append({"role": "Frontend Developer", "tech": "React.js", "count": 1, "exp": 2, "wa_lvl": 7.0, "tech_lvl": 7.5})
                        techs.extend(["Node.js", "React.js", "SQLite"])
                        
                    complexity = 'High' if len(desc) > 300 or len(matrix) >= 4 else ('Medium' if len(matrix) >= 2 else 'Low')
                    est_team_size = sum(x["count"] for x in matrix)
                    est_duration = '12 weeks' if complexity == 'High' else ('8 weeks' if complexity == 'Medium' else '4 weeks')
                    confidence = random.randint(88, 98)
                    
                    result_obj = {
                        "complexity": complexity,
                        "duration": est_duration,
                        "teamSize": est_team_size,
                        "confidence": confidence,
                        "techs": techs,
                        "matrix": matrix
                    }
                    
                    await db.execute("UPDATE projects SET analysis_result = ?, status = 'planning' WHERE projectid = ?", [json.dumps(result_obj), projectid])
                    await db.execute(
                        "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'AI Analysis Completed', ?, ?, datetime('now', 'localtime'))",
                        [projectid, user.get("userid") if user else 'hr_manager', f"AI Requirement analysis completed. Complexity: {complexity}, Team: {est_team_size}"]
                    )
                    
                    # Recommend and auto-assign Team Head
                    occupied_members = [r[0] for r in await db.execute_fetchall("""
                        SELECT DISTINCT tm.empid FROM team_members tm 
                        INNER JOIN teams t ON tm.teamid = t.teamid 
                        INNER JOIN projects p ON t.projectid = p.projectid 
                        WHERE p.status = 'active'
                    """)]
                    occupied_heads = [r[0] for r in await db.execute_fetchall("""
                        SELECT DISTINCT team_head_empid FROM projects 
                        WHERE status = 'active' AND team_head_empid IS NOT NULL
                    """)]
                    occupied = list(set(occupied_members + occupied_heads))
                    
                    emp_query = "SELECT empid, empname, designation, department, email, avatar, roleid FROM employees"
                    emp_params = []
                    if occupied:
                        emp_query += f" WHERE empid NOT IN ({','.join(['?' for _ in occupied])})"
                        emp_params = occupied
                        
                    employees_list = [dict(r) for r in await db.execute_fetchall(emp_query, emp_params)]
                    
                    if employees_list:
                        techs_list = [dict(r) for r in await db.execute_fetchall("SELECT techid, techdesc FROM technologies")]
                        matched_tech_ids = [t["techid"] for t in techs_list if t["techdesc"].lower() in desc]
                        
                        if not matched_tech_ids:
                            matched_tech_ids = [r[0] for r in await db.execute_fetchall("SELECT techid FROM project_skills WHERE projectid = ?", [projectid])]
                            
                        # Batch fetch
                        all_profiles = [dict(r) for r in await db.execute_fetchall("SELECT * FROM empprofiles")]
                        profiles_map = {}
                        for p in all_profiles:
                            emp_id = p["empid"]
                            if emp_id not in profiles_map:
                                profiles_map[emp_id] = []
                            profiles_map[emp_id].append(p)
                            
                        cert_counts = [dict(r) for r in await db.execute_fetchall("SELECT empid, COUNT(*) as count FROM certifications WHERE status = 'approved' GROUP BY empid")]
                        certs_map = {c["empid"]: c["count"] for c in cert_counts}
                        
                        w1_counts = [dict(r) for r in await db.execute_fetchall("""
                            SELECT tm.empid, COUNT(*) as count 
                            FROM team_members tm 
                            INNER JOIN teams t ON tm.teamid = t.teamid 
                            INNER JOIN projects p ON t.projectid = p.projectid 
                            WHERE p.status = 'active' 
                            GROUP BY tm.empid
                        """)]
                        w1_map = {w["empid"]: w["count"] for w in w1_counts}
                        
                        w2_counts = [dict(r) for r in await db.execute_fetchall("""
                            SELECT team_head_empid as empid, COUNT(*) as count 
                            FROM projects 
                            WHERE status = 'active' AND team_head_empid IS NOT NULL 
                            GROUP BY team_head_empid
                        """)]
                        w2_map = {w["empid"]: w["count"] for w in w2_counts}
                        
                        candidate_scores = []
                        for emp in employees_list:
                            emp_id = emp["empid"]
                            emp_profiles = profiles_map.get(emp_id, [])
                            
                            skill_match_score = 0
                            total_skill_rate = 0
                            num_skills = 0
                            max_exp = 0
                            
                            for prof in emp_profiles:
                                total_skill_rate += float(prof["tech_skill_lvl"]) + float(prof["wa_skill_lvl"])
                                num_skills += 2
                                if prof["exp"] > max_exp:
                                    max_exp = prof["exp"]
                                if prof["techid"] in matched_tech_ids:
                                    skill_match_score += float(prof["tech_skill_lvl"]) * 1.5
                                    
                            avg_skill_rate = total_skill_rate / num_skills if num_skills > 0 else 0
                            cert_count = certs_map.get(emp_id, 0)
                            
                            desig_weight = 0
                            desig_lower = (emp.get("designation") or '').lower()
                            if any(k in desig_lower for k in ('lead', 'head', 'principal')):
                                desig_weight = 5
                            elif 'senior' in desig_lower:
                                desig_weight = 3
                                
                            workload = w1_map.get(emp_id, 0) + w2_map.get(emp_id, 0)
                            
                            score = skill_match_score + (avg_skill_rate * 0.8) + (max_exp * 0.6) + (cert_count * 1.2) + desig_weight
                            
                            candidate_scores.append({
                                **emp,
                                "score": round(score, 2),
                                "certs_count": cert_count,
                                "max_exp": max_exp,
                                "workload": workload,
                                "matched_skills_count": len([p for p in emp_profiles if p["techid"] in matched_tech_ids])
                            })
                            
                        candidate_scores.sort(key=lambda x: x["score"], reverse=True)
                        
                        if candidate_scores:
                            top_pick = candidate_scores[0]
                            auto_assigned_th = top_pick
                            
                            await db.execute("UPDATE projects SET team_head_empid = ?, max_employees = ?, status = 'awaiting_team' WHERE projectid = ?", [top_pick["empid"], int(max_employees), projectid])
                            new_hash = get_hash('abc@123')
                            await db.execute("UPDATE users SET role = 'team_head', password = ?, temp_password = ? WHERE empid = ?", [new_hash, 'abc@123', top_pick["empid"]])
                            
                            notify_userid = f"emp_{str(top_pick['empid']).zfill(3)}"
                            msg = f"You have been selected as the Team Head for project '{name.strip()}'. Max employees: {max_employees}. Log in and proceed to recruit members."
                            await db.execute(
                                """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
                                   VALUES (?, 'hr_manager', 'HR Manager', '🎯 Selected as Team Head', ?, 'team_assignment', datetime('now', 'localtime'))""",
                                [notify_userid, msg]
                            )
                            
                            await db.execute(
                                "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Team Head Assigned', ?, ?, datetime('now', 'localtime'))",
                                [projectid, hr_name, f"Employee {top_pick['empname']} automatically assigned as Team Head via AI on project creation."]
                            )
                await db.commit()
                
            status_msg = f"Project created and {auto_assigned_th['empname']} auto-assigned as Team Head!" if auto_assigned_th else "Project created successfully."
            
            return {
                "success": True, 
                "msg": status_msg, 
                "projectid": projectid, 
                "autoAssignedTH": auto_assigned_th
            }

        elif action == 'update_project':
            check_auth('hr')
            projectid = body.get("projectid")
            name = body.get("name")
            client = body.get("client")
            description = body.get("description")
            topic = body.get("topic")
            startdate = body.get("startdate")
            enddate = body.get("enddate")
            status = body.get("status")
            
            await db_run(
                "UPDATE projects SET name = ?, client = ?, description = ?, topic = ?, startdate = ?, enddate = ?, status = ? WHERE projectid = ?",
                [name, client, description, topic, startdate, enddate, status, int(projectid)]
            )
            return {"success": True, "msg": "Project details updated."}

        elif action == 'get_my_project':
            empid = request.query_params.get("empid")
            user_row = await db_get("SELECT role FROM users WHERE empid = ?", [empid])
            if user_row and user_row.get("role") == 'team_head':
                return await db_all("""
                    SELECT p.*, t.teamname, t.team_username 
                    FROM projects p 
                    LEFT JOIN teams t ON p.teamid = t.teamid 
                    WHERE p.team_head_empid = ? 
                    ORDER BY p.projectid DESC
                """, [empid])
            return await db_all("""
              SELECT tm.teamid, t.teamname, tm.distance, p.*, r.roledesc as roleName 
              FROM team_members tm 
              INNER JOIN teams t ON tm.teamid = t.teamid 
              INNER JOIN projects p ON t.projectid = p.projectid 
              INNER JOIN empprofiles ep ON tm.memberid = ep.memberid 
              INNER JOIN roles r ON ep.roleid = r.roleid 
              WHERE tm.empid = ?
            """, [empid])

        elif action == 'get_client_projects':
            client_userid = request.query_params.get("client_userid")
            return await db_all("SELECT * FROM projects WHERE client_userid = ? ORDER BY projectid DESC", [client_userid])

        elif action == 'create_client_project':
            name = body.get("name")
            description = body.get("description")
            topic = body.get("topic")
            startdate = body.get("startdate")
            enddate = body.get("enddate")
            client_userid = body.get("client_userid")
            client_name = body.get("client_name")
            
            if not name or not client_userid:
                return Response(content=json.dumps({"success": False, "msg": "Project details missing."}), media_type="application/json", status_code=400)
                
            async with aiosqlite.connect(DB_PATH) as db:
                async with db.execute(
                    "INSERT INTO projects (name, client, client_userid, description, topic, status, startdate, enddate, createdAt) VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, date('now'))",
                    [name.strip(), client_name.strip(), client_userid, description or None, topic or None, startdate or None, enddate or None]
                ) as cursor:
                    projectid = cursor.lastrowid
                    
                msg = f"Client '{client_name}' submitted a new project proposal: '{name}'. Review and click Accept or Reject."
                payload_str = json.dumps({"projectid": projectid, "name": name, "msg": msg})
                
                await db.execute(
                    """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
                     VALUES ('hr_manager', ?, ?, '📋 New Project Proposal', ?, 'project_proposal', datetime('now', 'localtime'))""",
                    [client_userid, client_name, payload_str]
                )
                await db.commit()
                
            return {"success": True, "msg": "Project proposal submitted.", "projectid": projectid}

        elif action == 'reject_client_project':
            check_auth('hr')
            projectid = body.get("projectid")
            notifid = body.get("notifid")
            if not projectid or not notifid:
                return Response(content=json.dumps({"success": False, "msg": "Missing IDs."}), media_type="application/json", status_code=400)
                
            async with aiosqlite.connect(DB_PATH) as db:
                await db.execute("UPDATE projects SET status = 'rejected' WHERE projectid = ?", [int(projectid)])
                await db.execute("UPDATE notifications SET is_read = 1 WHERE notifid = ?", [int(notifid)])
                
                proj = await db_get("SELECT * FROM projects WHERE projectid = ?", [int(projectid)])
                if proj and proj.get("client_userid"):
                    await db.execute(
                        """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
                           VALUES (?, 'hr_manager', 'HR Manager', '❌ Project Rejection Notice', ?, 'project_rejection', datetime('now', 'localtime'))""",
                        [proj["client_userid"], f"Your project proposal '{proj['name']}' has been rejected by HR Manager."]
                    )
                await db.commit()
            return {"success": True, "msg": "Project proposal rejected."}

        elif action == 'accept_client_project':
            check_auth('hr')
            projectid = body.get("projectid")
            notifid = body.get("notifid")
            enddate = body.get("enddate")
            max_employees = body.get("max_employees", 10)
            
            if not projectid or not notifid or not enddate:
                return Response(content=json.dumps({"success": False, "msg": "Timeline end date is required."}), media_type="application/json", status_code=400)
                
            hr_name = user.get("fullname") if user else 'HR Manager'
            
            async with aiosqlite.connect(DB_PATH) as db:
                db.row_factory = aiosqlite.Row
                proj = await db_get("SELECT * FROM projects WHERE projectid = ?", [int(projectid)])
                if not proj:
                    return Response(content=json.dumps({"success": False, "msg": "Project not found."}), media_type="application/json", status_code=404)
                    
                desc = f"{proj['name']} {proj.get('topic') or ''} {proj.get('description') or ''}".lower()
                matrix = []
                
                # 1. Map keyword to roles
                if any(k in desc for k in ('python', 'ml', 'ai', 'data', 'model', 'clustering', 'tensorflow', 'pytorch', 'nlp')):
                    matrix.append({
                        "roleid": 9, "roleName": "Data Scientist",
                        "workareaid": 9, "areaName": "Data Analysis",
                        "techid": 14, "techName": "TensorFlow / ML",
                        "count": 1, "exp": 4, "wa_skill_lvl": 8.0, "tech_skill_lvl": 8.5
                    })
                if any(k in desc for k in ('react', 'frontend', 'web', 'ui', 'ux', 'design', 'figma', 'html', 'css', 'styling')):
                    matrix.append({
                        "roleid": 2, "roleName": "UI/UX Designer",
                        "workareaid": 2, "areaName": "UI/UX Design",
                        "techid": 4, "techName": "JavaScript / TypeScript",
                        "count": 1, "exp": 3, "wa_skill_lvl": 7.5, "tech_skill_lvl": 7.8
                    })
                    matrix.append({
                        "roleid": 3, "roleName": "Frontend Developer",
                        "workareaid": 3, "areaName": "Frontend Development",
                        "techid": 5, "techName": "React.js",
                        "count": 1, "exp": 3, "wa_skill_lvl": 7.5, "tech_skill_lvl": 8.0
                    })
                if any(k in desc for k in ('node', 'backend', 'api', 'database', 'sqlite', 'sql', 'server', 'laravel', 'php', 'django')):
                    if 'php' in desc or 'laravel' in desc:
                        matrix.append({
                            "roleid": 4, "roleName": "Backend Developer",
                            "workareaid": 4, "areaName": "Backend Development",
                            "techid": 8, "techName": "PHP / Laravel",
                            "count": 1, "exp": 4, "wa_skill_lvl": 8.0, "tech_skill_lvl": 8.2
                        })
                    else:
                        matrix.append({
                            "roleid": 4, "roleName": "Backend Developer",
                            "workareaid": 4, "areaName": "Backend Development",
                            "techid": 7, "techName": "Node.js",
                            "count": 1, "exp": 4, "wa_skill_lvl": 8.0, "tech_skill_lvl": 8.2
                        })
                if any(k in desc for k in ('cloud', 'aws', 'devops', 'docker', 'deploy', 'ci/cd', 'kubernetes')):
                    matrix.append({
                        "roleid": 7, "roleName": "DevOps Engineer",
                        "workareaid": 7, "areaName": "DevOps & Deployment",
                        "techid": 12, "techName": "Docker / Kubernetes",
                        "count": 1, "exp": 5, "wa_skill_lvl": 8.5, "tech_skill_lvl": 8.7
                    })
                if any(k in desc for k in ('mobile', 'app', 'android', 'ios', 'react native', 'flutter')):
                    matrix.append({
                        "roleid": 10, "roleName": "Mobile Developer",
                        "workareaid": 8, "areaName": "Mobile Development",
                        "techid": 9, "techName": "Flutter / Dart",
                        "count": 1, "exp": 3, "wa_skill_lvl": 7.5, "tech_skill_lvl": 8.0
                    })
                if any(k in desc for k in ('test', 'qa', 'jest', 'cypress', 'selenium', 'quality')):
                    matrix.append({
                        "roleid": 6, "roleName": "QA Engineer",
                        "workareaid": 6, "areaName": "Testing & QA",
                        "techid": 4, "techName": "JavaScript / TypeScript",
                        "count": 1, "exp": 2, "wa_skill_lvl": 7.0, "tech_skill_lvl": 7.5
                    })

                if len(matrix) == 0:
                    matrix.append({
                        "roleid": 4, "roleName": "Backend Developer",
                        "workareaid": 4, "areaName": "Backend Development",
                        "techid": 7, "techName": "Node.js",
                        "count": 1, "exp": 3, "wa_skill_lvl": 7.5, "tech_skill_lvl": 7.8
                    })
                    matrix.append({
                        "roleid": 3, "roleName": "Frontend Developer",
                        "workareaid": 3, "areaName": "Frontend Development",
                        "techid": 5, "techName": "React.js",
                        "count": 1, "exp": 2, "wa_skill_lvl": 7.0, "tech_skill_lvl": 7.5
                    })

                active_heads_rows = await db_all("SELECT DISTINCT team_head_empid FROM projects WHERE status = 'active' AND team_head_empid IS NOT NULL")
                active_heads = [r["team_head_empid"] for r in active_heads_rows]
                
                all_heads = await db_all("""
                    SELECT e.empid, e.empname, e.designation, e.department, e.email,
                           COALESCE(p.rating, 8.0) as rating,
                           (SELECT COUNT(*) FROM certifications WHERE empid = e.empid AND status = 'approved') as certsCount
                    FROM employees e
                    LEFT JOIN (
                      SELECT target_id, AVG(rating) as rating 
                      FROM performance_reviews 
                      WHERE target_type = 'teamhead' OR target_type = 'employee'
                      GROUP BY target_id
                    ) p ON e.empid = p.target_id
                """)
                
                ranked_heads = []
                for h in all_heads:
                    empid = h["empid"]
                    is_active_head = empid in active_heads
                    
                    profiles_rows = await db_all("SELECT techid FROM empprofiles WHERE empid = ?", [empid])
                    user_techs = [p["techid"] for p in profiles_rows]
                    matched_tech_count = sum(1 for m in matrix if m["techid"] in user_techs)
                    
                    score = float(h["rating"]) * 2.0 + float(h["certsCount"]) * 1.5 + matched_tech_count * 3.0
                    if is_active_head:
                        score -= 5.0
                        
                    desig_lower = (h["designation"] or '').lower()
                    if any(x in desig_lower for x in ('lead', 'head', 'manager', 'senior')):
                        score += 4.0
                        
                    ranked_heads.append({
                        "empid": empid,
                        "empname": h["empname"],
                        "score": score
                    })
                    
                ranked_heads.sort(key=lambda x: x["score"], reverse=True)
                if not ranked_heads:
                    return Response(content=json.dumps({"success": False, "msg": "No Team Head candidates found."}), media_type="application/json", status_code=400)
                    
                selected_th = ranked_heads[0]
                team_head_empid = selected_th["empid"]

                # Update existing project
                await db.execute(
                    "UPDATE projects SET status = 'awaiting_team', enddate = ?, max_employees = ?, team_head_empid = ?, hrid = 'hr_manager' WHERE projectid = ?",
                    [enddate, int(max_employees), team_head_empid, int(projectid)]
                )
                
                # Insert project skills
                for s in matrix:
                    await db.execute(
                        """INSERT INTO project_skills (projectid, roleid, workareaid, techid, count, exp, wa_skill_lvl, tech_skill_lvl) 
                           VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                        [int(projectid), int(s["roleid"]), int(s["workareaid"]), int(s["techid"]), 
                         int(s.get("count", 1)), int(s.get("exp", 1)), float(s.get("wa_skill_lvl", 7.0)), float(s.get("tech_skill_lvl", 7.0))]
                    )
                    
                # Update team head role to 'team_head' (preserve existing employee credentials)
                await db.execute("UPDATE users SET role = 'team_head' WHERE empid = ?", [team_head_empid])
                
                # Notify Team Head using existing employee userid & password
                th_user_row = await db.fetch_one("SELECT userid, temp_password FROM users WHERE empid = ?", [team_head_empid])
                th_userid = th_user_row["userid"] if th_user_row else f"emp_{str(team_head_empid).zfill(3)}"
                th_pass = th_user_row["temp_password"] if (th_user_row and th_user_row.get("temp_password")) else "abc@123"
                th_msg = (f"🎉 Congratulations! You have been assigned as the Team Head for project '{proj['name'].strip()}'.\n\n"
                          f"🔑 Team Leader Portal Login Details:\n"
                          f"- User ID: {th_userid}\n"
                          f"- Password: {th_pass}\n\n"
                          f"📋 Project Details:\n"
                          f"- Title: {proj['name'].strip()}\n"
                          f"- Domain: {proj.get('topic') or 'General'}\n"
                          f"- Description: {proj.get('description') or 'No description provided.'}\n"
                          f"- Timeline: {proj.get('startdate') or 'Immediate'} to {enddate}\n"
                          f"- Maximum Resource Team Limit: {max_employees} developers.\n\n"
                          f"Please log in to your Team Leader Portal using the credentials above to run requirements analysis, match compatible benched employees, and assemble your team.")
                await db.execute(
                    """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid) 
                       VALUES (?, 'hr_manager', 'HR Manager', '🎯 Selected as Team Head', ?, 'team_assignment', datetime('now', 'localtime'), ?)""",
                    [th_userid, th_msg, int(projectid)]
                )

                # Notify client
                if proj.get("client_userid"):
                    await db.execute(
                        """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid) 
                           VALUES (?, 'hr_manager', 'HR Manager', '🟢 Project Approved Notice', ?, 'project_acceptance', datetime('now', 'localtime'), ?)""",
                        [proj["client_userid"], f"Your project proposal '{proj['name']}' has been accepted by HR and is now transitioning to team recruitment under assigned Team Head {selected_th['empname']}.", int(projectid)]
                    )

                # Mark notification read
                await db.execute("UPDATE notifications SET is_read = 1 WHERE notifid = ?", [int(notifid)])
                
                # Audit logs
                await db.execute("INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Project Approved', ?, ?, datetime('now', 'localtime'))", [int(projectid), hr_name, "Project proposal approved by HR Manager."])
                await db.execute("INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Team Head Assigned', ?, ?, datetime('now', 'localtime'))", [int(projectid), hr_name, "Team Head assigned via auto-assignment."])
                
                await db.commit()
                
            return {"success": True, "msg": f"Project approved and Team Head {selected_th['empname']} assigned."}

        elif action == 'assign_project_team':
            check_auth('hr')
            projectid = body.get("projectid")
            teamid = body.get("teamid")
            if not projectid or not teamid:
                return Response(content=json.dumps({"success": False, "msg": "Missing project or team IDs."}), media_type="application/json", status_code=400)
                
            async with aiosqlite.connect(DB_PATH) as db:
                db.row_factory = aiosqlite.Row
                await db.execute("UPDATE projects SET teamid = ?, status = 'active' WHERE projectid = ?", [int(teamid), int(projectid)])
                await db.execute("UPDATE teams SET projectid = ? WHERE teamid = ?", [int(projectid), int(teamid)])
                
                members = await db_all("SELECT empid FROM team_members WHERE teamid = ?", [teamid])
                team = await db_get("SELECT teamname, team_username, plain_password FROM teams WHERE teamid = ?", [teamid])
                
                for m in members:
                    userid_m = f"emp_{str(m.get('empid')).zfill(3)}"
                    text_notif = f"You are assigned to Project. Team: {team.get('teamname')}. Login: User ID: {team.get('team_username')} | Pass: {team.get('plain_password')}"
                    await db.execute(
                        """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
                         VALUES (?, 'hr_manager', 'HR Manager', '🎯 Selected for Project', ?, 'team_assignment', datetime('now', 'localtime'))""",
                        [userid_m, text_notif]
                    )
                await db.commit()
            return {"success": True, "msg": "Team successfully assigned to project."}

        elif action == 'get_matching_candidates':
            criteria = body.get("criteria")
            if not criteria or not isinstance(criteria, list):
                return Response(content=json.dumps({"success": False, "msg": "Criteria list required."}), media_type="application/json", status_code=400)
            
            async with aiosqlite.connect(DB_PATH) as db:
                db.row_factory = aiosqlite.Row
                
                # Locked employees
                locked_rows = await db_all("SELECT DISTINCT employee_id FROM employee_project_lock WHERE status = 'locked' AND locked_until >= date('now')", [])
                locked_emp_ids = [r["employee_id"] for r in locked_rows]
                
                # Active team members
                active_rows = await db_all("SELECT empid FROM team_members", [])
                active_emp_ids = [r["empid"] for r in active_rows]
                
                groups = []
                for crit in criteria:
                    roleid = int(crit.get("roleid"))
                    waid = int(crit.get("workareaid"))
                    techid = int(crit.get("techid"))
                    count = int(crit.get("count", 1))
                    
                    ref_exp = float(crit.get("exp", 3.0))
                    ref_wa = float(crit.get("wa_skill_lvl", 7.0))
                    ref_tech = float(crit.get("tech_skill_lvl", 7.0))
                    
                    candidates = await db_all("""
                        SELECT p.*, e.empname, e.designation, e.department, e.avatar
                        FROM empprofiles p
                        INNER JOIN employees e ON p.empid = e.empid
                        WHERE p.roleid = ? AND p.workareaid = ? AND p.techid = ?
                    """, [roleid, waid, techid])
                    
                    processed = []
                    for c in candidates:
                        is_locked = c["empid"] in locked_emp_ids
                        is_active = c["empid"] in active_emp_ids
                        is_available = 1 if (not is_locked and not is_active) else 0
                        
                        distance = math.sqrt(
                            (c["exp"] - ref_exp) ** 2 +
                            (c["wa_skill_lvl"] - ref_wa) ** 2 +
                            (c["tech_skill_lvl"] - ref_tech) ** 2
                        )
                        
                        c_dict = dict(c)
                        c_dict["distance"] = round(distance, 4)
                        c_dict["is_available"] = is_available
                        processed.append(c_dict)
                    
                    # Sort: availability desc, distance asc
                    processed.sort(key=lambda x: (-x["is_available"], x["distance"]))
                    
                    groups.append({
                        "roleid": roleid,
                        "workareaid": waid,
                        "techid": techid,
                        "roleName": crit.get("roleName"),
                        "areaName": crit.get("areaName"),
                        "techName": crit.get("techName"),
                        "count": count,
                        "candidates": processed
                    })
            return {"success": True, "groups": groups}

        elif action == 'create_project_team':
            projectid = body.get("projectid")
            team_name = body.get("team_name")
            username = body.get("username")
            password = body.get("password")
            members = body.get("members")
            manual_note = body.get("manual_note")
            
            if not projectid or not team_name or not username or not password or not members or not isinstance(members, list):
                return Response(content=json.dumps({"success": False, "msg": "Required parameters missing."}), media_type="application/json", status_code=400)
            
            import bcrypt
            hashed_pass = bcrypt.hashpw(password.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
            
            async with aiosqlite.connect(DB_PATH) as db:
                db.row_factory = aiosqlite.Row
                
                project = await db_get("SELECT * FROM projects WHERE projectid = ?", [int(projectid)])
                if not project:
                    return Response(content=json.dumps({"success": False, "msg": "Project not found."}), media_type="application/json", status_code=404)
                
                enddate = project.get("enddate")
                lock_until = enddate if enddate else (datetime.date.today() + datetime.timedelta(days=90)).isoformat()
                
                # Insert team
                cursor = await db.execute(
                    "INSERT INTO teams (projectid, teamname, team_username, team_password, plain_password, createdAt) VALUES (?, ?, ?, ?, ?, date('now'))",
                    [int(projectid), team_name.strip(), username.strip(), hashed_pass, password.strip()]
                )
                tid = cursor.lastrowid
                
                # Update project
                await db.execute("UPDATE projects SET teamid = ?, status = 'active' WHERE projectid = ?", [tid, int(projectid)])
                
                # Log manual override HR comment
                if manual_note and manual_note.strip():
                    sender_id = session.get("userid") if session else "team_head"
                    sender_name = session.get("fullname") if session else "Team Head"
                    await db.execute(
                        "INSERT INTO project_hr_comments (projectid, sender_id, sender_name, content, timestamp) VALUES (?, ?, ?, ?, datetime('now', 'localtime'))",
                        [int(projectid), sender_id, sender_name, f"[Team Activation Justification]: {manual_note.strip()}"]
                    )
                
                for k, m in enumerate(members):
                    empid = int(m.get("empid"))
                    
                    profile = await db_get(
                        "SELECT memberid FROM empprofiles WHERE empid = ? AND roleid = ? AND workareaid = ? AND techid = ?",
                        [empid, int(m.get("roleid")), int(m.get("workareaid")), int(m.get("techid"))]
                    )
                    if not profile:
                        profile = await db_get("SELECT memberid FROM empprofiles WHERE empid = ? LIMIT 1", [empid])
                    
                    memberid = profile.get("memberid") if profile else None
                    
                    # Insert team member
                    await db.execute("INSERT INTO team_members (teamid, empid, memberid, distance) VALUES (?, ?, ?, 0.0)", [tid, empid, memberid])
                    
                    # Lock employee
                    await db.execute("INSERT INTO employee_project_lock (employee_id, project_id, locked_until, status) VALUES (?, ?, ?, 'locked')", [empid, int(projectid), lock_until])
                    
                    # Logins
                    login_id = f"{username.strip()}_{str(k + 1).zfill(3)}"
                    emp_details = await db_get("SELECT empname, email FROM employees WHERE empid = ?", [empid])
                    emp_name = emp_details.get("empname") if emp_details else f"Employee {empid}"
                    
                    await db.execute("DELETE FROM users WHERE role = 'team' AND empid = ?", [empid])
                    await db.execute("INSERT INTO users (userid, password, temp_password, fullname, role, empid, teamid) VALUES (?, ?, ?, ?, 'team', ?, ?)", [login_id, hashed_pass, password.strip(), emp_name, empid, tid])
                    
                    # Notification
                    emp_userid = f"emp_{str(empid).zfill(3)}"
                    from_id = session.get("userid") if session else "team_head"
                    from_name = session.get("fullname") if session else "Team Head"
                    await db.execute(
                        """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
                           VALUES (?, ?, ?, ?, ?, 'team_assignment', datetime('now', 'localtime'))""",
                        [emp_userid, from_id, from_name, f"🎯 Recruited to Team — {team_name}", f"You have been recruited to team '{team_name}' for project '{project.get('name')}'. Login ID: {login_id} | Pass: {password}"]
                    )
                    
                await db.commit()
            return {"success": True, "msg": f"Team \"{team_name}\" registered and activated successfully!", "teamid": tid}

        elif action == 'run_ai_auto_recruit':
            projectid = body.get("projectid")
            projectname = body.get("projectname")
            if not projectid:
                return Response(content=json.dumps({"success": False, "msg": "Project ID is required."}), media_type="application/json", status_code=400)
            
            async with aiosqlite.connect(DB_PATH) as db:
                db.row_factory = aiosqlite.Row
                
                project = await db_get("SELECT * FROM projects WHERE projectid = ?", [int(projectid)])
                if not project:
                    return Response(content=json.dumps({"success": False, "msg": "Project not found."}), media_type="application/json", status_code=404)
                
                if project.get("teamid"):
                    return Response(content=json.dumps({"success": False, "msg": "Team already allocated for this project."}), media_type="application/json", status_code=400)
                
                # Fetch requirements from project_skills
                reqs = await db_all("""
                    SELECT ps.*, r.roledesc as roleName, w.workareadesc as areaName, t.techdesc as techName
                    FROM project_skills ps
                    LEFT JOIN roles r ON ps.roleid = r.roleid
                    LEFT JOIN workareas w ON ps.workareaid = w.workareaid
                    LEFT JOIN technologies t ON ps.techid = t.techid
                    WHERE ps.projectid = ?
                """, [int(projectid)])
                
                if len(reqs) == 0:
                    desc = f"{project.get('name')} {project.get('description') or ''} {project.get('topic') or ''}".lower()
                    roles_list = await db_all("SELECT roleid, roledesc FROM roles")
                    techs_list = await db_all("SELECT techid, techdesc FROM technologies")
                    workareas_list = await db_all("SELECT workareaid, workareadesc FROM workareas")
                    
                    mappings = {
                        1: ["business", "analyst", "requirements", "flow", "use case"],
                        2: ["ui", "ux", "design", "figma", "wireframe", "css", "styling", "frontend"],
                        3: ["frontend", "react", "angular", "javascript", "typescript", "html", "css", "web app"],
                        4: ["backend", "java", "python", "node", "php", "sql", "database", "api", "rest"],
                        5: ["fullstack", "full stack", "react", "node", "mern", "web"],
                        6: ["testing", "qa", "quality", "selenium", "bug", "jest", "cypress"],
                        7: ["devops", "cloud", "aws", "docker", "kubernetes", "ci/cd", "pipeline"],
                        9: ["data", "ml", "machine learning", "python", "tensorflow", "ai", "analytics"],
                        10: ["mobile", "flutter", "dart", "ios", "android", "app"]
                    }
                    
                    for r_id_str, keywords in mappings.items():
                        roleid = int(r_id_str)
                        is_matched = any(kw in desc for kw in keywords)
                        
                        if is_matched:
                            matched_tech = None
                            if roleid == 3:
                                matched_tech = next((t for t in techs_list if t["techdesc"].lower() in ["react.js", "angular", "javascript / typescript"]), None)
                            elif roleid == 4:
                                matched_tech = next((t for t in techs_list if any(name in t["techdesc"].lower() for name in ["java", "python", "node.js", "php / laravel"]) and t["techdesc"].lower() in desc), None)
                                if not matched_tech:
                                    matched_tech = techs_list[0] if techs_list else None
                            elif roleid == 7:
                                matched_tech = next((t for t in techs_list if t["techdesc"].lower() in ["docker / kubernetes", "aws / azure"]), None)
                            elif roleid == 9:
                                matched_tech = next((t for t in techs_list if t["techdesc"].lower() in ["python core & algorithms", "r language"]), None)
                            elif roleid == 10:
                                matched_tech = next((t for t in techs_list if t["techdesc"].lower() in ["react native", "flutter", "swift"]), None)
                            
                            if not matched_tech and techs_list:
                                matched_tech = techs_list[0]
                                
                            role_row = next((r for r in roles_list if r["roleid"] == roleid), None)
                            role_name = role_row["roledesc"] if role_row else "Software Engineer"
                            
                            wa_row = next((w for w in workareas_list if role_name.lower() in w["workareadesc"].lower()), None)
                            if not wa_row and workareas_list:
                                wa_row = workareas_list[0]
                                
                            reqs.append({
                                "roleid": roleid,
                                "workareaid": wa_row["workareaid"] if wa_row else 1,
                                "techid": matched_tech["techid"] if matched_tech else 1,
                                "roleName": role_name,
                                "areaName": wa_row["workareadesc"] if wa_row else "Application Development",
                                "techName": matched_tech["techdesc"] if matched_tech else "React.js",
                                "count": 1,
                                "min_exp": 3.0,
                                "min_wa_skill": 7.0,
                                "min_tech_skill": 7.0
                            })
                
                if len(reqs) == 0:
                    reqs.append({
                        "roleid": 3,
                        "workareaid": 1,
                        "techid": 1,
                        "roleName": "Software Engineer",
                        "areaName": "Application Development",
                        "techName": "React.js",
                        "count": 1,
                        "min_exp": 2.0,
                        "min_wa_skill": 6.0,
                        "min_tech_skill": 6.0
                    })
                
                # Get locked and active ids
                locked_rows = await db_all("SELECT DISTINCT employee_id FROM employee_project_lock WHERE status = 'locked' AND locked_until >= date('now')", [])
                locked_emp_ids = [r["employee_id"] for r in locked_rows]
                
                active_rows = await db_all("SELECT empid FROM team_members", [])
                active_emp_ids = [r["empid"] for r in active_rows]
                
                auto_members = []
                used_member_profiles = []
                
                for crit in reqs:
                    roleid = int(crit["roleid"])
                    waid = int(crit["workareaid"])
                    techid = int(crit["techid"])
                    count = int(crit.get("count", 1))
                    
                    ref_exp = float(crit.get("min_exp", 3.0))
                    ref_wa = float(crit.get("min_wa_skill", 7.0))
                    ref_tech = float(crit.get("min_tech_skill", 7.0))
                    
                    candidates = await db_all("""
                        SELECT p.*, e.empname, e.designation, e.department, e.avatar
                        FROM empprofiles p
                        INNER JOIN employees e ON p.empid = e.empid
                        WHERE p.roleid = ? AND p.workareaid = ? AND p.techid = ?
                    """, [roleid, waid, techid])
                    
                    benched = []
                    for c in candidates:
                        if c["empid"] not in locked_emp_ids and c["empid"] not in active_emp_ids and c["memberid"] not in used_member_profiles:
                            distance = math.sqrt(
                                (c["exp"] - ref_exp) ** 2 +
                                (c["wa_skill_lvl"] - ref_wa) ** 2 +
                                (c["tech_skill_lvl"] - ref_tech) ** 2
                            )
                            benched.append({
                                "empid": c["empid"],
                                "memberid": c["memberid"],
                                "distance": distance
                            })
                    
                    benched.sort(key=lambda x: x["distance"])
                    
                    if len(benched) < count:
                        return Response(content=json.dumps({
                            "success": False,
                            "msg": f"Auto-recruitment aborted: only {len(benched)} benched candidate(s) available for {crit.get('roleName')}, but {count} required."
                        }), media_type="application/json", status_code=400)
                    
                    for c in benched[:count]:
                        used_member_profiles.append(c["memberid"])
                        auto_members.append({
                            "empid": c["empid"],
                            "roleid": roleid,
                            "workareaid": waid,
                            "techid": techid
                        })
                
                # Transaction
                team_name = f"{projectname or project.get('name')}".replace(" ", "") + "Team"
                prefix = team_name.lower().replace(" ", "_")[:10]
                team_user = f"{prefix}_workspace"
                team_pass = f"{prefix}@2026"
                
                import bcrypt
                hashed_pass = bcrypt.hashpw(team_pass.encode('utf-8'), bcrypt.gensalt()).decode('utf-8')
                
                enddate = project.get("enddate")
                lock_until = enddate if enddate else (datetime.date.today() + datetime.timedelta(days=90)).isoformat()
                
                cursor = await db.execute(
                    "INSERT INTO teams (projectid, teamname, team_username, team_password, plain_password, createdAt) VALUES (?, ?, ?, ?, ?, date('now'))",
                    [int(projectid), team_name, team_user, hashed_pass, team_pass]
                )
                tid = cursor.lastrowid
                
                await db.execute("UPDATE projects SET teamid = ?, status = 'active' WHERE projectid = ?", [tid, int(projectid)])
                
                await db.execute(
                    "INSERT INTO project_hr_comments (projectid, sender_id, sender_name, content, timestamp) VALUES (?, 'system_ai', 'AI Recruiter', 'AI Auto-Allocation executed. Benched developers enrolled successfully.', datetime('now', 'localtime'))",
                    [int(projectid)]
                )
                
                for k, m in enumerate(auto_members):
                    empid = int(m["empid"])
                    profile = await db_get("SELECT memberid FROM empprofiles WHERE empid = ? AND roleid = ? AND workareaid = ? AND techid = ?", [empid, m["roleid"], m["workareaid"], m["techid"]])
                    memberid = profile.get("memberid") if profile else None
                    
                    await db.execute("INSERT INTO team_members (teamid, empid, memberid, distance) VALUES (?, ?, ?, 0.0)", [tid, empid, memberid])
                    await db.execute("INSERT INTO employee_project_lock (employee_id, project_id, locked_until, status) VALUES (?, ?, ?, 'locked')", [empid, int(projectid), lock_until])
                    
                    login_id = f"{prefix}_{str(k + 1).zfill(3)}"
                    emp_details = await db_get("SELECT empname, email FROM employees WHERE empid = ?", [empid])
                    emp_name = emp_details.get("empname") if emp_details else f"Employee {empid}"
                    
                    await db.execute("DELETE FROM users WHERE role = 'team' AND empid = ?", [empid])
                    await db.execute("INSERT INTO users (userid, password, temp_password, fullname, role, empid, teamid) VALUES (?, ?, ?, ?, 'team', ?, ?)", [login_id, hashed_pass, team_pass, emp_name, empid, tid])
                    
                    emp_userid = f"emp_{str(empid).zfill(3)}"
                    await db.execute(
                        """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
                           VALUES (?, 'system_ai', 'AI Recruiter', '🎯 AI Team Assignment', ?, 'team_assignment', datetime('now', 'localtime'))""",
                        [emp_userid, f"You have been auto-assigned by the AI Recruiter to team '{team_name}'. Login ID: ${login_id} | Pass: ${team_pass}"]
                    )
                await db.commit()
            return {"success": True, "msg": f"AI Auto-Recruitment successfully executed! Created team: \"{team_name}\"", "teamid": tid}

        # ─── TEAMS & MESSAGES ─────────────────────────────────────────
        elif action == 'get_team_project':
            teamid = request.query_params.get("teamid")
            proj = await db_get("""
              SELECT p.*, e.empname as teamHeadName, t.teamname 
              FROM projects p 
              INNER JOIN teams t ON p.projectid = t.projectid 
              LEFT JOIN employees e ON p.team_head_empid = e.empid 
              WHERE t.teamid = ?
            """, [teamid])
            return proj if proj else None

        elif action == 'get_team_members':
            teamid = request.query_params.get("teamid")
            return await db_all("""
              SELECT tm.id as memberRecordId, tm.distance, e.*, r.roledesc as roleName, t.techdesc as techName 
              FROM team_members tm 
              INNER JOIN employees e ON tm.empid = e.empid 
              INNER JOIN empprofiles ep ON tm.memberid = ep.memberid 
              LEFT JOIN roles r ON ep.roleid = r.roleid 
              LEFT JOIN technologies t ON ep.techid = t.techid 
              WHERE tm.teamid = ?
            """, [teamid])

        # ─── TASKS MANAGEMENT ─────────────────────────────────────────
        elif action == 'get_project_tasks':
            projectid = request.query_params.get("projectid")
            return await db_all("""
              SELECT t.*, e.empname as assignedToName 
              FROM tasks t 
              LEFT JOIN employees e ON t.assigned_to = e.empid 
              WHERE t.projectid = ? 
              ORDER BY t.taskid DESC
            """, [projectid])

        elif action == 'create_task':
            projectid = body.get("projectid")
            teamid = body.get("teamid")
            assigned_to = body.get("assigned_to")
            title = body.get("title")
            description = body.get("description")
            due_date = body.get("due_date")
            priority = body.get("priority")
            
            if not projectid or not teamid or not assigned_to or not title:
                return Response(content=json.dumps({"success": False, "msg": "Missing required fields."}), media_type="application/json", status_code=400)
                
            task_priority = priority if priority in ('low', 'medium', 'high') else 'medium'
            await db_run(
                """INSERT INTO tasks (projectid, teamid, assigned_to, title, description, status, priority, due_date, createdAt) 
                   VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, datetime('now', 'localtime'))""",
                [int(projectid), int(teamid), int(assigned_to), title.strip(), description or '', task_priority, due_date or None]
            )
            return {"success": True, "msg": "Task created and assigned successfully."}

        elif action == 'update_task_status':
            taskid = body.get("taskid")
            status = body.get("status")
            notes = body.get("notes")
            
            if not taskid or not status:
                return Response(content=json.dumps({"success": False, "msg": "Task ID and status required."}), media_type="application/json", status_code=400)
                
            if notes is not None:
                await db_run("UPDATE tasks SET status = ?, notes = ? WHERE taskid = ?", [status, notes, int(taskid)])
            else:
                await db_run("UPDATE tasks SET status = ? WHERE taskid = ?", [status, int(taskid)])
            return {"success": True, "msg": "Task status updated."}

        elif action == 'get_my_tasks':
            empid = request.query_params.get("empid")
            return await db_all("""
              SELECT t.*, p.name as projectName 
              FROM tasks t 
              INNER JOIN projects p ON t.projectid = p.projectid 
              WHERE t.assigned_to = ? 
              ORDER BY t.taskid DESC
            """, [empid])

        elif action == 'get_all_tasks':
            return await db_all("""
              SELECT t.*, p.name as projectName, e.empname as assignedToName 
              FROM tasks t 
              INNER JOIN projects p ON t.projectid = p.projectid 
              INNER JOIN employees e ON t.assigned_to = e.empid 
              ORDER BY t.taskid DESC
            """)

        # ─── CLUSTERING ENGINE (AI Allocation) ───────────────────────
        elif action == 'run_clustering':
            teamname = body.get("teamname")
            projectid = body.get("projectid")
            criteria = body.get("criteria", [])
            
            if not teamname:
                return Response(content=json.dumps({"success": False, "msg": "Team name required."}), media_type="application/json", status_code=400)
            if not criteria or not isinstance(criteria, list):
                return Response(content=json.dumps({"success": False, "msg": "Criteria list cannot be empty."}), media_type="application/json", status_code=400)
                
            active_rows = await db_all("SELECT memberid FROM team_members")
            active_members = [r.get("memberid") for r in active_rows]
            
            selected_members = []
            used_member_ids = []
            
            for idx, crit in enumerate(criteria):
                roleid = int(crit.get("roleid"))
                waid = int(crit.get("workareaid"))
                techid = int(crit.get("techid"))
                count = int(crit.get("count", 1))
                
                ref_exp = float(crit.get("exp", 1))
                ref_wa = float(crit.get("wa_skill_lvl", 7.0))
                ref_tech = float(crit.get("tech_skill_lvl", 7.0))
                
                candidates = await db_all("""
                    SELECT p.*, e.empname, e.avatar 
                    FROM empprofiles p 
                    INNER JOIN employees e ON p.empid = e.empid 
                    WHERE p.roleid = ? AND p.workareaid = ? AND p.techid = ?
                """, [roleid, waid, techid])
                
                eligible = []
                for c in candidates:
                    if c.get("memberid") not in active_members and c.get("memberid") not in used_member_ids:
                        distance = math.sqrt(
                            (c.get("exp") - ref_exp) ** 2 +
                            (c.get("wa_skill_lvl") - ref_wa) ** 2 +
                            (c.get("tech_skill_lvl") - ref_tech) ** 2
                        )
                        c["distance"] = round(distance, 4)
                        eligible.append(c)
                        
                eligible.sort(key=lambda x: x["distance"])
                
                if len(eligible) < count:
                    return Response(content=json.dumps({
                        "success": False,
                        "msg": f"Row {idx + 1}: Only {len(eligible)} candidate(s) available for {crit.get('roleName')}, but {count} required."
                    }), media_type="application/json", status_code=400)
                    
                for s in eligible[:count]:
                    used_member_ids.append(s.get("memberid"))
                    selected_members.append({
                        "empid": s.get("empid"),
                        "memberid": s.get("memberid"),
                        "empName": s.get("empname"),
                        "roleName": crit.get("roleName"),
                        "techName": crit.get("techName"),
                        "exp": s.get("exp"),
                        "wa_skill_lvl": s.get("wa_skill_lvl"),
                        "tech_skill_lvl": s.get("tech_skill_lvl"),
                        "distance": s.get("distance")
                    })
                    
            async with aiosqlite.connect(DB_PATH) as db:
                db.row_factory = aiosqlite.Row
                async with db.execute(
                    "INSERT INTO teams (projectid, teamname, createdAt) VALUES (?, ?, date('now'))",
                    [int(projectid) if projectid else None, teamname.strip()]
                ) as cursor:
                    tid = cursor.lastrowid
                    
                if projectid:
                    await db.execute("UPDATE projects SET teamid = ?, status = 'active' WHERE projectid = ?", [tid, int(projectid)])
                    
                prefix = teamname.lower().replace(" ", "_")[:10]
                plain_pass = f"{prefix}@2025"
                hashed_pass = get_hash(plain_pass)
                
                for k, m in enumerate(selected_members):
                    await db.execute("INSERT INTO team_members (teamid, empid, memberid, distance) VALUES (?, ?, ?, ?)", [tid, m.get("empid"), m.get("memberid"), m.get("distance")])
                    
                    login_id = f"{prefix}_{str(k + 1).zfill(3)}"
                    
                    await db.execute("DELETE FROM users WHERE role = 'team' AND empid = ?", [m.get("empid")])
                    await db.execute(
                        "INSERT INTO users (userid, password, temp_password, fullname, role, empid, teamid) VALUES (?, ?, ?, ?, 'team', ?, ?)",
                        [login_id, hashed_pass, plain_pass, m.get("empName"), m.get("empid"), tid]
                    )
                    
                    emp_userid = f"emp_{str(m.get('empid')).zfill(3)}"
                    await db.execute(
                        """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
                           VALUES (?, 'hr_manager', 'HR Manager', ?, ?, 'team_assignment', datetime('now', 'localtime'))""",
                        [emp_userid, f"🎯 Team Assignment — {teamname}", f"Congratulations! Recruited to team. Login ID: {login_id} | Pass: {plain_pass}"]
                    )
                await db.commit()
                
            return {
                "success": True,
                "msg": f'Team "{teamname}" created successfully!',
                "team": {
                    "teamid": tid,
                    "teamname": teamname,
                    "members": selected_members
                }
            }

        elif action == 'get_teams':
            return await db_all("""
              SELECT t.*, p.name as projectName, COUNT(tm.empid) as memberCount 
              FROM teams t 
              LEFT JOIN projects p ON t.projectid = p.projectid 
              LEFT JOIN team_members tm ON t.teamid = tm.teamid 
              GROUP BY t.teamid 
              ORDER BY t.teamid DESC
            """)

        elif action == 'get_team':
            team_id = request.query_params.get("id")
            team = await db_get("SELECT * FROM teams WHERE teamid = ?", [team_id])
            if not team:
                return Response(content=json.dumps({"success": False, "msg": "Team not found."}), media_type="application/json", status_code=404)
                
            members = await db_all("""
              SELECT tm.*, e.empname, e.designation, r.roledesc as roleName 
              FROM team_members tm 
              INNER JOIN employees e ON tm.empid = e.empid 
              INNER JOIN empprofiles ep ON tm.memberid = ep.memberid 
              LEFT JOIN roles r ON ep.roleid = r.roleid 
              WHERE tm.teamid = ?
            """, [team_id])
            return {**team, "members": members}

        elif action == 'delete_team':
            check_auth('admin')
            team_id = request.query_params.get("id")
            await db_run("DELETE FROM teams WHERE teamid = ?", [team_id])
            return {"success": True, "msg": "Team deleted successfully."}

        # ─── REQUESTS & APPROVALS ─────────────────────────────────────
        elif action == 'submit_request':
            empid = body.get("empid")
            req_type = body.get("type")
            data = body.get("data")
            
            if not empid or not req_type or not data:
                return Response(content=json.dumps({"success": False, "msg": "Required fields missing."}), media_type="application/json", status_code=400)
                
            userid_r = f"emp_{str(empid).zfill(3)}"
            data_str = data if isinstance(data, str) else json.dumps(data)
            
            await db_run(
                "INSERT INTO requests (empid, userid, type, status, submittedAt, data) VALUES (?, ?, ?, 'pending', datetime('now', 'localtime'), ?)",
                [int(empid), userid_r, req_type, data_str]
            )
            return {"success": True, "msg": "Request submitted for HR approval."}

        elif action == 'get_requests':
            return await db_all("""
              SELECT r.*, e.empname 
              FROM requests r 
              INNER JOIN employees e ON r.empid = e.empid 
              ORDER BY r.submittedAt DESC
            """)

        elif action == 'approve_request':
            check_auth('hr')
            reqid = body.get("reqid")
            notes = body.get("notes")
            hr_name = user.get("fullname") if user else 'HR Manager'
            
            request_row = await db_get("SELECT * FROM requests WHERE reqid = ?", [reqid])
            if not request_row:
                return Response(content=json.dumps({"success": False, "msg": "Request not found."}), media_type="application/json", status_code=404)
                
            payload = json.loads(request_row.get("data"))
            req_type = request_row.get("type")
            empid = request_row.get("empid")
            userid_r = request_row.get("userid")
            
            async with aiosqlite.connect(DB_PATH) as db:
                await db.execute(
                    "UPDATE requests SET status = 'approved', reviewedAt = datetime('now', 'localtime'), reviewedBy = ?, notes = ? WHERE reqid = ?",
                    [hr_name, notes or '', int(reqid)]
                )
                
                if req_type == 'certification':
                    await db.execute(
                        "INSERT INTO certifications (empid, name, issuer, date, url, status, reviewedAt, reviewedBy) VALUES (?, ?, ?, ?, ?, 'approved', datetime('now', 'localtime'), ?)",
                        [empid, payload.get("name"), payload.get("issuer"), payload.get("date"), payload.get("url") or None, hr_name]
                    )
                    await db.execute(
                        "INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) VALUES (?, 'hr_manager', ?, '✅ Certification Approved', ?, 'approval', datetime('now', 'localtime'))",
                        [userid_r, hr_name, f"Your certification \"{payload.get('name')}\" has been approved."]
                    )
                elif req_type == 'experience':
                    await db.execute(
                        "INSERT INTO experiences (empid, company, role, from_date, to_date, description, status) VALUES (?, ?, ?, ?, ?, ?, 'approved')",
                        [empid, payload.get("company"), payload.get("role"), payload.get("from"), payload.get("to") or None, payload.get("description") or '']
                    )
                    await db.execute(
                        "INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) VALUES (?, 'hr_manager', ?, '✅ Experience Approved', ?, 'approval', datetime('now', 'localtime'))",
                        [userid_r, hr_name, f"Your experience profile at \"{payload.get('company')}\" has been approved."]
                    )
                elif req_type == 'profile':
                    updates = []
                    params = []
                    if payload.get("phone"):
                        updates.append("phone = ?")
                        params.append(payload.get("phone"))
                    if payload.get("designation"):
                        updates.append("designation = ?")
                        params.append(payload.get("designation"))
                    if updates:
                        params.append(empid)
                        await db.execute(f"UPDATE employees SET {', '.join(updates)} WHERE empid = ?", params)
                        
                    if payload.get("designation"):
                        await db.execute("UPDATE users SET fullname = ? WHERE empid = ?", [f"{payload.get('empname', '')} ({payload.get('designation')})", empid])
                        
                    await db.execute(
                        "INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) VALUES (?, 'hr_manager', ?, '✅ Profile Update Approved', ?, 'approval', datetime('now', 'localtime'))",
                        [userid_r, hr_name, "Your profile details updates have been approved and updated."]
                    )
                elif req_type == 'skill':
                    await db.execute(
                        "INSERT INTO empprofiles (empid, roleid, workareaid, techid, wa_skill_lvl, tech_skill_lvl, exp) VALUES (?, ?, ?, ?, ?, ?, ?)",
                        [empid, int(payload.get("roleid")), int(payload.get("workareaid")), int(payload.get("techid")), float(payload.get("wa_skill_lvl")), float(payload.get("tech_skill_lvl")), int(payload.get("exp"))]
                    )
                    await db.execute(
                        "INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) VALUES (?, 'hr_manager', ?, '✅ Skill Profile Approved', ?, 'approval', datetime('now', 'localtime'))",
                        [userid_r, hr_name, f"Your skill profile for \"{payload.get('roleName')}\" has been approved."]
                    )
                await db.commit()
            return {"success": True, "msg": "Request approved and changes applied."}

        elif action == 'reject_request':
            check_auth('hr')
            reqid = body.get("reqid")
            notes = body.get("notes")
            hr_name = user.get("fullname") if user else 'HR Manager'
            
            request_row = await db_get("SELECT * FROM requests WHERE reqid = ?", [reqid])
            if not request_row:
                return Response(content=json.dumps({"success": False, "msg": "Request not found."}), media_type="application/json", status_code=404)
                
            userid_r = request_row.get("userid")
            req_type = request_row.get("type")
            
            async with aiosqlite.connect(DB_PATH) as db:
                await db.execute(
                    "UPDATE requests SET status = 'rejected', reviewedAt = datetime('now', 'localtime'), reviewedBy = ?, notes = ? WHERE reqid = ?",
                    [hr_name, notes or '', int(reqid)]
                )
                await db.execute(
                    "INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) VALUES (?, 'hr_manager', ?, '❌ Request Declined', ?, 'rejection', datetime('now', 'localtime'))",
                    [userid_r, hr_name, f"Your {req_type} request was declined. Reason: {notes or 'Not specified'}"]
                )
                await db.commit()
            return {"success": True, "msg": "Request rejected successfully."}

        # ─── TEAM CHANNEL & CHAT MESSAGES ────────────────────────────
        elif action == 'get_team_messages':
            teamid = request.query_params.get("teamid")
            return await db_all("SELECT * FROM messages WHERE teamid = ? ORDER BY timestamp ASC", [teamid])

        elif action == 'send_team_message':
            teamid = body.get("teamid")
            from_userid = body.get("from")
            from_name = body.get("fromName")
            content = body.get("content")
            msg_type = body.get("type", "team")
            
            if not teamid or not from_userid or not content:
                return Response(content=json.dumps({"success": False, "msg": "Missing fields."}), media_type="application/json", status_code=400)
                
            await db_run(
                "INSERT INTO messages (teamid, from_userid, from_name, content, timestamp, type) VALUES (?, ?, ?, ?, datetime('now', 'localtime'), ?)",
                [int(teamid), from_userid, from_name, content.strip(), msg_type]
            )
            return {"success": True}

        elif action == 'get_direct_messages':
            from_userid = request.query_params.get("from")
            to_userid = request.query_params.get("to")
            return await db_all(
                """SELECT * FROM direct_messages 
                   WHERE (from_userid = ? AND to_userid = ?) OR (from_userid = ? AND to_userid = ?) 
                   ORDER BY timestamp ASC""",
                [from_userid, to_userid, to_userid, from_userid]
            )

        elif action == 'send_direct_message':
            from_userid = body.get("from")
            from_name = body.get("fromName")
            to_userid = body.get("to")
            to_name = body.get("toName")
            content = body.get("content")
            
            await db_run(
                "INSERT INTO direct_messages (from_userid, from_name, to_userid, to_name, content, timestamp) VALUES (?, ?, ?, ?, ?, datetime('now', 'localtime'))",
                [from_userid, from_name, to_userid, to_name, content.strip()]
            )
            return {"success": True}

        elif action == 'mark_dm_read':
            from_userid = request.query_params.get("from")
            to_userid = request.query_params.get("to")
            await db_run("UPDATE direct_messages SET is_read = 1 WHERE from_userid = ? AND to_userid = ?", [from_userid, to_userid])
            return {"success": True}

        elif action == 'get_inbox_contacts':
            userid = request.query_params.get("userid")
            return await db_all("""
              SELECT userid, name, lastMsg, timestamp, SUM(unread) as unread
              FROM (
                SELECT m.from_userid as userid, m.from_name as name, m.content as lastMsg, m.timestamp,
                       CASE WHEN m.is_read = 0 THEN 1 ELSE 0 END as unread
                FROM direct_messages m 
                WHERE m.to_userid = ? AND m.timestamp = (
                  SELECT MAX(timestamp) FROM direct_messages WHERE (from_userid = m.from_userid AND to_userid = ?) OR (from_userid = ? AND to_userid = m.from_userid)
                )
                UNION
                SELECT m.to_userid as userid, m.to_name as name, m.content as lastMsg, m.timestamp, 0 as unread
                FROM direct_messages m
                WHERE m.from_userid = ? AND m.timestamp = (
                  SELECT MAX(timestamp) FROM direct_messages WHERE (from_userid = ? AND to_userid = m.to_userid) OR (from_userid = m.to_userid AND to_userid = ?)
                )
              ) GROUP BY userid ORDER BY timestamp DESC
            """, [userid, userid, userid, userid, userid, userid])

        # ─── NOTIFICATIONS ────────────────────────────────────────────
        elif action == 'get_notifications':
            userid = request.query_params.get("userid")
            return await db_all("""
                SELECT n.*, p.name as projectName, p.description as projectDesc, p.startdate as projectStart, p.enddate as projectEnd, p.max_employees as projectMaxEmp 
                FROM notifications n 
                LEFT JOIN projects p ON n.projectid = p.projectid 
                WHERE n.to_userid = ? 
                ORDER BY n.timestamp DESC
            """, [userid])

        elif action == 'get_project_hr_comments':
            projectid = request.query_params.get("projectid")
            return await db_all("SELECT * FROM project_hr_comments WHERE projectid = ? ORDER BY id ASC", [projectid])

        elif action == 'add_project_hr_comment':
            projectid = body.get("projectid")
            sender_id = body.get("sender_id")
            sender_name = body.get("sender_name")
            content = body.get("content")
            if not projectid or not content:
                return Response(content=json.dumps({"success": False, "msg": "Project ID and content required."}), media_type="application/json", status_code=400)
            
            await db_run("INSERT INTO project_hr_comments (projectid, sender_id, sender_name, content, timestamp) VALUES (?, ?, ?, ?, datetime('now', 'localtime'))", [projectid, sender_id, sender_name, content])
            
            proj = await db_get("SELECT team_head_empid, name FROM projects WHERE projectid = ?", [projectid])
            is_hr = (sender_id == 'hr_manager')
            to_user = f"emp_{str(proj.get('team_head_empid')).zfill(3)}" if is_hr else 'hr_manager'
            await db_run("""
                INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid)
                VALUES (?, ?, ?, 'New Project Comment', ?, 'comment', datetime('now', 'localtime'), ?)
            """, [to_user, sender_id, sender_name, f"New comment on project '{proj.get('name')}': {content[:50]}...", projectid])
            return {"success": True, "msg": "Comment added."}

        elif action == 'send_hr_status_request':
            projectid = body.get("projectid")
            req_type = body.get("type") # 'complete' or 'extension'
            details = body.get("details")
            emp_id = user.get("empid")
            name = user.get("fullname")
            proj = await db_get("SELECT name FROM projects WHERE projectid = ?", [projectid])

            title = '🏁 Project Completion Request' if req_type == 'complete' else '⏳ Deadline Extension Request'
            content = f"{name} requested action: {'Mark complete' if req_type == 'complete' else 'Extend deadline'}. Notes: {details}"

            await db_run("""
                INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid)
                VALUES ('hr_manager', ?, ?, ?, ?, ?, datetime('now', 'localtime'), ?)
            """, [f"emp_{str(emp_id).zfill(3)}", name, title, content, req_type, projectid])

            await db_run("INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, ?, ?, ?, datetime('now', 'localtime'))",
                [projectid, 'Completion Request' if req_type == 'complete' else 'Extension Request', name, details])
            return {"success": True, "msg": "Request sent to HR Manager."}

        elif action == 'get_team_head_profile':
            empid = request.query_params.get("empid")
            employee = await db_get("SELECT * FROM employees WHERE empid = ?", [empid])
            if not employee:
                return Response(content=json.dumps({"success": False, "msg": "Profile not found."}), media_type="application/json", status_code=404)
            certs = await db_all("SELECT * FROM certifications WHERE empid = ? AND status = 'approved'", [empid])
            pay_history = await db_all("SELECT p.*, pr.name as projectName FROM payments p LEFT JOIN projects pr ON p.project_id = pr.projectid WHERE p.team_head_id = ? OR p.employee_id = ?", [empid, empid])
            return {
                "success": True,
                "profile": {
                    **employee,
                    "certs": certs,
                    "payments": pay_history
                }
            }

        elif action == 'mark_notifications_read':
            userid = request.query_params.get("userid") or body.get("userid")
            await db_run("UPDATE notifications SET is_read = 1 WHERE to_userid = ?", [userid])
            return {"success": True}

        elif action == 'mark_notification_read':
            notifid = request.query_params.get("notifid") or body.get("notifid")
            await db_run("UPDATE notifications SET is_read = 1 WHERE notifid = ?", [notifid])
            return {"success": True}

        elif action == 'clear_notifications':
            userid = request.query_params.get("userid") or body.get("userid")
            await db_run("DELETE FROM notifications WHERE to_userid = ?", [userid])
            return {"success": True}

        # ─── USER ACCESS MANAGEMENT ───────────────────────────────────
        elif action == 'get_users':
            check_auth('hr')
            return await db_all("SELECT userid, fullname, role, empid, teamid, is_locked FROM users ORDER BY userid ASC")

        elif action == 'add_user':
            check_auth('admin')
            userid = body.get("userid")
            fullname = body.get("fullname")
            password = body.get("password")
            u_role = body.get("role", "employee")
            
            if not userid or not fullname or not password:
                return Response(content=json.dumps({"success": False, "msg": "Missing fields."}), media_type="application/json", status_code=400)
                
            hashed = get_hash(password)
            await db_run("INSERT INTO users (userid, password, fullname, role) VALUES (?, ?, ?, ?)", [userid.strip(), hashed, fullname.strip(), u_role])
            return {"success": True, "msg": "User added successfully."}

        elif action == 'delete_user':
            check_auth('admin')
            userid_d = request.query_params.get("id")
            await db_run("DELETE FROM users WHERE userid = ?", [userid_d])
            await db_run(
                "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (NULL, 'User Deleted', ?, ?, datetime('now', 'localtime'))",
                [user.get("userid"), f"Deleted user login credentials for: @{userid_d}"]
            )
            return {"success": True, "msg": "User deleted."}

        elif action == 'get_logs':
            check_auth('admin')
            return await db_all("SELECT * FROM login_logs ORDER BY at DESC LIMIT 100")

        elif action == 'clear_logs':
            check_auth('admin')
            await db_run("DELETE FROM login_logs")
            await db_run(
                "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (NULL, 'Database Logs Cleared', ?, 'Admin cleared the login logs history.', datetime('now', 'localtime'))",
                [user.get("userid")]
            )
            return {"success": True, "msg": "Login logs successfully cleared!"}

        elif action == 'accept_project':
            check_auth('hr')
            projectid = body.get("projectid")
            if not projectid:
                return Response(content=json.dumps({"success": False, "msg": "Project ID required."}), media_type="application/json", status_code=400)
                
            async with aiosqlite.connect(DB_PATH) as db:
                db.row_factory = aiosqlite.Row
                await db.execute("UPDATE projects SET status = 'planning' WHERE projectid = ?", [int(projectid)])
                project_row = await db_get("SELECT name, client_userid FROM projects WHERE projectid = ?", [projectid])
                
                if project_row and project_row.get("client_userid"):
                    await db.execute(
                        """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
                         VALUES (?, 'hr_manager', 'HR Manager', '✅ Project Accepted', ?, 'info', datetime('now', 'localtime'))""",
                        [project_row.get("client_userid"), f"Your proposed project '{project_row.get('name')}' has been accepted by the HR Manager!"]
                    )
                
                await db.execute(
                    "UPDATE notifications SET is_read = 1 WHERE to_userid = 'hr_manager' AND type = 'project_proposal' AND content LIKE ?",
                    [f'%"projectid":{int(projectid)}%']
                )
                await db.execute(
                    "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Project Accepted', ?, ?, datetime('now', 'localtime'))",
                    [projectid, user.get("userid"), f"Project '{project_row.get('name') if project_row else 'Unknown'}' accepted. Status changed to planning."]
                )
                await db.commit()
            return {"success": True, "msg": "Project accepted."}

        elif action == 'reject_project':
            check_auth('hr')
            projectid = body.get("projectid")
            notes = body.get("notes")
            if not projectid:
                return Response(content=json.dumps({"success": False, "msg": "Project ID required."}), media_type="application/json", status_code=400)
                
            async with aiosqlite.connect(DB_PATH) as db:
                db.row_factory = aiosqlite.Row
                await db.execute("UPDATE projects SET status = 'rejected', rejection_notes = ? WHERE projectid = ?", [notes or '', int(projectid)])
                project_row = await db_get("SELECT name, client_userid FROM projects WHERE projectid = ?", [projectid])
                
                if project_row and project_row.get("client_userid"):
                    await db.execute(
                        """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
                         VALUES (?, 'hr_manager', 'HR Manager', '❌ Project Proposal Rejected', ?, 'info', datetime('now', 'localtime'))""",
                        [project_row.get("client_userid"), f"Your proposed project '{project_row.get('name')}' was not accepted. Reason: {notes or 'No notes provided.'}"]
                    )
                await db.execute(
                    "UPDATE notifications SET is_read = 1 WHERE to_userid = 'hr_manager' AND type = 'project_proposal' AND content LIKE ?",
                    [f'%"projectid":{int(projectid)}%']
                )
                await db.execute(
                    "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Project Rejected', ?, ?, datetime('now', 'localtime'))",
                    [projectid, user.get("userid"), f"Project '{project_row.get('name') if project_row else 'Unknown'}' rejected. Notes: {notes or ''}"]
                )
                await db.commit()
            return {"success": True, "msg": "Project rejected."}

        elif action == 'request_changes_project':
            check_auth('hr')
            projectid = body.get("projectid")
            notes = body.get("notes")
            if not projectid:
                return Response(content=json.dumps({"success": False, "msg": "Project ID required."}), media_type="application/json", status_code=400)
                
            async with aiosqlite.connect(DB_PATH) as db:
                db.row_factory = aiosqlite.Row
                await db.execute("UPDATE projects SET status = 'changes_requested', rejection_notes = ? WHERE projectid = ?", [notes or '', int(projectid)])
                project_row = await db_get("SELECT name, client_userid FROM projects WHERE projectid = ?", [projectid])
                
                if project_row and project_row.get("client_userid"):
                    await db.execute(
                        """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
                         VALUES (?, 'hr_manager', 'HR Manager', '⚠️ Changes Requested on Project Proposal', ?, 'info', datetime('now', 'localtime'))""",
                        [project_row.get("client_userid"), f"Changes were requested on project '{project_row.get('name')}'. Remarks: {notes or 'No remarks provided.'}"]
                    )
                await db.execute(
                    "UPDATE notifications SET is_read = 1 WHERE to_userid = 'hr_manager' AND type = 'project_proposal' AND content LIKE ?",
                    [f'%"projectid":{int(projectid)}%']
                )
                await db.execute(
                    "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Changes Requested', ?, ?, datetime('now', 'localtime'))",
                    [projectid, user.get("userid"), f"Changes requested for project '{project_row.get('name') if project_row else 'Unknown'}'. Remarks: {notes or ''}"]
                )
                await db.commit()
            return {"success": True, "msg": "Changes requested from client."}

        elif action == 'analyze_project_ai':
            check_auth('hr')
            projectid = body.get("projectid")
            if not projectid:
                return Response(content=json.dumps({"success": False, "msg": "Project ID required."}), media_type="application/json", status_code=400)
                
            project_row = await db_get("SELECT * FROM projects WHERE projectid = ?", [projectid])
            if not project_row:
                return Response(content=json.dumps({"success": False, "msg": "Project not found."}), media_type="application/json", status_code=404)
                
            desc = f"{project_row.get('name')} {project_row.get('description') or ''} {project_row.get('topic') or ''}".lower()
            matrix = []
            techs = []
            
            if any(k in desc for k in ('python', 'ml', 'ai', 'data', 'model', 'clustering')):
                matrix.append({"role": "AI-ML Engineer", "tech": "Python / PyTorch", "count": 1, "exp": 4, "wa_lvl": 8.0, "tech_lvl": 8.5})
                techs.extend(["Python", "PyTorch", "scikit-learn"])
            if any(k in desc for k in ('react', 'frontend', 'web', 'ui', 'ux', 'design')):
                matrix.append({"role": "UI-UX Designer", "tech": "React / Figma", "count": 1, "exp": 3, "wa_lvl": 7.5, "tech_lvl": 7.8})
                techs.extend(["React.js", "Figma", "CSS3"])
            if any(k in desc for k in ('node', 'backend', 'api', 'database', 'sqlite', 'sql', 'server')):
                matrix.append({"role": "Backend Developer", "tech": "Node.js / Express", "count": 2, "exp": 4, "wa_lvl": 8.0, "tech_lvl": 8.2})
                techs.extend(["Node.js", "Express.js", "SQLite"])
            if any(k in desc for k in ('cloud', 'aws', 'devops', 'docker', 'deploy', 'ci/cd')):
                matrix.append({"role": "DevOps Engineer", "tech": "AWS / Docker", "count": 1, "exp": 5, "wa_lvl": 8.5, "tech_lvl": 8.7})
                techs.extend(["AWS", "Docker", "CI/CD"])
            if any(k in desc for k in ('mobile', 'app', 'android', 'ios', 'react native', 'flutter')):
                matrix.append({"role": "Mobile Developer", "tech": "React Native", "count": 1, "exp": 3, "wa_lvl": 7.5, "tech_lvl": 8.0})
                techs.extend(["React Native", "Expo"])
            if any(k in desc for k in ('security', 'cyber', 'penetration', 'hack', 'auth')):
                matrix.append({"role": "Security Specialist", "tech": "OWASP / JWT", "count": 1, "exp": 5, "wa_lvl": 8.0, "tech_lvl": 9.0})
                techs.extend(["JWT Auth", "OWASP Security"])
            if any(k in desc for k in ('test', 'qa', 'jest', 'cypress', 'selenium')):
                matrix.append({"role": "QA Engineer", "tech": "Jest / Cypress", "count": 1, "exp": 2, "wa_lvl": 7.0, "tech_lvl": 7.5})
                techs.extend(["Jest", "Cypress"])
                
            if not matrix:
                matrix.append({"role": "Backend Developer", "tech": "Node.js", "count": 1, "exp": 3, "wa_lvl": 7.5, "tech_lvl": 7.8})
                matrix.append({"role": "Frontend Developer", "tech": "React.js", "count": 1, "exp": 2, "wa_lvl": 7.0, "tech_lvl": 7.5})
                techs.extend(["Node.js", "React.js", "SQLite"])
                
            complexity = 'High' if len(desc) > 300 or len(matrix) >= 4 else ('Medium' if len(matrix) >= 2 else 'Low')
            est_team_size = sum(item["count"] for item in matrix)
            est_dur = '12 weeks' if complexity == 'High' else ('8 weeks' if complexity == 'Medium' else '4 weeks')
            confidence = random.randint(88, 98)
            
            result = {
                "complexity": complexity,
                "duration": est_dur,
                "teamSize": est_team_size,
                "confidence": confidence,
                "techs": list(set(techs)),
                "matrix": matrix
            }
            
            result_json = json.dumps(result)
            async with aiosqlite.connect(DB_PATH) as db:
                await db.execute("UPDATE projects SET analysis_result = ?, status = 'planning' WHERE projectid = ?", [result_json, int(projectid)])
                await db.execute(
                    "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'AI Analysis Completed', ?, ?, datetime('now', 'localtime'))",
                    [projectid, user.get("userid"), f"AI Requirement analysis completed. Complexity: {complexity}, Team: {est_team_size}"]
                )
                await db.commit()
                
            return {"success": True, "msg": "AI Requirements analysis completed.", "analysis": result}

        elif action == 'reset_team_head_password':
            check_auth('hr')
            empid = body.get("empid")
            if not empid:
                return Response(content=json.dumps({"success": False, "msg": "Employee ID required."}), media_type="application/json", status_code=400)
                
            userid_t = f"emp_{str(empid).zfill(3)}"
            random_pass = "".join(random.choices(string.ascii_lowercase + string.digits, k=8))
            hashed = get_hash(random_pass)
            
            async with aiosqlite.connect(DB_PATH) as db:
                await db.execute("UPDATE users SET password = ?, temp_password = ? WHERE userid = ?", [hashed, random_pass, userid_t])
                await db.execute("UPDATE teams SET team_password = ?, plain_password = ? WHERE team_username = ?", [hashed, random_pass, userid_t])
                await db.execute(
                    """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
                     VALUES (?, 'hr_manager', 'HR Manager', '🔑 Password Reset Successful', ?, 'info', datetime('now', 'localtime'))""",
                    [userid_t, f"Your Team Head password has been reset by HR. New temp password: {random_pass}"]
                )
                await db.commit()
            return {"success": True, "msg": "Password successfully reset.", "newPassword": random_pass}

        elif action == 'get_project_tracking_stats':
            projectid = request.query_params.get("projectid")
            if not projectid:
                return Response(content=json.dumps({"success": False, "msg": "Project ID required."}), media_type="application/json", status_code=400)
                
            tasks = await db_all("SELECT * FROM tasks WHERE projectid = ?", [projectid])
            total = len(tasks)
            completed = len([t for t in tasks if t.get("status") == 'completed'])
            progress = round((completed / total) * 100) if total > 0 else 0
            
            proj = await db_get("SELECT startdate, enddate, max_employees FROM projects WHERE projectid = ?", [projectid])
            
            risk = 'Low'
            risk_reason = 'All operational indicators are normal.'
            if proj and proj.get("enddate"):
                try:
                    due = datetime.datetime.strptime(proj.get("enddate"), "%Y-%m-%d")
                    today = datetime.datetime.now()
                    days_left = (due - today).days
                    if days_left < 7 and progress < 50:
                        risk = 'High'
                        risk_reason = 'Close deadline with less than 50% tasks completed.'
                    elif days_left < 14 and progress < 75:
                        risk = 'Medium'
                        risk_reason = 'Approaching deadline; progress is moderate.'
                except Exception:
                    pass
            return {
                "success": True,
                "stats": {
                    "totalTasks": total,
                    "completedTasks": completed,
                    "pendingTasks": len([t for t in tasks if t.get("status") == 'pending']),
                    "progress": progress,
                    "risk": risk,
                    "riskReason": risk_reason
                }
            }

        elif action == 'analyze_team_head':
            projectid = request.query_params.get("projectid")
            if not projectid:
                return Response(content=json.dumps({"success": False, "msg": "Project ID required."}), media_type="application/json", status_code=400)
                
            project_row = await db_get("SELECT * FROM projects WHERE projectid = ?", [projectid])
            if not project_row:
                return Response(content=json.dumps({"success": False, "msg": "Project not found."}), media_type="application/json", status_code=404)
                
            occupied_members = [r.get("empid") for r in await db_all("""
                SELECT DISTINCT tm.empid FROM team_members tm 
                INNER JOIN teams t ON tm.teamid = t.teamid 
                INNER JOIN projects p ON t.projectid = p.projectid 
                WHERE p.status = 'active'
            """)]
            occupied_heads = [r.get("team_head_empid") for r in await db_all("""
                SELECT DISTINCT team_head_empid FROM projects 
                WHERE status = 'active' AND team_head_empid IS NOT NULL
            """)]
            occupied = list(set(occupied_members + occupied_heads))
            
            query = "SELECT empid, empname, designation, department, email, avatar, roleid FROM employees"
            params = []
            if occupied:
                query += f" WHERE empid NOT IN ({','.join(['?' for _ in occupied])})"
                params = occupied
                
            employees_list = await db_all(query, params)
            if not employees_list:
                return Response(content=json.dumps({"success": False, "msg": "No eligible unassigned employees available to act as Team Head."}), media_type="application/json", status_code=400)
                
            techs_list = await db_all("SELECT techid, techdesc FROM technologies")
            project_text = f"{project_row.get('name')} {project_row.get('description') or ''} {project_row.get('topic') or ''}".lower()
            matched_tech_ids = [t.get("techid") for t in techs_list if t.get("techdesc").lower() in project_text]
            
            if not matched_tech_ids:
                matched_tech_ids = [s.get("techid") for s in await db_all("SELECT techid FROM project_skills WHERE projectid = ?", [projectid])]
                
            candidate_scores = []

            # Pre-fetch all data to avoid N+1 queries in the loop
            all_profiles = await db_all("SELECT * FROM empprofiles")
            profiles_map = {}
            for p in all_profiles:
                emp_id = p.get("empid")
                if emp_id not in profiles_map:
                    profiles_map[emp_id] = []
                profiles_map[emp_id].append(p)

            cert_counts = await db_all("SELECT empid, COUNT(*) as count FROM certifications WHERE status = 'approved' GROUP BY empid")
            certs_map = {c.get("empid"): c.get("count", 0) for c in cert_counts}

            w1_counts = await db_all("""
                SELECT tm.empid, COUNT(*) as count 
                FROM team_members tm 
                INNER JOIN teams t ON tm.teamid = t.teamid 
                INNER JOIN projects p ON t.projectid = p.projectid 
                WHERE p.status = 'active' 
                GROUP BY tm.empid
            """)
            w1_map = {w.get("empid"): w.get("count", 0) for w in w1_counts}

            w2_counts = await db_all("""
                SELECT team_head_empid as empid, COUNT(*) as count 
                FROM projects 
                WHERE status = 'active' AND team_head_empid IS NOT NULL 
                GROUP BY team_head_empid
            """)
            w2_map = {w.get("empid"): w.get("count", 0) for w in w2_counts}

            for emp in employees_list:
                emp_id = emp.get("empid")
                emp_profiles = profiles_map.get(emp_id, [])
                
                skill_match_score = 0
                total_skill_rate = 0
                num_skills = 0
                max_exp = 0
                
                for prof in emp_profiles:
                    total_skill_rate += float(prof.get("tech_skill_lvl")) + float(prof.get("wa_skill_lvl"))
                    num_skills += 2
                    if prof.get("exp") > max_exp:
                        max_exp = prof.get("exp")
                    if prof.get("techid") in matched_tech_ids:
                        skill_match_score += float(prof.get("tech_skill_lvl")) * 1.5
                        
                avg_skill_rate = total_skill_rate / num_skills if num_skills > 0 else 0
                cert_count = certs_map.get(emp_id, 0)
                
                desig_weight = 0
                desig_lower = (emp.get("designation") or '').lower()
                if any(k in desig_lower for k in ('lead', 'head', 'principal')):
                    desig_weight = 5
                elif 'senior' in desig_lower:
                    desig_weight = 3
                    
                workload = w1_map.get(emp_id, 0) + w2_map.get(emp_id, 0)
                
                score = skill_match_score + (avg_skill_rate * 0.8) + (max_exp * 0.6) + (cert_count * 1.2) + desig_weight
                
                candidate_scores.append({
                    **emp,
                    "score": round(score, 2),
                    "certs_count": cert_count,
                    "max_exp": max_exp,
                    "workload": workload,
                    "matched_skills_count": len([p for p in emp_profiles if p.get("techid") in matched_tech_ids])
                })
                
            candidate_scores.sort(key=lambda x: x["score"], reverse=True)
            return {"success": True, "candidates": candidate_scores[:5]}

        elif action == 'assign_team_head':
            projectid = body.get("projectid")
            empid = body.get("empid")
            limit = body.get("limit", 10)
            reason = body.get("reason")
            
            if not projectid or not empid:
                return Response(content=json.dumps({"success": False, "msg": "Project ID and Employee ID required."}), media_type="application/json", status_code=400)
                
            employee = await db_get("SELECT empname, email FROM employees WHERE empid = ?", [empid])
            if not employee:
                return Response(content=json.dumps({"success": False, "msg": "Employee not found."}), media_type="application/json", status_code=404)
                
            proj = await db_get("SELECT * FROM projects WHERE projectid = ?", [projectid])
            if not proj:
                return Response(content=json.dumps({"success": False, "msg": "Project not found."}), media_type="application/json", status_code=404)
                
            old_th_empid = proj.get("team_head_empid")
            hr_name = user.get("fullname") if user else 'HR Manager'
            
            async with aiosqlite.connect(DB_PATH) as db:
                db.row_factory = aiosqlite.Row
                if old_th_empid and int(old_th_empid) != int(empid):
                    active_cnt = (await db_get("SELECT COUNT(*) as count FROM projects WHERE team_head_empid = ? AND projectid != ?", [old_th_empid, int(projectid)])).get("count", 0)
                    if active_cnt == 0:
                        await db.execute("UPDATE users SET role = 'employee' WHERE empid = ?", [old_th_empid])
                        
                    old_userid = f"emp_{str(old_th_empid).zfill(3)}"
                    await db.execute(
                        """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
                         VALUES (?, 'hr_manager', 'HR Manager', '⚠️ Unassigned from Team Head role', ?, 'team_assignment', datetime('now', 'localtime'))""",
                        [old_userid, f"You have been unassigned as the Team Head for project '{proj.get('name')}'. Reason: {reason or 'Reassigned by HR'}"]
                    )
                    
                await db.execute("UPDATE projects SET team_head_empid = ?, max_employees = ?, status = 'awaiting_team' WHERE projectid = ?", [int(empid), int(limit), int(projectid)])
                
                userid_new = f"emp_{str(empid).zfill(3)}"
                await db.execute("UPDATE users SET role = 'team_head' WHERE empid = ?", [int(empid)])
                
                msg = f"You have been selected as the Team Head for project '{proj.get('name')}'. Max employees: {limit}. Log in and proceed to recruit members."
                await db.execute(
                    """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp) 
                     VALUES (?, 'hr_manager', 'HR Manager', '🎯 Selected as Team Head', ?, 'team_assignment', datetime('now', 'localtime'))""",
                    [userid_new, msg]
                )
                
                log_msg = f"Employee {employee.get('empname')} assigned as Team Head. Max employee limit set to {limit}."
                if old_th_empid and int(old_th_empid) != int(empid):
                    log_msg += f" (Reassigned from employee ID {old_th_empid})"
                await db.execute(
                    "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Team Head Assigned', ?, ?, datetime('now', 'localtime'))",
                    [projectid, hr_name, log_msg]
                )
                await db.commit()
            return {"success": True, "msg": "Team Head assigned successfully."}

        elif action == 'team_head_analyze_skills':
            projectid = request.query_params.get("projectid")
            if not projectid:
                return Response(content=json.dumps({"success": False, "msg": "Project ID required."}), media_type="application/json", status_code=400)
                
            proj = await db_get("SELECT * FROM projects WHERE projectid = ?", [projectid])
            if not proj:
                return Response(content=json.dumps({"success": False, "msg": "Project not found."}), media_type="application/json", status_code=404)
                
            desc = f"{proj.get('name')} {proj.get('description') or ''} {proj.get('topic') or ''}".lower()
            roles_list = await db_all("SELECT roleid, roledesc FROM roles")
            techs_list = await db_all("SELECT techid, techdesc FROM technologies")
            workareas_list = await db_all("SELECT workareaid, workareadesc FROM workareas")
            
            skills_required = []
            mappings = {
                1: ["business", "analyst", "requirements", "flow", "use case"],
                2: ["ui", "ux", "design", "figma", "wireframe", "css", "styling", "frontend"],
                3: ["frontend", "react", "angular", "javascript", "typescript", "html", "css", "web app"],
                4: ["backend", "java", "python", "node", "php", "sql", "database", "api", "rest"],
                5: ["fullstack", "full stack", "react", "node", "mern", "web"],
                6: ["testing", "qa", "quality", "selenium", "bug", "jest", "cypress"],
                7: ["devops", "cloud", "aws", "docker", "kubernetes", "ci/cd", "pipeline"],
                9: ["data", "ml", "machine learning", "python", "tensorflow", "ai", "analytics"],
                10: ["mobile", "flutter", "dart", "ios", "android", "app"]
            }
            
            for roleid, keywords in mappings.items():
                if any(kw in desc for kw in keywords):
                    matched_tech = None
                    if roleid == 3:
                        matched_tech = next((t for t in techs_list if t.get("techdesc").lower() in ("react.js", "angular", "javascript / typescript")), None)
                    elif roleid == 4:
                        matched_tech = next((t for t in techs_list if t.get("techdesc").lower() in ("java", "python", "node.js", "php / laravel") and t.get("techdesc").lower() in desc), None)
                        if not matched_tech:
                            matched_tech = techs_list[0]
                    elif roleid == 7:
                        matched_tech = next((t for t in techs_list if t.get("techdesc").lower() in ("docker / kubernetes", "aws / azure")), None)
                    elif roleid == 9:
                        matched_tech = next((t for t in techs_list if t.get("techdesc").lower() in ("tensorflow / ml", "python")), None)
                    elif roleid == 10:
                        matched_tech = next((t for t in techs_list if t.get("techdesc").lower() == "flutter / dart"), None)
                        
                    if not matched_tech:
                        matched_tech = next((t for t in techs_list if t.get("techdesc").lower() in desc), None)
                    if not matched_tech:
                        matched_tech = techs_list[3]  # Default JS/TS
                        
                    wa_name = 'project management'
                    if roleid == 1: wa_name = 'requirements analysis'
                    elif roleid == 2: wa_name = 'ui/ux design'
                    elif roleid == 3: wa_name = 'frontend development'
                    elif roleid == 4: wa_name = 'backend development'
                    elif roleid == 5: wa_name = 'frontend development'
                    elif roleid == 6: wa_name = 'testing & qa'
                    elif roleid == 7: wa_name = 'devops & deployment'
                    elif roleid == 9: wa_name = 'data analysis'
                    elif roleid == 10: wa_name = 'mobile development'
                    
                    matched_wa = next((wa for wa in workareas_list if wa.get("workareadesc").lower() == wa_name), workareas_list[0])
                    role_desc = next(r.get("roledesc") for r in roles_list if r.get("roleid") == roleid)
                    
                    skills_required.append({
                        "roleid": roleid,
                        "roleName": role_desc,
                        "workareaid": matched_wa.get("workareaid"),
                        "areaName": matched_wa.get("workareadesc"),
                        "techid": matched_tech.get("techid"),
                        "techName": matched_tech.get("techdesc"),
                        "count": 1,
                        "exp": 3,
                        "wa_skill_lvl": 7.0,
                        "tech_skill_lvl": 7.0
                    })
                    
            if not skills_required:
                skills_required.append({
                    "roleid": 3, "roleName": "Frontend Developer",
                    "workareaid": 3, "areaName": "Frontend Development",
                    "techid": 5, "techName": "React.js",
                    "count": 1, "exp": 3, "wa_skill_lvl": 7.0, "tech_skill_lvl": 7.0
                })
                skills_required.append({
                    "roleid": 4, "roleName": "Backend Developer",
                    "workareaid": 4, "areaName": "Backend Development",
                    "techid": 7, "techName": "Node.js",
                    "count": 1, "exp": 3, "wa_skill_lvl": 7.0, "tech_skill_lvl": 7.0
                })
            
            target_total = int(proj.get("max_employees") or 10)
            if skills_required:
                num_roles = len(skills_required)
                base_count = target_total // num_roles
                remainder = target_total % num_roles
                for idx, sr in enumerate(skills_required):
                    sr["count"] = max(1, base_count + (1 if idx < remainder else 0))

            return {"success": True, "skills": skills_required, "maxLimit": target_total}

        elif action == 'ai_copilot_analyze':
            name = request.query_params.get("name") or body.get("name") or ""
            topic = request.query_params.get("topic") or body.get("topic") or ""
            description = request.query_params.get("description") or body.get("description") or ""
            
            desc = f"{name} {topic} {description}".lower()
            matrix = []
            techs = []
            
            # Map keyword to roles
            if any(k in desc for k in ('python', 'ml', 'ai', 'data', 'model', 'clustering', 'tensorflow', 'pytorch', 'nlp')):
                matrix.append({
                    "roleid": 9, "roleName": "Data Scientist",
                    "workareaid": 9, "areaName": "Data Analysis",
                    "techid": 14, "techName": "TensorFlow / ML",
                    "count": 1, "exp": 4, "wa_skill_lvl": 8.0, "tech_skill_lvl": 8.5
                })
                techs.extend(["Python", "TensorFlow / ML"])
            if any(k in desc for k in ('react', 'frontend', 'web', 'ui', 'ux', 'design', 'figma', 'html', 'css', 'styling')):
                matrix.append({
                    "roleid": 2, "roleName": "UI/UX Designer",
                    "workareaid": 2, "areaName": "UI/UX Design",
                    "techid": 4, "techName": "JavaScript / TypeScript",
                    "count": 1, "exp": 3, "wa_skill_lvl": 7.5, "tech_skill_lvl": 7.8
                })
                matrix.append({
                    "roleid": 3, "roleName": "Frontend Developer",
                    "workareaid": 3, "areaName": "Frontend Development",
                    "techid": 5, "techName": "React.js",
                    "count": 1, "exp": 3, "wa_skill_lvl": 7.5, "tech_skill_lvl": 8.0
                })
                techs.extend(["React.js", "JavaScript / TypeScript"])
            if any(k in desc for k in ('node', 'backend', 'api', 'database', 'sqlite', 'sql', 'server', 'laravel', 'php', 'django')):
                if 'php' in desc or 'laravel' in desc:
                    matrix.append({
                        "roleid": 4, "roleName": "Backend Developer",
                        "workareaid": 4, "areaName": "Backend Development",
                        "techid": 8, "techName": "PHP / Laravel",
                        "count": 1, "exp": 4, "wa_skill_lvl": 8.0, "tech_skill_lvl": 8.2
                    })
                    techs.append("PHP / Laravel")
                else:
                    matrix.append({
                        "roleid": 4, "roleName": "Backend Developer",
                        "workareaid": 4, "areaName": "Backend Development",
                        "techid": 7, "techName": "Node.js",
                        "count": 1, "exp": 4, "wa_skill_lvl": 8.0, "tech_skill_lvl": 8.2
                    })
                    techs.append("Node.js")
            if any(k in desc for k in ('cloud', 'aws', 'devops', 'docker', 'deploy', 'ci/cd', 'kubernetes')):
                matrix.append({
                    "roleid": 7, "roleName": "DevOps Engineer",
                    "workareaid": 7, "areaName": "DevOps & Deployment",
                    "techid": 12, "techName": "Docker / Kubernetes",
                    "count": 1, "exp": 5, "wa_skill_lvl": 8.5, "tech_skill_lvl": 8.7
                })
                techs.extend(["Docker / Kubernetes", "AWS / Azure"])
            if any(k in desc for k in ('mobile', 'app', 'android', 'ios', 'react native', 'flutter')):
                matrix.append({
                    "roleid": 10, "roleName": "Mobile Developer",
                    "workareaid": 8, "areaName": "Mobile Development",
                    "techid": 9, "techName": "Flutter / Dart",
                    "count": 1, "exp": 3, "wa_skill_lvl": 7.5, "tech_skill_lvl": 8.0
                })
                techs.append("Flutter / Dart")
            if any(k in desc for k in ('test', 'qa', 'jest', 'cypress', 'selenium', 'quality')):
                matrix.append({
                    "roleid": 6, "roleName": "QA Engineer",
                    "workareaid": 6, "areaName": "Testing & QA",
                    "techid": 4, "techName": "JavaScript / TypeScript",
                    "count": 1, "exp": 2, "wa_skill_lvl": 7.0, "tech_skill_lvl": 7.5
                })
                techs.append("JavaScript / TypeScript")

            if not matrix:
                matrix.append({
                    "roleid": 4, "roleName": "Backend Developer",
                    "workareaid": 4, "areaName": "Backend Development",
                    "techid": 7, "techName": "Node.js",
                    "count": 1, "exp": 3, "wa_skill_lvl": 7.5, "tech_skill_lvl": 7.8
                })
                matrix.append({
                    "roleid": 3, "roleName": "Frontend Developer",
                    "workareaid": 3, "areaName": "Frontend Development",
                    "techid": 5, "techName": "React.js",
                    "count": 1, "exp": 2, "wa_skill_lvl": 7.0, "tech_skill_lvl": 7.5
                })
                techs.extend(["Node.js", "React.js"])

            complexity = 'High' if len(desc) > 300 or len(matrix) >= 4 else ('Medium' if len(matrix) >= 2 else 'Low')
            est_team_size = sum(x["count"] for x in matrix)
            est_duration = '12 weeks' if complexity == 'High' else ('8 weeks' if complexity == 'Medium' else '4 weeks')
            confidence = random.randint(88, 98)

            active_heads = [r["team_head_empid"] for r in await db_all("SELECT DISTINCT team_head_empid FROM projects WHERE status = 'active' AND team_head_empid IS NOT NULL")]
            all_heads = await db_all("""
                SELECT e.empid, e.empname, e.designation, e.department, e.email,
                       COALESCE(p.rating, 8.0) as rating,
                       (SELECT COUNT(*) FROM certifications WHERE empid = e.empid AND status = 'approved') as certsCount
                FROM employees e
                LEFT JOIN (
                  SELECT target_id, AVG(rating) as rating 
                  FROM performance_reviews 
                  WHERE target_type = 'teamhead' OR target_type = 'employee'
                  GROUP BY target_id
                ) p ON e.empid = p.target_id
            """)
            
            ranked_heads = []
            for h in all_heads:
                empid = h["empid"]
                is_active_head = empid in active_heads
                
                # Check tech match
                user_profiles = await db_all("SELECT techid FROM empprofiles WHERE empid = ?", [empid])
                user_techs = [p["techid"] for p in user_profiles]
                matched_tech_count = sum(1 for m in matrix if m["techid"] in user_techs)
                
                score = float(h["rating"]) * 2.0 + float(h["certsCount"]) * 1.5 + matched_tech_count * 3.0
                if is_active_head:
                    score -= 5.0
                    workload = 'Active Lead'
                    availability = 'Busy'
                else:
                    workload = 'Idle'
                    availability = 'Available'
                    
                desig_lower = (h["designation"] or '').lower()
                if any(x in desig_lower for x in ('lead', 'head', 'manager', 'senior')):
                    score += 4.0
                    
                ranked_heads.append({
                    "empid": empid,
                    "empname": h["empname"],
                    "designation": h["designation"],
                    "department": h["department"],
                    "email": h["email"],
                    "leadershipScore": round(float(h["rating"]), 1),
                    "certsCount": int(h["certsCount"]),
                    "workload": workload,
                    "availability": availability,
                    "matchPercent": min(98, max(50, int(score * 4.5))),
                    "confidence": min(96, max(45, int(score * 4.2))),
                    "score": round(score, 1)
                })
            ranked_heads.sort(key=lambda x: x["score"], reverse=True)

            active_devs = [r["empid"] for r in await db_all("""
                SELECT DISTINCT tm.empid FROM team_members tm
                INNER JOIN teams t ON tm.teamid = t.teamid
                INNER JOIN projects p ON t.projectid = p.projectid
                WHERE p.status = 'active'
            """)]
            
            devs_by_role = {}
            for role_item in matrix:
                roleid = role_item["roleid"]
                techid = role_item["techid"]
                key = f"{roleid}_{techid}"
                
                candidates = await db_all("""
                    SELECT e.empid, e.empname, e.designation, e.department, e.email,
                           p.wa_skill_lvl, p.tech_skill_lvl, p.exp,
                           COALESCE((SELECT AVG(rating) FROM performance_reviews WHERE target_id = e.empid), 8.0) as perf_rating
                    FROM empprofiles p
                    INNER JOIN employees e ON p.empid = e.empid
                    WHERE p.roleid = ? AND p.techid = ?
                """, [roleid, techid])
                
                ranked_candidates = []
                for c in candidates:
                    empid = c["empid"]
                    is_allocated = empid in active_devs
                    
                    score = (float(c["wa_skill_lvl"]) + float(c["tech_skill_lvl"])) * 1.2 + float(c["exp"]) * 0.8 + float(c["perf_rating"]) * 1.5
                    if is_allocated:
                        score -= 6.0
                        workload = 'Busy'
                        availability = 'Allocated'
                    else:
                        workload = 'Idle'
                        availability = 'Available'
                        
                    ranked_candidates.append({
                        "empid": empid,
                        "empname": c["empname"],
                        "designation": c["designation"],
                        "department": c["department"],
                        "email": c["email"],
                        "exp": c["exp"],
                        "tech_lvl": c["tech_skill_lvl"],
                        "wa_lvl": c["wa_skill_lvl"],
                        "performanceRating": round(float(c["perf_rating"]), 1),
                        "workload": workload,
                        "availability": availability,
                        "matchPercent": min(98, max(50, int(score * 4.5))),
                        "confidence": min(96, max(45, int(score * 4.2))),
                        "score": round(score, 1)
                    })
                ranked_candidates.sort(key=lambda x: x["score"], reverse=True)
                devs_by_role[key] = ranked_candidates[:8]

            return {
                "success": True,
                "complexity": complexity,
                "duration": est_duration,
                "teamSize": est_team_size,
                "confidence": confidence,
                "techs": techs,
                "matrix": matrix,
                "teamHeads": ranked_heads[:8],
                "developers": devs_by_role
            }

        elif action == 'ai_one_click_deploy':
            check_auth('hr')
            name = body.get("name")
            client = body.get("client")
            description = body.get("description")
            topic = body.get("topic")
            startdate = body.get("startdate")
            enddate = body.get("enddate")
            max_employees = body.get("max_employees", 10)
            client_phone = body.get("client_phone")
            client_email = body.get("client_email")
            client_address = body.get("client_address")

            if not name or not client:
                return Response(content=json.dumps({"success": False, "msg": "Project Name and Client are required."}), media_type="application/json", status_code=400)
            if not startdate or not enddate:
                return Response(content=json.dumps({"success": False, "msg": "Start Date and Deadline are required."}), media_type="application/json", status_code=400)

            hr_name = user.get("fullname") if user else 'HR Manager'
            desc = f"{name} {topic or ''} {description or ''}".lower()
            matrix = []
            techs = []

            # 1. Map keyword to roles
            if any(k in desc for k in ('python', 'ml', 'ai', 'data', 'model', 'clustering', 'tensorflow', 'pytorch', 'nlp')):
                matrix.append({
                    "roleid": 9, "roleName": "Data Scientist",
                    "workareaid": 9, "areaName": "Data Analysis",
                    "techid": 14, "techName": "TensorFlow / ML",
                    "count": 1, "exp": 4, "wa_skill_lvl": 8.0, "tech_skill_lvl": 8.5
                })
                techs.extend(["Python", "TensorFlow / ML"])
            if any(k in desc for k in ('react', 'frontend', 'web', 'ui', 'ux', 'design', 'figma', 'html', 'css', 'styling')):
                matrix.append({
                    "roleid": 2, "roleName": "UI/UX Designer",
                    "workareaid": 2, "areaName": "UI/UX Design",
                    "techid": 4, "techName": "JavaScript / TypeScript",
                    "count": 1, "exp": 3, "wa_skill_lvl": 7.5, "tech_skill_lvl": 7.8
                })
                matrix.append({
                    "roleid": 3, "roleName": "Frontend Developer",
                    "workareaid": 3, "areaName": "Frontend Development",
                    "techid": 5, "techName": "React.js",
                    "count": 1, "exp": 3, "wa_skill_lvl": 7.5, "tech_skill_lvl": 8.0
                })
                techs.extend(["React.js", "JavaScript / TypeScript"])
            if any(k in desc for k in ('node', 'backend', 'api', 'database', 'sqlite', 'sql', 'server', 'laravel', 'php', 'django')):
                if 'php' in desc or 'laravel' in desc:
                    matrix.append({
                        "roleid": 4, "roleName": "Backend Developer",
                        "workareaid": 4, "areaName": "Backend Development",
                        "techid": 8, "techName": "PHP / Laravel",
                        "count": 1, "exp": 4, "wa_skill_lvl": 8.0, "tech_skill_lvl": 8.2
                    })
                    techs.append("PHP / Laravel")
                else:
                    matrix.append({
                        "roleid": 4, "roleName": "Backend Developer",
                        "workareaid": 4, "areaName": "Backend Development",
                        "techid": 7, "techName": "Node.js",
                        "count": 1, "exp": 4, "wa_skill_lvl": 8.0, "tech_skill_lvl": 8.2
                    })
                    techs.append("Node.js")
            if any(k in desc for k in ('cloud', 'aws', 'devops', 'docker', 'deploy', 'ci/cd', 'kubernetes')):
                matrix.append({
                    "roleid": 7, "roleName": "DevOps Engineer",
                    "workareaid": 7, "areaName": "DevOps & Deployment",
                    "techid": 12, "techName": "Docker / Kubernetes",
                    "count": 1, "exp": 5, "wa_skill_lvl": 8.5, "tech_skill_lvl": 8.7
                })
                techs.extend(["Docker / Kubernetes", "AWS / Azure"])
            if any(k in desc for k in ('mobile', 'app', 'android', 'ios', 'react native', 'flutter')):
                matrix.append({
                    "roleid": 10, "roleName": "Mobile Developer",
                    "workareaid": 8, "areaName": "Mobile Development",
                    "techid": 9, "techName": "Flutter / Dart",
                    "count": 1, "exp": 3, "wa_skill_lvl": 7.5, "tech_skill_lvl": 8.0
                })
                techs.append("Flutter / Dart")
            if any(k in desc for k in ('test', 'qa', 'jest', 'cypress', 'selenium', 'quality')):
                matrix.append({
                    "roleid": 6, "roleName": "QA Engineer",
                    "workareaid": 6, "areaName": "Testing & QA",
                    "techid": 4, "techName": "JavaScript / TypeScript",
                    "count": 1, "exp": 2, "wa_skill_lvl": 7.0, "tech_skill_lvl": 7.5
                })
                techs.append("JavaScript / TypeScript")

            if len(matrix) == 0:
                matrix.append({
                    "roleid": 4, "roleName": "Backend Developer",
                    "workareaid": 4, "areaName": "Backend Development",
                    "techid": 7, "techName": "Node.js",
                    "count": 1, "exp": 3, "wa_skill_lvl": 7.5, "tech_skill_lvl": 7.8
                })
                matrix.append({
                    "roleid": 3, "roleName": "Frontend Developer",
                    "workareaid": 3, "areaName": "Frontend Development",
                    "techid": 5, "techName": "React.js",
                    "count": 1, "exp": 2, "wa_skill_lvl": 7.0, "tech_skill_lvl": 7.5
                })
                techs.extend(["Node.js", "React.js"])

            async with aiosqlite.connect(DB_PATH) as db:
                db.row_factory = aiosqlite.Row
                
                # Fetch active heads and all heads
                active_heads_rows = await db_all("SELECT DISTINCT team_head_empid FROM projects WHERE status = 'active' AND team_head_empid IS NOT NULL")
                active_heads = [r["team_head_empid"] for r in active_heads_rows]
                
                all_heads = await db_all("""
                    SELECT e.empid, e.empname, e.designation, e.department, e.email,
                           COALESCE(p.rating, 8.0) as rating,
                           (SELECT COUNT(*) FROM certifications WHERE empid = e.empid AND status = 'approved') as certsCount
                    FROM employees e
                    LEFT JOIN (
                      SELECT target_id, AVG(rating) as rating 
                      FROM performance_reviews 
                      WHERE target_type = 'teamhead' OR target_type = 'employee'
                      GROUP BY target_id
                    ) p ON e.empid = p.target_id
                """)
                
                ranked_heads = []
                for h in all_heads:
                    empid = h["empid"]
                    is_active_head = empid in active_heads
                    
                    profiles_rows = await db_all("SELECT techid FROM empprofiles WHERE empid = ?", [empid])
                    user_techs = [p["techid"] for p in profiles_rows]
                    matched_tech_count = sum(1 for m in matrix if m["techid"] in user_techs)
                    
                    score = float(h["rating"]) * 2.0 + float(h["certsCount"]) * 1.5 + matched_tech_count * 3.0
                    if is_active_head:
                        score -= 5.0
                        
                    desig_lower = (h["designation"] or '').lower()
                    if any(x in desig_lower for x in ('lead', 'head', 'manager', 'senior')):
                        score += 4.0
                        
                    ranked_heads.append({
                        "empid": empid,
                        "empname": h["empname"],
                        "score": score
                    })
                    
                ranked_heads.sort(key=lambda x: x["score"], reverse=True)
                if not ranked_heads:
                    return Response(content=json.dumps({"success": False, "msg": "No Team Head candidates found."}), media_type="application/json", status_code=400)
                    
                selected_th = ranked_heads[0]
                team_head_empid = selected_th["empid"]

                # Write to database inside transaction
                cursor = await db.execute(
                    """INSERT INTO projects (name, client, description, topic, status, startdate, enddate, hrid, max_employees, 
                       team_head_empid, client_phone, client_email, client_address, createdAt) 
                       VALUES (?, ?, ?, ?, 'awaiting_team', ?, ?, 'hr_manager', ?, ?, ?, ?, ?, date('now'))""",
                    [name.strip(), client.strip(), description or None, topic or None, startdate or None, enddate or None, 
                     int(max_employees), team_head_empid, client_phone or None, client_email or None, client_address or None]
                )
                pid = cursor.lastrowid
                
                # Insert project skills
                for s in matrix:
                    await db.execute(
                        """INSERT INTO project_skills (projectid, roleid, workareaid, techid, count, exp, wa_skill_lvl, tech_skill_lvl) 
                           VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                        [pid, int(s["roleid"]), int(s["workareaid"]), int(s["techid"]), 
                         int(s.get("count", 1)), int(s.get("exp", 1)), float(s.get("wa_skill_lvl", 7.0)), float(s.get("tech_skill_lvl", 7.0))]
                    )
                    
                # Update team head role
                await db.execute("UPDATE users SET role = 'team_head' WHERE empid = ?", [team_head_empid])
                
                # Notify Team Head asking them to recruit team
                th_userid = f"emp_{str(team_head_empid).zfill(3)}"
                th_msg = (f"You have been selected as the Team Head for project '{name.strip()}'.\n\n"
                          f"📋 Project Details:\n"
                          f"- Title: {name.strip()}\n"
                          f"- Domain: {topic or 'General'}\n"
                          f"- Description: {description or 'No description provided.'}\n"
                          f"- Timeline: {startdate} to {enddate}\n"
                          f"- Maximum Resource Team Limit: {max_employees} developers.\n\n"
                          f"Please log in to your dashboard to run requirements analysis, match compatible benched employees, and confirm your team workspace.")
                await db.execute(
                    """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid) 
                       VALUES (?, 'hr_manager', 'HR Manager', '🎯 Selected as Team Head', ?, 'team_assignment', datetime('now', 'localtime'), ?)""",
                    [th_userid, th_msg, pid]
                )
                
                # Audit logs
                await db.execute("INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Project Created', ?, ?, datetime('now', 'localtime'))", [pid, hr_name, f"Project '{name.strip()}' created via AI One-Click Deploy."])
                await db.execute("INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Team Head Assigned', ?, ?, datetime('now', 'localtime'))", [pid, hr_name, f"Team Head assigned via auto-assignment."])
                
                await db.commit()
                
                target_user = await db_get("SELECT * FROM users WHERE empid = ? AND role = 'team_head'", [team_head_empid])
                if not target_user:
                    target_user = await db_get("SELECT * FROM users WHERE empid = ?", [team_head_empid])
                    
                if not target_user:
                    return Response(content=json.dumps({"success": False, "msg": "Could not find user login account for the assigned Team Head."}), media_type="application/json", status_code=500)
                    
                token_payload = {
                    "userid": target_user["userid"],
                    "fullname": target_user["fullname"],
                    "role": "team_head",
                    "empid": target_user["empid"],
                    "teamid": None
                }
                
                access_token = jwt.encode({**token_payload, "exp": datetime.datetime.utcnow() + datetime.timedelta(minutes=15)}, JWT_SECRET, algorithm="HS256")
                refresh_token = jwt.encode({"userid": target_user["userid"], "exp": datetime.datetime.utcnow() + datetime.timedelta(days=7)}, JWT_SECRET, algorithm="HS256")
                
                await db_run("UPDATE users SET refresh_token = ? WHERE userid = ?", [refresh_token, target_user["userid"]])
                
                return {
                    "success": True,
                    "msg": f"Project deployed & Team Head {target_user['fullname']} assigned. Logging in as Team Head...",
                    "projectid": pid,
                    "session": {
                        **token_payload,
                        "csrf_token": access_token,
                        "refresh_token": refresh_token
                    }
                }

        elif action == 'ai_copilot_confirm_project':
            check_auth('hr')
            name = body.get("name")
            client = body.get("client")
            description = body.get("description")
            topic = body.get("topic")
            startdate = body.get("startdate")
            enddate = body.get("enddate")
            max_employees = body.get("max_employees", 10)
            client_phone = body.get("client_phone")
            client_email = body.get("client_email")
            client_address = body.get("client_address")
            
            team_head_empid = body.get("team_head_empid")
            skills = body.get("skills", [])
            developers = body.get("developers", [])
            
            if not name or not client or not team_head_empid:
                return Response(content=json.dumps({"success": False, "msg": "Project Name, Client, and Team Head are required."}), media_type="application/json", status_code=400)
                
            hr_name = user.get("fullname") if user else 'HR Manager'
            
            async with aiosqlite.connect(DB_PATH) as db:
                db.row_factory = aiosqlite.Row
                
                # 1. Create project
                async with db.execute(
                    """INSERT INTO projects (name, client, description, topic, status, startdate, enddate, hrid, max_employees, 
                       team_head_empid, client_phone, client_email, client_address, createdAt) 
                       VALUES (?, ?, ?, ?, 'active', ?, ?, 'hr_manager', ?, ?, ?, ?, ?, date('now'))""",
                    [name.strip(), client.strip(), description or None, topic or None, startdate or None, enddate or None, 
                     int(max_employees), int(team_head_empid), client_phone or None, client_email or None, client_address or None]
                ) as cursor:
                    projectid = cursor.lastrowid
                
                # 2. Insert project skills
                if skills and isinstance(skills, list):
                    for s in skills:
                        await db.execute(
                            """INSERT INTO project_skills (projectid, roleid, workareaid, techid, count, exp, wa_skill_lvl, tech_skill_lvl) 
                               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
                            [projectid, int(s.get("roleid")), int(s.get("workareaid")), int(s.get("techid")), 
                             int(s.get("count", 1)), int(s.get("exp", 1)), float(s.get("wa_skill_lvl", 7.0)), float(s.get("tech_skill_lvl", 7.0))]
                        )
                
                # 3. Upgrade/set Team Head user role
                await db.execute("UPDATE users SET role = 'team_head' WHERE empid = ?", [int(team_head_empid)])
                
                # 4. Create team workspace
                teamname = body.get("teamname") or f"{name.strip()} Team"
                team_username = body.get("team_username") or f"team_{str(projectid).zfill(3)}"
                team_password = body.get("team_password") or "cleancode2026"
                hashed_pass = get_hash(team_password)
                
                async with db.execute(
                    """INSERT INTO teams (projectid, teamname, team_username, team_password, plain_password, createdAt) 
                       VALUES (?, ?, ?, ?, ?, date('now'))""",
                    [projectid, teamname, team_username, hashed_pass, team_password]
                ) as cursor:
                    teamid = cursor.lastrowid
                    
                # Link team to project
                await db.execute("UPDATE projects SET teamid = ? WHERE projectid = ?", [teamid, projectid])
                await db.execute("UPDATE users SET teamid = ? WHERE empid = ?", [teamid, int(team_head_empid)])
                
                # 5. Add developers to team_members & locks
                enddate_lock = enddate or "2026-12-31"
                for dev_empid in developers:
                    member_row = await db.execute_fetchall("SELECT memberid FROM empprofiles WHERE empid = ? LIMIT 1", [int(dev_empid)])
                    memberid = member_row[0][0] if member_row else int(dev_empid)
                    
                    await db.execute("INSERT INTO team_members (teamid, empid, memberid, distance) VALUES (?, ?, ?, 0.0)", [teamid, int(dev_empid), memberid])
                    await db.execute("INSERT INTO employee_project_lock (employee_id, project_id, locked_until, status) VALUES (?, ?, ?, 'locked')", [int(dev_empid), projectid, enddate_lock])
                    
                    # Notify developer
                    dev_userid = f"emp_{str(dev_empid).zfill(3)}"
                    dev_msg = f"You have been recruited to team '{teamname}' for active project '{name.strip()}'. Log in to view credentials."
                    await db.execute(
                        """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid) 
                           VALUES (?, 'hr_manager', 'HR Manager', '🎯 Assigned to Active Project', ?, 'team_assignment', datetime('now', 'localtime'), ?)""",
                        [dev_userid, dev_msg, projectid]
                    )
                
                # Notify Team Head
                th_userid = f"emp_{str(team_head_empid).zfill(3)}"
                th_msg = f"You are assigned as Team Head for project '{name.strip()}'. Team workspace '{teamname}' is active with {len(developers)} developers."
                await db.execute(
                    """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid) 
                       VALUES (?, 'hr_manager', 'HR Manager', '🎯 Project & Team Deployed', ?, 'team_assignment', datetime('now', 'localtime'), ?)""",
                    [th_userid, th_msg, projectid]
                )
                
                # Audit Logs
                await db.execute(
                    "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Project Created', ?, ?, datetime('now', 'localtime'))",
                    [projectid, hr_name, f"Project created via AI Copilot: {name.strip()}"]
                )
                await db.execute(
                    "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Team Head Assigned', ?, ?, datetime('now', 'localtime'))",
                    [projectid, hr_name, f"Team Head assigned: empid {team_head_empid}"]
                )
                await db.execute(
                    "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Team Assembled', ?, ?, datetime('now', 'localtime'))",
                    [projectid, hr_name, f"Team '{teamname}' assembled with {len(developers)} developers via AI Copilot Planner."]
                )
                await db.commit()
                
            return {"success": True, "msg": f"Project successfully created and deployed with Team Head & {len(developers)} developers!", "projectid": projectid}

        elif action == 'ai_copilot_update_team':
            check_auth('hr')
            projectid = body.get("projectid")
            name = body.get("name")
            client = body.get("client")
            description = body.get("description")
            topic = body.get("topic")
            startdate = body.get("startdate")
            enddate = body.get("enddate")
            status = body.get("status")
            team_head_empid = body.get("team_head_empid")
            developers = body.get("developers", [])
            
            if not projectid or not name or not client or not team_head_empid:
                return Response(content=json.dumps({"success": False, "msg": "Project ID, Name, Client, and Team Head are required."}), media_type="application/json", status_code=400)
                
            hr_name = user.get("fullname") if user else 'HR Manager'
            
            async with aiosqlite.connect(DB_PATH) as db:
                db.row_factory = aiosqlite.Row
                
                # Fetch old team head
                old_proj = await db_get("SELECT team_head_empid, teamid, name FROM projects WHERE projectid = ?", [int(projectid)])
                if not old_proj:
                    return Response(content=json.dumps({"success": False, "msg": "Project not found."}), media_type="application/json", status_code=404)
                    
                old_th = old_proj.get("team_head_empid")
                teamid = old_proj.get("teamid")
                
                # If no team exists, create one
                if not teamid:
                    teamname = f"{name.strip()} Team"
                    team_username = f"team_{str(projectid).zfill(3)}"
                    team_password = "cleancode2026"
                    hashed_pass = get_hash(team_password)
                    async with db.execute(
                        """INSERT INTO teams (projectid, teamname, team_username, team_password, plain_password, createdAt) 
                           VALUES (?, ?, ?, ?, ?, date('now'))""",
                        [int(projectid), teamname, team_username, hashed_pass, team_password]
                    ) as cursor:
                        teamid = cursor.lastrowid
                    await db.execute("UPDATE projects SET teamid = ? WHERE projectid = ?", [teamid, int(projectid)])
                
                # 1. Update project details
                await db.execute(
                    """UPDATE projects SET name = ?, client = ?, description = ?, topic = ?, startdate = ?, enddate = ?, 
                       status = ?, team_head_empid = ? WHERE projectid = ?""",
                    [name.strip(), client.strip(), description or None, topic or None, startdate or None, enddate or None,
                     status, int(team_head_empid), int(projectid)]
                )
                
                # 2. Team Head Reassignment check
                if old_th and int(old_th) != int(team_head_empid):
                    cnt = (await db_get("SELECT COUNT(*) as count FROM projects WHERE team_head_empid = ? AND status = 'active' AND projectid != ?", [old_th, int(projectid)])).get("count", 0)
                    if cnt == 0:
                        await db.execute("UPDATE users SET role = 'employee' WHERE empid = ?", [old_th])
                    
                    old_userid = f"emp_{str(old_th).zfill(3)}"
                    await db.execute(
                        """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid) 
                           VALUES (?, 'hr_manager', 'HR Manager', '⚠️ Reassigned from Team Head', ?, 'team_assignment', datetime('now', 'localtime'), ?)""",
                        [old_userid, f"You have been unassigned as Team Head for project '{name.strip()}' by HR.", projectid]
                    )
                
                # Upgrade new head role
                await db.execute("UPDATE users SET role = 'team_head', teamid = ? WHERE empid = ?", [teamid, int(team_head_empid)])
                
                # 3. Sync developers
                await db.execute("DELETE FROM team_members WHERE teamid = ?", [teamid])
                await db.execute("DELETE FROM employee_project_lock WHERE project_id = ?", [int(projectid)])
                
                enddate_lock = enddate or "2026-12-31"
                for dev_empid in developers:
                    member_row = await db_all("SELECT memberid FROM empprofiles WHERE empid = ? LIMIT 1", [int(dev_empid)])
                    memberid = member_row[0]["memberid"] if member_row else int(dev_empid)
                    
                    await db.execute("INSERT INTO team_members (teamid, empid, memberid, distance) VALUES (?, ?, ?, 0.0)", [teamid, int(dev_empid), memberid])
                    await db.execute("INSERT INTO employee_project_lock (employee_id, project_id, locked_until, status) VALUES (?, ?, ?, 'locked')", [int(dev_empid), int(projectid), enddate_lock])
                    
                    dev_userid = f"emp_{str(dev_empid).zfill(3)}"
                    dev_msg = f"Team configuration updated by HR. You are assigned to project '{name.strip()}'."
                    await db.execute(
                        """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid) 
                           VALUES (?, 'hr_manager', 'HR Manager', '🎯 Team Member Update', ?, 'team_assignment', datetime('now', 'localtime'), ?)""",
                        [dev_userid, dev_msg, int(projectid)]
                    )
                
                await db.execute(
                    """INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) 
                       VALUES (?, 'Team Updated', ?, ?, datetime('now', 'localtime'))""",
                    [int(projectid), hr_name, f"HR updated project details, team head, and synced {len(developers)} developers."]
                )
                await db.commit()
                
            return {"success": True, "msg": "Project configuration and team successfully updated!"}

        elif action == 'team_head_find_suitable_members':
            projectid = body.get("projectid")
            criteria = body.get("criteria", [])
            if not criteria:
                return Response(content=json.dumps({"success": False, "msg": "Criteria list cannot be empty."}), media_type="application/json", status_code=400)
                
            # Save requirements list to database for tracking
            if projectid:
                await db_run("DELETE FROM project_required_skills WHERE project_id = ?", [projectid])
                async with aiosqlite.connect(DB_PATH) as db:
                    for crit in criteria:
                        skill_name = f"{crit.get('roleName')} ({crit.get('techName')})"
                        weight = float(crit.get("tech_skill_lvl", 7.0))
                        await db.execute("INSERT INTO project_required_skills (project_id, skill_name, weight) VALUES (?, ?, ?)", [projectid, skill_name, weight])
                    await db.commit()

            suggestions = []
            for crit in criteria:
                roleid = int(crit.get("roleid"))
                waid = int(crit.get("workareaid"))
                techid = int(crit.get("techid"))
                
                ref_exp = float(crit.get("exp", 1))
                ref_wa = float(crit.get("wa_skill_lvl", 7.0))
                ref_tech = float(crit.get("tech_skill_lvl", 7.0))
                
                candidates = await db_all("""
                    SELECT p.*, e.empname, e.avatar, e.designation, e.department 
                    FROM empprofiles p 
                    INNER JOIN employees e ON p.empid = e.empid 
                    WHERE p.roleid = ? AND p.workareaid = ? AND p.techid = ?
                """, [roleid, waid, techid])
                
                eligible = []
                for c in candidates:
                    w1 = (await db_get("SELECT COUNT(*) as count FROM team_members tm INNER JOIN teams t ON tm.teamid = t.teamid INNER JOIN projects p ON t.projectid = p.projectid WHERE p.status = 'active' AND tm.empid = ?", [c.get("empid")])).get("count", 0)
                    w2 = (await db_get("SELECT COUNT(*) as count FROM projects WHERE team_head_empid = ? AND status = 'active'", [c.get("empid")])).get("count", 0)
                    workload = w1 + w2
                    
                    # Check if employee is currently locked on any project
                    active_lock = await db_get("SELECT id FROM employee_project_lock WHERE employee_id = ? AND status = 'locked' AND locked_until >= date('now')", [c.get("empid")])
                    is_locked = active_lock is not None
                    is_available = (workload == 0) and not is_locked

                    cert_count = (await db_get("SELECT COUNT(*) as count FROM certifications WHERE empid = ? AND status = 'approved'", [c.get("empid")])).get("count", 0)

                    distance = math.sqrt(
                        (c.get("exp") - ref_exp) ** 2 +
                        (c.get("wa_skill_lvl") - ref_wa) ** 2 +
                        (c.get("tech_skill_lvl") - ref_tech) ** 2
                    )
                    
                    # Skill match score
                    skill_match = 1 - (distance / math.sqrt(12 + 81 + 81))
                    match_score_pct = round(max(30, skill_match * 100))

                    c["distance"] = round(distance, 4)
                    c["workload"] = workload
                    c["is_available"] = is_available
                    c["match_score_pct"] = match_score_pct
                    c["cert_count"] = cert_count
                    c["rank"] = c.get("designation") or 'Staff'
                    c["skill_rate_score"] = round((c.get("wa_skill_lvl") + c.get("tech_skill_lvl")) / 2, 1)
                    eligible.append(c)
                    
                eligible.sort(key=lambda x: (not x["is_available"], x["distance"]))
                crit["candidates"] = eligible
                suggestions.append(crit)
            return {"success": True, "criteriaGrouped": suggestions}

        elif action == 'team_head_confirm_team':
            projectid = body.get("projectid")
            teamname = body.get("teamname")
            team_username = body.get("team_username")
            team_password = body.get("team_password")
            members = body.get("members", [])
            
            if not projectid or not teamname or not team_username or not team_password:
                return Response(content=json.dumps({"success": False, "msg": "All fields required."}), media_type="application/json", status_code=400)
                
            creator = user.get("fullname") if user else 'Team Head'
            
            async with aiosqlite.connect(DB_PATH) as db:
                db.row_factory = aiosqlite.Row
                hashed_pass = get_hash(team_password)
                async with db.execute(
                    "INSERT INTO teams (projectid, teamname, team_username, team_password, plain_password, createdAt) VALUES (?, ?, ?, ?, ?, date('now'))",
                    [int(projectid), teamname, team_username, hashed_pass, team_password]
                ) as cursor:
                    teamid = cursor.lastrowid
                    
                await db.execute("UPDATE projects SET teamid = ?, status = 'active' WHERE projectid = ?", [teamid, int(projectid)])
                
                th = await db_get("SELECT team_head_empid, name, enddate FROM projects WHERE projectid = ?", [projectid])
                head_empid = th.get("team_head_empid")
                project_name = th.get("name")
                enddate = th.get("enddate") or "2026-12-31"
                head_name = "Team Head"
                
                if head_empid:
                    await db.execute("UPDATE users SET teamid = ? WHERE empid = ? AND role = 'team_head'", [teamid, head_empid])
                    head_emp = await db_get("SELECT empname FROM employees WHERE empid = ?", [head_empid])
                    head_name = head_emp.get("empname") if head_emp else "Team Head"
                    
                for m in members:
                    await db.execute("INSERT INTO team_members (teamid, empid, memberid, distance) VALUES (?, ?, ?, ?)", [teamid, m.get("empid"), m.get("memberid"), m.get("distance", 0)])
                    await db.execute("INSERT INTO employee_project_lock (employee_id, project_id, locked_until, status) VALUES (?, ?, ?, 'locked')", [m.get("empid"), int(projectid), enddate])
                    
                    emp_userid = f"emp_{str(m.get('empid')).zfill(3)}"
                    t_title = f"🎯 Team Recruitment — {teamname}"
                    t_content = f"You are recruited to team '{teamname}' for project '{project_name}'. Team credentials: User ID: {team_username} | Pass: {team_password}"
                    await db.execute(
                        """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid) 
                         VALUES (?, 'system', 'System', ?, ?, 'team_assignment', datetime('now', 'localtime'), ?)""",
                        [emp_userid, t_title, t_content, int(projectid)]
                    )
                    
                hr_content = f"Team Head {head_name} has assembled team '{teamname}' with {len(members)} members for project '{project_name}'."
                await db.execute(
                    """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid) 
                     VALUES ('hr_manager', 'system', 'System', '🎯 Team Assembled', ?, 'team_assembly_complete', datetime('now', 'localtime'), ?)""",
                    [hr_content, int(projectid)]
                )
                
                audit_details = f"Team '{teamname}' created and assigned to project by Team Head {head_name} with {len(members)} member(s)."
                await db.execute(
                    "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Team Assembled', ?, ?, datetime('now', 'localtime'))",
                    [projectid, creator, audit_details]
                )
                await db.commit()
            return {"success": True, "msg": f'Team "{teamname}" successfully created!'}

        elif action == 'upload_team_report':
            teamid = body.get("teamid")
            projectid = body.get("projectid")
            title = body.get("title")
            summary = body.get("summary")
            work_done_pct = body.get("work_done_pct", 0)
            submitted_by = body.get("submitted_by", "Team")
            
            if not teamid or not projectid or not title:
                return Response(content=json.dumps({"success": False, "msg": "Team ID, project ID, and report title required."}), media_type="application/json", status_code=400)
                
            await db_run(
                """INSERT INTO team_reports (teamid, projectid, title, summary, work_done_pct, submitted_by, submitted_at) 
                   VALUES (?, ?, ?, ?, ?, ?, datetime('now', 'localtime'))""",
                [int(teamid), int(projectid), title.strip(), summary or '', int(work_done_pct), submitted_by]
            )
            return {"success": True, "msg": "Report submitted successfully."}

        elif action == 'get_team_reports':
            projectid = request.query_params.get("projectid")
            teamid = request.query_params.get("teamid")
            if projectid:
                return await db_all("SELECT * FROM team_reports WHERE projectid = ? ORDER BY submitted_at DESC", [projectid])
            elif teamid:
                return await db_all("SELECT * FROM team_reports WHERE teamid = ? ORDER BY submitted_at DESC", [teamid])
            else:
                return Response(content=json.dumps({"success": False, "msg": "Project ID or Team ID required."}), media_type="application/json", status_code=400)

        elif action == 'update_project_payment':
            check_auth('admin')
            projectid = body.get("projectid")
            project_payment = body.get("project_payment", 0)
            team_head_bonus = body.get("team_head_bonus", 0)
            
            if not projectid:
                return Response(content=json.dumps({"success": False, "msg": "Project ID required."}), media_type="application/json", status_code=400)
                
            old_pay = await db_get("SELECT project_payment, team_head_bonus FROM projects WHERE projectid = ?", [projectid])
            await db_run(
                "UPDATE projects SET project_payment = ?, team_head_bonus = ? WHERE projectid = ?",
                [float(project_payment), float(team_head_bonus), int(projectid)]
            )
            await db_run(
                "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Payment Details Updated', ?, ?, datetime('now', 'localtime'))",
                [projectid, user.get("userid"), f"Salary Payment updated from {old_pay.get('project_payment', 0)} to {project_payment}. Bonus updated from {old_pay.get('team_head_bonus', 0)} to {team_head_bonus}."]
            )
            return {"success": True, "msg": "Payment details updated successfully."}

        elif action == 'reset_database':
            check_auth('admin')
            try:
                # Windows safe execute of db_init.js
                subprocess.run(['node', 'scripts/db_init.js'], check=True, cwd=os.path.dirname(__file__))
                await db_run(
                    "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (NULL, 'Database Force Reset', ?, 'Force system database seed and reset.', datetime('now', 'localtime'))",
                    [user.get("userid")]
                )
                return {"success": True, "msg": "Database successfully reset and seeded!"}
            except Exception as e:
                return Response(content=json.dumps({"success": False, "msg": f"Database reset failed: {str(e)}"}), media_type="application/json", status_code=500)

        elif action == 'get_hr_stats':
            check_auth('hr')
            total_emp = (await db_get("SELECT COUNT(*) as c FROM employees")).get("c", 0)
            total_proj = (await db_get("SELECT COUNT(*) as c FROM projects")).get("c", 0)
            active_proj = (await db_get("SELECT COUNT(*) as c FROM projects WHERE status='active'")).get("c", 0)
            pending_proj = (await db_get("SELECT COUNT(*) as c FROM projects WHERE status='pending'")).get("c", 0)
            awaiting_team = (await db_get("SELECT COUNT(*) as c FROM projects WHERE status='awaiting_team'")).get("c", 0)
            completed_proj = (await db_get("SELECT COUNT(*) as c FROM projects WHERE status='completed'")).get("c", 0)
            total_teams = (await db_get("SELECT COUNT(*) as c FROM teams")).get("c", 0)
            allocated_emp = (await db_get("SELECT COUNT(DISTINCT empid) as c FROM team_members")).get("c", 0)
            pending_requests = (await db_get("SELECT COUNT(*) as c FROM requests WHERE status='pending'")).get("c", 0)
            
            recent_activity = await db_all("""
                SELECT a.*, p.name as projectName FROM audit_logs a 
                LEFT JOIN projects p ON a.projectid = p.projectid 
                ORDER BY a.timestamp DESC LIMIT 8
            """)
            upcoming_deadlines = await db_all("""
                SELECT projectid, name, client, enddate, status FROM projects 
                WHERE status IN ('active','awaiting_team','planning') AND enddate IS NOT NULL AND enddate >= date('now') 
                ORDER BY enddate ASC LIMIT 5
            """)
            return {
                "totalEmp": total_emp,
                "totalProj": total_proj,
                "activeProj": active_proj,
                "pendingProj": pending_proj,
                "awaitingTeam": awaiting_team,
                "completedProj": completed_proj,
                "totalTeams": total_teams,
                "allocatedEmp": allocated_emp,
                "pendingRequests": pending_requests,
                "benchedEmp": total_emp - allocated_emp,
                "recentActivity": recent_activity,
                "upcomingDeadlines": upcoming_deadlines
            }

        elif action == 'get_benched_employees':
            check_auth('hr')
            return await db_all("""
                SELECT e.empid, e.empname, e.designation, e.department, e.email,
                       (SELECT COUNT(*) FROM empprofiles WHERE empid = e.empid) as skillCount,
                       (SELECT COUNT(*) FROM certifications WHERE empid = e.empid AND status='approved') as certCount
                FROM employees e
                WHERE e.empid NOT IN (SELECT DISTINCT empid FROM team_members)
                ORDER BY e.empname ASC
            """)

        elif action == 'get_project_skills':
            pid = request.query_params.get("projectid")
            return await db_all("""
              SELECT ps.*, r.roledesc as roleName, w.workareadesc as areaName, t.techdesc as techName
              FROM project_skills ps
              LEFT JOIN roles r ON ps.roleid = r.roleid
              LEFT JOIN workareas w ON ps.workareaid = w.workareaid
              LEFT JOIN technologies t ON ps.techid = t.techid
              WHERE ps.projectid = ?
            """, [pid])

        elif action == 'add_project_comment':
            projectid = body.get("projectid")
            p_action = body.get("action", "Progress Update")
            details = body.get("details")
            actor = user.get("fullname") if user else 'HR Manager'
            
            await db_run(
                "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, ?, ?, ?, datetime('now','localtime'))",
                [int(projectid), p_action, actor, details or '']
            )
            return {"success": True, "msg": "Comment logged."}

        elif action == 'complete_project':
            check_auth('hr')
            projectid = body.get("projectid")
            proj = await db_get("SELECT * FROM projects WHERE projectid = ?", [projectid])
            if not proj:
                return Response(content=json.dumps({"success": False, "msg": "Project not found."}), media_type="application/json", status_code=404)
                
            hr_name = user.get("fullname") if user else 'HR Manager'
            async with aiosqlite.connect(DB_PATH) as db:
                await db.execute("UPDATE projects SET status = 'completed' WHERE projectid = ?", [int(projectid)])
                
                # Release employee project locks
                await db.execute("UPDATE employee_project_lock SET status = 'released' WHERE project_id = ?", [int(projectid)])

                # Release team members
                team_id = proj.get("teamid")
                if team_id:
                    members = await db_all("SELECT empid FROM team_members WHERE teamid = ?", [team_id])
                    for m in members:
                        emp_userid = f"emp_{str(m.get('empid')).zfill(3)}"
                        await db.execute(
                            """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp, projectid)
                             VALUES (?, 'hr_manager', 'HR Manager', '✅ Project Completed', ?, 'info', datetime('now','localtime'), ?)""",
                            [emp_userid, f"Project '{proj.get('name')}' has been completed. You are now available for new projects.", int(projectid)]
                        )
                        await db.execute("DELETE FROM users WHERE role='team' AND empid=?", [m.get("empid")])
                    await db.execute("DELETE FROM team_members WHERE teamid=?", [team_id])
                    
                # Notify team head
                head_id = proj.get("team_head_empid")
                if head_id:
                    head_userid = f"emp_{str(head_id).zfill(3)}"
                    await db.execute(
                        """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp)
                         VALUES (?, 'hr_manager', 'HR Manager', '🏁 Project Completed', ?, 'info', datetime('now','localtime'))""",
                        [head_userid, f"Project '{proj.get('name')}' has been officially marked as completed. Great work!"]
                    )
                    await db.execute("UPDATE users SET role='employee' WHERE empid=? AND role='team_head'", [head_id])
                    
                # Notify client
                client_id = proj.get("client_userid")
                if client_id:
                    await db.execute(
                        """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp)
                         VALUES (?, 'hr_manager', 'HR Manager', '🎉 Project Completed!', ?, 'info', datetime('now','localtime'))""",
                        [client_id, f"Your project '{proj.get('name')}' has been successfully completed by our team!"]
                    )
                    
                await db.execute(
                    "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Project Completed', ?, ?, datetime('now','localtime'))",
                    [projectid, hr_name, "Project marked as completed. Team released."]
                )
                await db.commit()
            return {"success": True, "msg": "Project completed and resources released."}

        elif action == 'update_project_status':
            check_auth('hr')
            projectid = body.get("projectid")
            status = body.get("status")
            await db_run("UPDATE projects SET status=? WHERE projectid=?", [status, int(projectid)])
            return {"success": True, "msg": "Project status updated."}

        elif action == 'update_max_employees':
            check_auth('hr')
            projectid = body.get("projectid")
            max_employees = body.get("max_employees")
            await db_run("UPDATE projects SET max_employees=? WHERE projectid=?", [int(max_employees), int(projectid)])
            return {"success": True, "msg": "Max employees updated."}

        elif action == 'send_notification':
            to_userid = body.get("to_userid")
            title = body.get("title")
            content = body.get("content")
            n_type = body.get("type", "info")
            from_name = user.get("fullname") if user else 'System'
            from_userid = user.get("userid") if user else 'hr_manager'
            
            await db_run(
                """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp)
                 VALUES (?, ?, ?, ?, ?, ?, datetime('now','localtime'))""",
                [to_userid, from_userid, from_name, title, content, n_type]
            )
            return {"success": True, "msg": "Notification sent."}

        elif action == 'get_user_profile':
            userid = user.get("userid") if user else None
            if not userid:
                return Response(content=json.dumps({"success": False, "msg": "Authentication required."}), media_type="application/json", status_code=401)
            user_row = await db_get("SELECT fullname, email, phone FROM users WHERE userid = ?", [userid])
            if not user_row:
                return Response(content=json.dumps({"success": False, "msg": "User profile not found."}), media_type="application/json", status_code=404)
            return user_row

        elif action == 'update_user_profile':
            fullname = body.get("fullname")
            email = body.get("email")
            phone = body.get("phone")
            userid = user.get("userid") if user else None
            if not userid:
                return Response(content=json.dumps({"success": False, "msg": "Authentication required."}), media_type="application/json", status_code=401)
                
            await db_run(
                "UPDATE users SET fullname = ?, email = ?, phone = ? WHERE userid = ?",
                [fullname.strip(), email.strip() if email else None, phone.strip() if phone else None, userid]
            )
            return {"success": True, "msg": "Profile updated successfully."}

        elif action == 'admin_reset_password':
            check_auth('admin')
            target_userid = body.get("targetUserid")
            if not target_userid:
                return Response(content=json.dumps({"success": False, "msg": "Target User ID required."}), media_type="application/json", status_code=400)
                
            temp_pass = 'temp_' + "".join(random.choices(string.ascii_uppercase + string.digits, k=6))
            hashed = get_hash(temp_pass)
            
            async with aiosqlite.connect(DB_PATH) as db:
                await db.execute("UPDATE users SET password = ?, temp_password = ?, failed_attempts = 0, refresh_token = NULL WHERE userid = ?", [hashed, temp_pass, target_userid])
                await db.execute(
                    "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (NULL, 'Admin Reset Password', ?, ?, datetime('now', 'localtime'))",
                    [user.get("userid"), f"Reset password for {target_userid}. Temp password generated: {temp_pass}"]
                )
                await db.commit()
            return {"success": True, "msg": "Password successfully reset.", "tempPass": temp_pass}

        elif action == 'forgot_password':
            email = body.get("email")
            if not email:
                return Response(content=json.dumps({"success": False, "msg": "Email address required."}), media_type="application/json", status_code=400)
                
            user_row = await db_get("SELECT userid, fullname FROM users WHERE email = ?", [email.strip()])
            if not user_row:
                return Response(content=json.dumps({"success": False, "msg": "No user account matches that email address."}), media_type="application/json", status_code=404)
                
            token = 'RST-' + "".join(random.choices(string.ascii_uppercase + string.digits, k=13))
            expiry = (datetime.datetime.now() + datetime.timedelta(hours=1)).isoformat()
            
            await db_run("UPDATE users SET reset_token = ?, reset_token_expiry = ? WHERE userid = ?", [token, expiry, user_row.get("userid")])
            print(f"[Forgot Password] Reset token for {user_row.get('userid')} ({email}): {token}")
            
            return {
                "success": True,
                "msg": "Password reset token generated successfully.",
                "token": token
            }

        elif action == 'reset_password_with_token':
            token = body.get("token")
            new_password = body.get("newPassword")
            if not token or not new_password:
                return Response(content=json.dumps({"success": False, "msg": "Token and new password required."}), media_type="application/json", status_code=400)
                
            user_row = await db_get("SELECT * FROM users WHERE reset_token = ?", [token])
            if not user_row:
                return Response(content=json.dumps({"success": False, "msg": "Invalid or expired reset token."}), media_type="application/json", status_code=400)
                
            now = datetime.datetime.now()
            try:
                expiry = datetime.datetime.fromisoformat(user_row.get("reset_token_expiry"))
                if now > expiry:
                    return Response(content=json.dumps({"success": False, "msg": "Reset token has expired."}), media_type="application/json", status_code=400)
            except Exception:
                return Response(content=json.dumps({"success": False, "msg": "Invalid reset token expiry format."}), media_type="application/json", status_code=400)
                
            hashed = get_hash(new_password)
            async with aiosqlite.connect(DB_PATH) as db:
                await db.execute("UPDATE users SET password = ?, temp_password = NULL, reset_token = NULL, reset_token_expiry = NULL, refresh_token = NULL WHERE userid = ?", [hashed, user_row.get("userid")])
                await db.execute(
                    "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (NULL, 'Password Reset via Token', ?, 'User reset their password self-service.', datetime('now', 'localtime'))",
                    [user_row.get("userid")]
                )
                await db.commit()
            return {"success": True, "msg": "Password successfully updated!"}

        elif action == 'refresh_token':
            refresh_token = body.get("refresh_token")
            if not refresh_token:
                return Response(content=json.dumps({"success": False, "msg": "Refresh token required."}), media_type="application/json", status_code=400)
                
            try:
                decoded = jwt.decode(refresh_token, JWT_SECRET, algorithms=["HS256"])
                user_row = await db_get("SELECT * FROM users WHERE userid = ? AND refresh_token = ?", [decoded.get("userid"), refresh_token])
                if not user_row:
                    return Response(content=json.dumps({"success": False, "msg": "Invalid or revoked refresh token."}), media_type="application/json", status_code=401)
                    
                if user_row.get("is_locked") == 1:
                    return Response(content=json.dumps({"success": False, "msg": "Account is locked."}), media_type="application/json", status_code=403)
                    
                token_payload = {
                    "userid": user_row.get("userid"),
                    "fullname": user_row.get("fullname"),
                    "role": user_row.get("role"),
                    "empid": user_row.get("empid"),
                    "teamid": user_row.get("teamid")
                }
                new_access = jwt.encode({**token_payload, "exp": datetime.datetime.utcnow() + datetime.timedelta(minutes=15)}, JWT_SECRET, algorithm="HS256")
                new_refresh = jwt.encode({"userid": user_row.get("userid"), "exp": datetime.datetime.utcnow() + datetime.timedelta(days=7)}, JWT_SECRET, algorithm="HS256")
                
                await db_run("UPDATE users SET refresh_token = ? WHERE userid = ?", [new_refresh, user_row.get("userid")])
                
                return {
                    "success": True,
                    "session": {
                        **token_payload,
                        "csrf_token": new_access,
                        "refresh_token": new_refresh
                    }
                }
            except Exception:
                return Response(content=json.dumps({"success": False, "msg": "Invalid or expired refresh token."}), media_type="application/json", status_code=401)

        # ─── TIMESHEETS, ATS CV PARSING & SKILLS GAP ACTION ENDPOINTS ───
        elif action == 'get_timesheets':
            empid = request.query_params.get("empid") or body.get("empid")
            projectid = request.query_params.get("projectid") or body.get("projectid")
            teamid = request.query_params.get("teamid") or body.get("teamid")
            status = request.query_params.get("status") or body.get("status")
            
            query = """
                SELECT ts.*, e.empname, t.title as taskTitle, p.name as projectName
                FROM timesheets ts
                INNER JOIN employees e ON ts.empid = e.empid
                INNER JOIN projects p ON ts.projectid = p.projectid
                LEFT JOIN tasks t ON ts.taskid = t.taskid
                WHERE 1=1
            """
            params = []
            if empid:
                query += " AND ts.empid = ?"
                params.append(int(empid))
            if projectid:
                query += " AND ts.projectid = ?"
                params.append(int(projectid))
            if teamid:
                query += " AND ts.empid IN (SELECT empid FROM team_members WHERE teamid = ?)"
                params.append(int(teamid))
            if status:
                query += " AND ts.status = ?"
                params.append(status)
                
            query += " ORDER BY ts.date DESC, ts.timesheetid DESC"
            return await db_all(query, params)

        elif action == 'log_timesheet':
            empid = body.get("empid")
            taskid = body.get("taskid")
            projectid = body.get("projectid")
            hours = body.get("hours")
            date = body.get("date")
            description = body.get("description")
            
            if not empid or not projectid or not hours or not date:
                return Response(content=json.dumps({"success": False, "msg": "Missing required timesheet fields."}), media_type="application/json", status_code=400)
                
            await db_run(
                """INSERT INTO timesheets (empid, taskid, projectid, hours, date, description, status)
                   VALUES (?, ?, ?, ?, ?, ?, 'pending')""",
                [int(empid), int(taskid) if taskid else None, int(projectid), float(hours), date, description or '']
            )
            return {"success": True, "msg": "Timesheet logged successfully. Awaiting approval."}

        elif action == 'approve_timesheet':
            check_auth('team_head')
            timesheetid = body.get("timesheetid")
            status = body.get("status")
            approver_name = user.get("fullname") if user else 'Approver'
            
            if not timesheetid or not status:
                return Response(content=json.dumps({"success": False, "msg": "Timesheet ID and status required."}), media_type="application/json", status_code=400)
                
            await db_run(
                """UPDATE timesheets 
                   SET status = ?, approved_by = ?, approved_at = datetime('now', 'localtime') 
                   WHERE timesheetid = ?""",
                [status, approver_name, int(timesheetid)]
            )
            return {"success": True, "msg": f"Timesheet status updated to {status}."}

        elif action == 'get_suggested_training':
            check_auth('hr')
            # Find benched employees
            benched = await db_all("""
                SELECT e.empid, e.empname, r.roledesc as roleName, e.roleid
                FROM employees e
                LEFT JOIN roles r ON e.roleid = r.roleid
                WHERE e.empid NOT IN (SELECT DISTINCT empid FROM team_members)
            """)
            
            # Find required technologies in planning projects
            required_skills = await db_all("""
                SELECT DISTINCT ps.techid, t.techdesc as techName, ps.roleid
                FROM project_skills ps
                INNER JOIN projects p ON ps.projectid = p.projectid
                INNER JOIN technologies t ON ps.techid = t.techid
                WHERE p.status = 'planning'
            """)
            
            # Match them and recommend courses
            recommendations = []
            for emp in benched:
                emp_roleid = emp.get("roleid")
                # Find tech gaps
                gaps = []
                for skill in required_skills:
                    if skill.get("roleid") == emp_roleid:
                        techid = skill.get("techid")
                        has_tech = await db_get("SELECT memberid FROM empprofiles WHERE empid = ? AND techid = ?", [emp.get("empid"), techid])
                        if not has_tech:
                            gaps.append(skill)
                            
                for gap in gaps[:2]:
                    tech_name = gap.get("techName")
                    course = await db_get("SELECT * FROM training_programs WHERE title LIKE ? OR category LIKE ? LIMIT 1", [f"%{tech_name}%", f"%{tech_name}%"])
                    if course:
                        recommendations.append({
                            "empid": emp.get("empid"),
                            "empname": emp.get("empname"),
                            "roleName": emp.get("roleName"),
                            "gapTech": tech_name,
                            "courseTitle": course.get("title"),
                            "courseid": course.get("courseid"),
                            "category": course.get("category"),
                            "duration": course.get("duration")
                        })
            return recommendations

        elif action == 'parse_cv_mock':
            filename = request.query_params.get("filename") or body.get("filename") or "Resume.pdf"
            techs = ["React.js", "Node.js", "Python", "Docker", "AWS", "Flutter"]
            random.shuffle(techs)
            extracted_skills = techs[:3]
            ats_score = random.randint(70, 96)
            exp_years = random.randint(2, 8)
            
            return {
                "success": True,
                "filename": filename,
                "ats_score": ats_score,
                "skills": extracted_skills,
                "experience": f"{exp_years} years",
                "email": f"applicant_{random.randint(100,999)}@gmail.com",
                "phone": f"+91 98{random.randint(10000000, 99999999)}",
                "sections_found": ["Work History", "Education", "Skills", "Certifications", "Projects"]
            }

        # ─── SYSTEM SETTINGS, RECRUITING BOARD, PEER REVIEWS & SIGNOFFS ───
        elif action == 'get_system_settings':
            check_auth('admin')
            return await db_all("SELECT * FROM system_settings")

        elif action == 'update_system_settings':
            check_auth('admin')
            settings = body.get("settings", {})
            async with aiosqlite.connect(DB_PATH) as db:
                for key, val in settings.items():
                    await db.execute("UPDATE system_settings SET setting_val = ? WHERE setting_key = ?", [str(val), key])
                await db.commit()
            return {"success": True, "msg": "System settings updated successfully."}

        elif action == 'get_candidates':
            check_auth('hr')
            return await db_all("SELECT * FROM candidates ORDER BY candidateid DESC")

        elif action == 'update_candidate_status':
            check_auth('hr')
            candidateid = body.get("candidateid")
            status = body.get("status")
            if not candidateid or not status:
                return Response(content=json.dumps({"success": False, "msg": "Missing candidate ID or status."}), media_type="application/json", status_code=400)
            await db_run("UPDATE candidates SET status = ? WHERE candidateid = ?", [status, int(candidateid)])
            return {"success": True, "msg": f"Candidate status updated to {status}."}

        elif action == 'submit_peer_review':
            check_auth('employee')
            reviewer_empid = body.get("reviewer_empid")
            target_empid = body.get("target_empid")
            projectid = body.get("projectid")
            rating = body.get("rating")
            feedback = body.get("feedback")
            
            if not reviewer_empid or not target_empid or not projectid or rating is None:
                return Response(content=json.dumps({"success": False, "msg": "Required peer review fields missing."}), media_type="application/json", status_code=400)
                
            await db_run(
                """INSERT INTO peer_reviews (reviewer_empid, target_empid, projectid, rating, feedback, submitted_at)
                   VALUES (?, ?, ?, ?, ?, datetime('now', 'localtime'))""",
                [int(reviewer_empid), int(target_empid), int(projectid), float(rating), feedback or '']
            )
            return {"success": True, "msg": "Peer evaluation submitted successfully."}

        elif action == 'get_peer_reviews':
            target_empid = request.query_params.get("target_empid") or body.get("target_empid")
            reviewer_empid = request.query_params.get("reviewer_empid") or body.get("reviewer_empid")
            
            query = """
                SELECT pr.*, e1.empname as reviewerName, e2.empname as targetName
                FROM peer_reviews pr
                INNER JOIN employees e1 ON pr.reviewer_empid = e1.empid
                INNER JOIN employees e2 ON pr.target_empid = e2.empid
                WHERE 1=1
            """
            params = []
            if target_empid:
                query += " AND pr.target_empid = ?"
                params.append(int(target_empid))
            if reviewer_empid:
                query += " AND pr.reviewer_empid = ?"
                params.append(int(reviewer_empid))
                
            return await db_all(query + " ORDER BY pr.reviewid DESC", params)

        elif action == 'export_audit_logs':
            check_auth('admin')
            logs = await db_all("SELECT logid, action, performed_by, details, timestamp FROM audit_logs ORDER BY logid DESC")
            # Build CSV string
            csv_lines = ["ID,Action,Performed By,Details,Timestamp"]
            for log in logs:
                details_escaped = str(log.get("details", "")).replace('"', '""')
                csv_lines.append(f'{log.get("logid")},"{log.get("action")}","{log.get("performed_by")}","{details_escaped}","{log.get("timestamp")}"')
            return Response(content="\n".join(csv_lines), media_type="text/csv", headers={"Content-Disposition": "attachment; filename=audit_logs.csv"})

        elif action == 'sign_off_milestone':
            check_auth('client')
            projectid = body.get("projectid")
            milestone_title = body.get("milestone_title")
            remarks = body.get("remarks")
            client_name = user.get("fullname") if user else 'Client'
            
            if not projectid or not milestone_title:
                return Response(content=json.dumps({"success": False, "msg": "Project ID and milestone title required."}), media_type="application/json", status_code=400)
                
            async with aiosqlite.connect(DB_PATH) as db:
                await db.execute(
                    """INSERT INTO notifications (to_userid, from_userid, from_name, title, content, type, timestamp)
                       VALUES ('hr_manager', ?, ?, '📋 Milestone Signed Off', ?, 'milestone_signoff', datetime('now', 'localtime'))""",
                    [user.get("userid"), client_name, f"Client {client_name} signed off on milestone: '{milestone_title}'. Remarks: {remarks or 'No remarks.'}"]
                )
                await db.execute(
                    "INSERT INTO audit_logs (projectid, action, performed_by, details, timestamp) VALUES (?, 'Milestone Signed Off', ?, ?, datetime('now', 'localtime'))",
                    [int(projectid), client_name, f"Signed off milestone '{milestone_title}'. Remarks: {remarks or ''}"]
                )
                await db.commit()
            return {"success": True, "msg": f"Milestone '{milestone_title}' signed off."}

        else:
            return Response(content=json.dumps({"success": False, "msg": f"Action '{action}' not found."}), media_type="application/json", status_code=404)
            
    except HTTPException as he:
        return Response(content=json.dumps({"success": False, "msg": he.detail}), media_type="application/json", status_code=he.status_code)
    except Exception as e:
        print(f"API Error on action '{action}': {str(e)}")
        return Response(content=json.dumps({"success": False, "msg": f"Server failure: {str(e)}"}), media_type="application/json", status_code=500)
