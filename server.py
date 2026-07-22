import http.server
from http.server import HTTPServer
import json
import sqlite3
import datetime
import time
import subprocess
import os
import threading

# Database file
DB_FILE = 'tasks.db'

def init_db():
    conn = sqlite3.connect(DB_FILE)
    cursor = conn.cursor()
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            title TEXT NOT NULL,
            description TEXT,
            bs_date TEXT NOT NULL,
            ad_date TEXT NOT NULL,
            reminder_time TEXT,
            completed INTEGER DEFAULT 0,
            reminder_triggered INTEGER DEFAULT 0
        )
    """)
    conn.commit()
    conn.close()
    print("Database initialized.")

def show_toast_notification(title, body):
    # Escape single quotes and backslashes for PowerShell
    title_escaped = title.replace("'", "''").replace('"', '`"')
    body_escaped = body.replace("'", "''").replace('"', '`"')
    
    ps_script = f"""
    $AppId = '{{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}}\\WindowsPowerShell\\v1.0\\powershell.exe'
    [Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
    [Windows.Data.Xml.Dom.XmlDocument, Windows.Data.Xml.Dom.XmlDocument, ContentType = WindowsRuntime] | Out-Null
    [xml]$ToastTemplate = @"
    <toast>
        <visual>
            <binding template="ToastGeneric">
                <text>{title_escaped}</text>
                <text>{body_escaped}</text>
            </binding>
        </visual>
    </toast>
    "@
    $ToastXml = [Windows.Data.Xml.Dom.XmlDocument]::New()
    $ToastXml.LoadXml($ToastTemplate.OuterXml)
    $Toast = [Windows.UI.Notifications.ToastNotification]::New($ToastXml)
    $Notifier = [Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier($AppId)
    $Notifier.Show($Toast)
    """
    
    try:
        process = subprocess.Popen(
            ["powershell", "-NoProfile", "-Command", "-"],
            stdin=subprocess.PIPE,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True
        )
        stdout, stderr = process.communicate(input=ps_script)
        if process.returncode != 0:
            print(f"PowerShell toast failed: {stderr}")
        else:
            print(f"Toast notification sent for task: '{title}'")
    except Exception as e:
        print(f"Failed to trigger toast notification: {e}")

def reminder_checker():
    print("Background reminder thread started.")
    while True:
        try:
            conn = sqlite3.connect(DB_FILE)
            cursor = conn.cursor()
            
            now = datetime.datetime.now()
            current_ad_date = now.strftime('%Y-%m-%d')
            current_time = now.strftime('%H:%M') # "HH:MM"
            
            cursor.execute("""
                SELECT id, title, description, bs_date, ad_date, reminder_time 
                FROM tasks 
                WHERE ad_date = ? 
                  AND reminder_time IS NOT NULL 
                  AND reminder_time != ''
                  AND reminder_time <= ? 
                  AND reminder_triggered = 0 
                  AND completed = 0
            """, (current_ad_date, current_time))
            
            triggered_tasks = cursor.fetchall()
            for task in triggered_tasks:
                task_id, title, desc, bs_date, ad_date, rem_time = task
                body_text = desc if desc else f"Scheduled for {bs_date} BS at {rem_time}"
                
                show_toast_notification(title, body_text)
                
                cursor.execute("UPDATE tasks SET reminder_triggered = 1 WHERE id = ?", (task_id,))
                conn.commit()
                
            conn.close()
        except Exception as e:
            print(f"Error in reminder thread: {e}")
        
        time.sleep(10)

class CustomHandler(http.server.BaseHTTPRequestHandler):
    def log_message(self, format, *args):
        # Suppress logging to console for quiet operation unless needed
        pass

    def serve_static_file(self, filename, content_type):
        if not os.path.exists(filename):
            self.send_error(404, "File Not Found")
            return
        
        self.send_response(200)
        self.send_header('Content-Type', f'{content_type}; charset=utf-8')
        self.send_header('Cache-Control', 'no-store, no-cache, must-revalidate')
        self.end_headers()
        with open(filename, 'rb') as f:
            self.wfile.write(f.read())

    def do_GET(self):
        # Route requests
        if self.path == '/' or self.path == '/index.html':
            self.serve_static_file('index.html', 'text/html')
        elif self.path == '/index.css':
            self.serve_static_file('index.css', 'text/css')
        elif self.path == '/index.js':
            self.serve_static_file('index.js', 'application/javascript')
        elif self.path == '/nepali-date-converter.js':
            self.serve_static_file('nepali-date-converter.js', 'application/javascript')
        elif self.path == '/api/tasks':
            try:
                conn = sqlite3.connect(DB_FILE)
                cursor = conn.cursor()
                cursor.execute("""
                    SELECT id, title, description, bs_date, ad_date, reminder_time, completed, reminder_triggered 
                    FROM tasks
                    ORDER BY completed ASC, ad_date ASC, reminder_time ASC
                """)
                rows = cursor.fetchall()
                conn.close()
                
                tasks = []
                for row in rows:
                    tasks.append({
                        'id': row[0],
                        'title': row[1],
                        'description': row[2],
                        'bs_date': row[3],
                        'ad_date': row[4],
                        'reminder_time': row[5],
                        'completed': row[6],
                        'reminder_triggered': row[7]
                    })
                
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.end_headers()
                self.wfile.write(json.dumps(tasks).encode('utf-8'))
            except Exception as e:
                self.send_error(500, f"Database error: {e}")
        else:
            self.send_error(404, "File Not Found")

    def do_POST(self):
        if self.path == '/api/tasks':
            try:
                content_length = int(self.headers['Content-Length'])
                post_data = self.rfile.read(content_length)
                data = json.loads(post_data.decode('utf-8'))
                
                title = data.get('title')
                description = data.get('description', '')
                bs_date = data.get('bs_date')
                ad_date = data.get('ad_date')
                reminder_time = data.get('reminder_time', None)
                
                if not title or not bs_date or not ad_date:
                    self.send_response(400)
                    self.send_header('Content-Type', 'application/json')
                    self.end_headers()
                    self.wfile.write(json.dumps({'error': 'Missing required fields'}).encode('utf-8'))
                    return
                
                if reminder_time == '':
                    reminder_time = None
                
                conn = sqlite3.connect(DB_FILE)
                cursor = conn.cursor()
                cursor.execute("""
                    INSERT INTO tasks (title, description, bs_date, ad_date, reminder_time, completed, reminder_triggered) 
                    VALUES (?, ?, ?, ?, ?, 0, 0)
                """, (title, description, bs_date, ad_date, reminder_time))
                conn.commit()
                new_id = cursor.lastrowid
                conn.close()
                
                self.send_response(201)
                self.send_header('Content-Type', 'application/json')
                self.end_headers()
                self.wfile.write(json.dumps({'status': 'success', 'id': new_id}).encode('utf-8'))
            except Exception as e:
                self.send_error(500, f"Server error: {e}")
        else:
            self.send_error(404, "Not Found")

    def do_PUT(self):
        if self.path.startswith('/api/tasks/toggle/'):
            try:
                task_id = int(self.path.split('/')[-1])
                conn = sqlite3.connect(DB_FILE)
                cursor = conn.cursor()
                
                # Fetch current status
                cursor.execute("SELECT completed FROM tasks WHERE id = ?", (task_id,))
                row = cursor.fetchone()
                if row:
                    new_status = 1 if row[0] == 0 else 0
                    cursor.execute("""
                        UPDATE tasks 
                        SET completed = ?, reminder_triggered = 0 
                        WHERE id = ?
                    """, (new_status, task_id))
                    conn.commit()
                    response = {'status': 'success', 'completed': new_status}
                    self.send_response(200)
                else:
                    response = {'status': 'error', 'message': 'Task not found'}
                    self.send_response(404)
                
                conn.close()
                self.send_header('Content-Type', 'application/json')
                self.end_headers()
                self.wfile.write(json.dumps(response).encode('utf-8'))
            except Exception as e:
                self.send_error(500, f"Server error: {e}")
        else:
            self.send_error(404, "Not Found")

    def do_DELETE(self):
        if self.path.startswith('/api/tasks/'):
            try:
                task_id = int(self.path.split('/')[-1])
                conn = sqlite3.connect(DB_FILE)
                cursor = conn.cursor()
                cursor.execute("DELETE FROM tasks WHERE id = ?", (task_id,))
                conn.commit()
                conn.close()
                
                self.send_response(200)
                self.send_header('Content-Type', 'application/json')
                self.end_headers()
                self.wfile.write(json.dumps({'status': 'success'}).encode('utf-8'))
            except Exception as e:
                self.send_error(500, f"Server error: {e}")
        else:
            self.send_error(404, "Not Found")

def launch_edge():
    edge_path = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"
    if os.path.exists(edge_path):
        print("Launching Edge in App Mode...")
        process = subprocess.Popen([edge_path, "--app=http://localhost:8000"])
        return process
    else:
        print("Edge not found at standard path. Falling back to default web browser...")
        import webbrowser
        webbrowser.open("http://localhost:8000")
        return None

def main():
    init_db()
    
    # Start reminder checker in daemon thread
    t = threading.Thread(target=reminder_checker, daemon=True)
    t.start()
    
    # Start server
    server = HTTPServer(('localhost', 8000), CustomHandler)
    server_thread = threading.Thread(target=server.serve_forever)
    server_thread.daemon = True
    server_thread.start()
    print("Local HTTP Server started on http://localhost:8000")
    
    # Launch Edge application window
    launch_edge()
    
    # Keep running until Ctrl+C
    print("Application running. Press Ctrl+C in this console window to stop the server.")
    try:
        while True:
            time.sleep(1)
    except KeyboardInterrupt:
        print("Shutting down server...")
        server.shutdown()
            
    print("Application closed.")

if __name__ == '__main__':
    main()
