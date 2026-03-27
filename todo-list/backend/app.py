from flask import Flask, request, jsonify
from flask_cors import CORS
import json
import os
from datetime import datetime

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "*"}})

# Путь к файлу данных
DATA_DIR = os.path.join(os.path.dirname(__file__), 'data')
DATA_FILE = os.path.join(DATA_DIR, 'tasks.json')

# Создаем папку data если её нет
if not os.path.exists(DATA_DIR):
    os.makedirs(DATA_DIR)

def read_tasks():
    """Чтение задач из файла с защитой от ошибок"""
    try:
        if not os.path.exists(DATA_FILE):
            write_tasks([])
            return []
        
        with open(DATA_FILE, 'r', encoding='utf-8') as f:
            content = f.read().strip()
            if not content:
                write_tasks([])
                return []
            return json.loads(content)
    except json.JSONDecodeError:
        print("⚠️ Файл tasks.json поврежден, создаем новый...")
        write_tasks([])
        return []
    except Exception as e:
        print(f"❌ Ошибка чтения файла: {e}")
        return []

def write_tasks(tasks):
    """Запись задач в файл"""
    try:
        with open(DATA_FILE, 'w', encoding='utf-8') as f:
            json.dump(tasks, f, ensure_ascii=False, indent=2)
    except Exception as e:
        print(f"❌ Ошибка записи файла: {e}")

# ========== ЭНДПОИНТЫ API ==========

@app.route('/api/tasks', methods=['POST'])
def create_task():
    """Создать новую задачу"""
    try:
        data = request.get_json()
        
        title = data.get('title')
        description = data.get('description', '')
        priority = data.get('priority', 'medium')
        due_date = data.get('due_date', '')
        
        if not title:
            return jsonify({'error': 'Title is required'}), 400
        
        tasks = read_tasks()
        
        new_task = {
            'id': str(int(datetime.now().timestamp() * 1000)),
            'title': title,
            'description': description,
            'completed': False,
            'priority': priority,  # low, medium, high
            'due_date': due_date,
            'created_at': datetime.now().isoformat(),
            'updated_at': datetime.now().isoformat()
        }
        
        tasks.append(new_task)
        write_tasks(tasks)
        
        return jsonify(new_task), 201
    except Exception as e:
        print(f"❌ Ошибка в create_task: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/tasks', methods=['GET'])
def get_tasks():
    """Получить все задачи (с фильтрацией)"""
    try:
        status = request.args.get('status')  # all, active, completed
        priority = request.args.get('priority')
        
        tasks = read_tasks()
        
        # Фильтрация по статусу
        if status == 'active':
            tasks = [t for t in tasks if not t['completed']]
        elif status == 'completed':
            tasks = [t for t in tasks if t['completed']]
        
        # Фильтрация по приоритету
        if priority:
            tasks = [t for t in tasks if t['priority'] == priority]
        
        # Сортировка: сначала активные, потом по приоритету, потом по дате
        priority_order = {'high': 0, 'medium': 1, 'low': 2}
        tasks.sort(key=lambda x: (x['completed'], priority_order.get(x['priority'], 1), x['created_at']))
        
        return jsonify(tasks)
    except Exception as e:
        print(f"❌ Ошибка в get_tasks: {e}")
        return jsonify({'error': str(e)}), 500

@app.route('/api/tasks/<task_id>', methods=['GET'])
def get_task(task_id):
    """Получить одну задачу по ID"""
    try:
        tasks = read_tasks()
        task = next((t for t in tasks if t['id'] == task_id), None)
        
        if not task:
            return jsonify({'error': 'Task not found'}), 404
        
        return jsonify(task)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/tasks/<task_id>', methods=['PUT'])
def update_task(task_id):
    """Обновить задачу"""
    try:
        data = request.get_json()
        tasks = read_tasks()
        
        task_index = next((i for i, t in enumerate(tasks) if t['id'] == task_id), None)
        
        if task_index is None:
            return jsonify({'error': 'Task not found'}), 404
        
        # Обновляем поля
        tasks[task_index]['title'] = data.get('title', tasks[task_index]['title'])
        tasks[task_index]['description'] = data.get('description', tasks[task_index]['description'])
        tasks[task_index]['priority'] = data.get('priority', tasks[task_index]['priority'])
        tasks[task_index]['due_date'] = data.get('due_date', tasks[task_index]['due_date'])
        tasks[task_index]['updated_at'] = datetime.now().isoformat()
        
        # Если передан статус completed
        if 'completed' in data:
            tasks[task_index]['completed'] = data['completed']
        
        write_tasks(tasks)
        
        return jsonify(tasks[task_index])
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/tasks/<task_id>/toggle', methods=['PATCH'])
def toggle_task(task_id):
    """Переключить статус задачи (выполнено/не выполнено)"""
    try:
        tasks = read_tasks()
        
        task_index = next((i for i, t in enumerate(tasks) if t['id'] == task_id), None)
        
        if task_index is None:
            return jsonify({'error': 'Task not found'}), 404
        
        tasks[task_index]['completed'] = not tasks[task_index]['completed']
        tasks[task_index]['updated_at'] = datetime.now().isoformat()
        
        write_tasks(tasks)
        
        return jsonify(tasks[task_index])
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/tasks/<task_id>', methods=['DELETE'])
def delete_task(task_id):
    """Удалить задачу"""
    try:
        tasks = read_tasks()
        
        filtered_tasks = [t for t in tasks if t['id'] != task_id]
        
        if len(filtered_tasks) == len(tasks):
            return jsonify({'error': 'Task not found'}), 404
        
        write_tasks(filtered_tasks)
        
        return '', 204
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/tasks/clear/completed', methods=['DELETE'])
def clear_completed():
    """Удалить все выполненные задачи"""
    try:
        tasks = read_tasks()
        
        active_tasks = [t for t in tasks if not t['completed']]
        
        write_tasks(active_tasks)
        
        return jsonify({'message': f'Deleted {len(tasks) - len(active_tasks)} completed tasks'}), 200
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/health', methods=['GET'])
def health():
    """Проверка работоспособности"""
    return jsonify({'status': 'ok'})

if __name__ == '__main__':
    print("=" * 50)
    print("✅ To-Do List Сервер запущен!")
    print("=" * 50)
    print(f"📍 Адрес: http://localhost:5000")
    print(f"📋 API endpoints:")
    print(f"   POST   /api/tasks           - Создать задачу")
    print(f"   GET    /api/tasks           - Все задачи")
    print(f"   GET    /api/tasks?status=active - Активные задачи")
    print(f"   GET    /api/tasks?priority=high - По приоритету")
    print(f"   PUT    /api/tasks/id        - Обновить задачу")
    print(f"   PATCH  /api/tasks/id/toggle - Переключить статус")
    print(f"   DELETE /api/tasks/id        - Удалить задачу")
    print(f"   DELETE /api/tasks/clear/completed - Очистить выполненные")
    print("=" * 50)
    app.run(debug=True, port=5000)