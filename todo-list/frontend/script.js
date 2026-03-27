const API_URL = 'http://localhost:5000/api';

let messageHistory = [];
let currentFilter = 'all';
let currentPriority = 'all';
let allTasks = []; // Массив для хранения ВСЕХ задач

// DOM элементы
const chatMessages = document.getElementById('chatMessages');
const userInput = document.getElementById('userInput');
const sendBtn = document.getElementById('sendBtn');
const apiStatus = document.getElementById('apiStatus');
const clearHistoryBtn = document.getElementById('clearHistoryBtn');
const clearCompletedBtn = document.getElementById('clearCompletedBtn');

// Ключ для localStorage
const STORAGE_KEY = 'todo_messages';

// Сохранение истории
function saveHistory() {
    try {
        const messagesToSave = messageHistory.map(msg => ({
            type: msg.type,
            content: msg.content,
            isHtml: msg.isHtml || false,
            isUser: msg.isUser || false,
            timestamp: msg.timestamp
        }));
        localStorage.setItem(STORAGE_KEY, JSON.stringify(messagesToSave));
    } catch (error) {
        console.error('Ошибка сохранения истории:', error);
    }
}

// Загрузка истории
function loadHistory() {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);
        if (saved) {
            const messages = JSON.parse(saved);
            messageHistory = messages;
            messages.forEach(msg => {
                restoreMessage(msg.type, msg.content, msg.isHtml, msg.isUser);
            });
            console.log(`✅ Загружено ${messages.length} сообщений из истории`);
        }
    } catch (error) {
        console.error('Ошибка загрузки истории:', error);
    }
}

// Восстановление сообщения
function restoreMessage(type, content, isHtml = false, isUser = false) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${isUser ? 'user-message' : 'bot-message'}`;
    
    if (isHtml) {
        messageDiv.innerHTML = `<div class="message-content"><div class="message-text">${content}</div></div>`;
    } else {
        messageDiv.innerHTML = `<div class="message-content"><div class="message-text">${escapeHtml(content)}</div></div>`;
    }
    
    chatMessages.appendChild(messageDiv);
}

// Добавление сообщения
function addMessageToChat(type, content, isHtml = false, isUser = false) {
    const messageDiv = document.createElement('div');
    messageDiv.className = `message ${isUser ? 'user-message' : 'bot-message'}`;
    messageDiv.innerHTML = isUser 
        ? `<div class="message-content"><div class="message-text">${escapeHtml(content)}</div></div>`
        : `<div class="message-content"><div class="bot-icon">🤖</div><div class="message-text">${isHtml ? content : escapeHtml(content)}</div></div>`;
    
    chatMessages.appendChild(messageDiv);
    messageDiv.scrollIntoView({ behavior: 'smooth' });
    
    if (type !== 'form') {
        messageHistory.push({
            type: type,
            content: content,
            isHtml: isHtml,
            isUser: isUser,
            timestamp: Date.now()
        });
        saveHistory();
    }
}

function addUserMessage(text) {
    addMessageToChat('user', text, false, true);
}

function addBotMessage(text, isHtml = false) {
    addMessageToChat('bot', text, isHtml, false);
}

// Добавление формы
function addForm(formHtml) {
    const formDiv = document.createElement('div');
    formDiv.className = 'form-message';
    formDiv.innerHTML = formHtml;
    chatMessages.appendChild(formDiv);
    formDiv.scrollIntoView({ behavior: 'smooth' });
}

// Проверка соединения
async function checkConnection() {
    try {
        const response = await fetch(`${API_URL}/health`);
        if (response.ok) {
            apiStatus.innerHTML = '<span class="status-dot online"></span><span>Сервер онлайн</span>';
            return true;
        } else {
            throw new Error('Server error');
        }
    } catch (error) {
        apiStatus.innerHTML = '<span class="status-dot offline"></span><span>Сервер недоступен</span>';
        addBotMessage('⚠️ Не удалось подключиться к серверу. Запустите backend: python app.py');
        return false;
    }
}

// Обновление статистики (на основе ВСЕХ задач)
function updateGlobalStats(tasks) {
    const total = tasks.length;
    const active = tasks.filter(t => !t.completed).length;
    const completed = tasks.filter(t => t.completed).length;
    
    document.getElementById('totalTasks').textContent = total;
    document.getElementById('activeTasks').textContent = active;
    document.getElementById('completedTasks').textContent = completed;
    document.getElementById('allCount').textContent = total;
    document.getElementById('activeCount').textContent = active;
    document.getElementById('completedCount').textContent = completed;
    
    // Сохраняем в localStorage для быстрого отображения при загрузке
    localStorage.setItem('todo_stats', JSON.stringify({ total, active, completed }));
}

// Загрузка всех задач с сервера
async function loadAllTasks() {
    try {
        const response = await fetch(`${API_URL}/tasks`);
        if (response.ok) {
            allTasks = await response.json();
            updateGlobalStats(allTasks);
            console.log(`✅ Загружено ${allTasks.length} задач: активных - ${allTasks.filter(t => !t.completed).length}, выполненных - ${allTasks.filter(t => t.completed).length}`);
            return allTasks;
        }
    } catch (error) {
        console.error('Ошибка загрузки задач:', error);
        // Пытаемся загрузить из localStorage
        const savedStats = localStorage.getItem('todo_stats');
        if (savedStats) {
            const stats = JSON.parse(savedStats);
            document.getElementById('totalTasks').textContent = stats.total;
            document.getElementById('activeTasks').textContent = stats.active;
            document.getElementById('completedTasks').textContent = stats.completed;
            document.getElementById('allCount').textContent = stats.total;
            document.getElementById('activeCount').textContent = stats.active;
            document.getElementById('completedCount').textContent = stats.completed;
        }
    }
    return [];
}

// Фильтрация задач для отображения
function filterTasksForDisplay(tasks) {
    let filtered = [...tasks];
    
    // Фильтр по статусу
    if (currentFilter === 'active') {
        filtered = filtered.filter(t => !t.completed);
    } else if (currentFilter === 'completed') {
        filtered = filtered.filter(t => t.completed);
    }
    
    // Фильтр по приоритету
    if (currentPriority !== 'all') {
        filtered = filtered.filter(t => t.priority === currentPriority);
    }
    
    // Сортировка: сначала активные, потом по приоритету, потом по дате
    const priorityOrder = {'high': 0, 'medium': 1, 'low': 2};
    filtered.sort((a, b) => {
        if (a.completed !== b.completed) {
            return a.completed ? 1 : -1;
        }
        return priorityOrder[a.priority] - priorityOrder[b.priority];
    });
    
    return filtered;
}

// Показать задачи (с учетом текущих фильтров)
async function showAllTasks() {
    try {
        // Если у нас еще нет загруженных задач, загружаем
        if (allTasks.length === 0) {
            await loadAllTasks();
        }
        
        // Фильтруем задачи для отображения
        const filteredTasks = filterTasksForDisplay(allTasks);
        
        if (filteredTasks.length === 0) {
            let message = '';
            if (currentFilter === 'active') message = '📭 Нет активных задач.';
            else if (currentFilter === 'completed') message = '📭 Нет выполненных задач.';
            else if (currentPriority !== 'all') message = `📭 Нет задач с приоритетом "${getPriorityName(currentPriority)}".`;
            else message = '📭 Нет задач. Создайте первую!';
            addBotMessage(message);
            return;
        }
        
        let tasksHtml = '<div><strong>📋 Список задач:</strong><br><br>';
        filteredTasks.forEach(task => {
            const priorityClass = `priority-${task.priority}`;
            const completedClass = task.completed ? 'completed' : '';
            const priorityText = {
                'high': '🔥 Высокий',
                'medium': '⚡ Средний',
                'low': '💚 Низкий'
            }[task.priority];
            
            tasksHtml += `
                <div class="task-card ${priorityClass} ${completedClass}">
                    <div class="task-header">
                        <input type="checkbox" class="task-checkbox" 
                               ${task.completed ? 'checked' : ''} 
                               onclick="toggleTask('${task.id}')">
                        <div class="task-title">${escapeHtml(task.title)}</div>
                        <div class="task-priority">${priorityText}</div>
                    </div>
                    ${task.description ? `<div class="task-description">${escapeHtml(task.description)}</div>` : ''}
                    <div class="task-meta">
                        ${task.due_date ? `<span>📅 ${task.due_date}</span>` : ''}
                        <span>🆔 ${task.id}</span>
                    </div>
                    <div class="task-actions">
                        <button class="btn-delete" onclick="deleteTask('${task.id}')">🗑️ Удалить</button>
                    </div>
                </div>
            `;
        });
        
        // Добавляем информацию о текущих фильтрах
        let filterInfo = '';
        if (currentFilter !== 'all') {
            filterInfo += ` [${currentFilter === 'active' ? 'активные' : 'выполненные'}]`;
        }
        if (currentPriority !== 'all') {
            filterInfo += ` [приоритет: ${getPriorityName(currentPriority)}]`;
        }
        if (filterInfo) {
            tasksHtml = `<div>🔍 Показаны${filterInfo} задачи (всего: ${allTasks.length})</div><br>` + tasksHtml;
        }
        
        tasksHtml += '</div>';
        addBotMessage(tasksHtml, true);
    } catch (error) {
        addBotMessage('❌ Ошибка загрузки задач');
        console.error(error);
    }
}

// Получить название приоритета
function getPriorityName(priority) {
    const names = {
        'high': 'высокий',
        'medium': 'средний',
        'low': 'низкий'
    };
    return names[priority] || priority;
}

// Форма создания задачи
function showCreateForm() {
    const formId = Date.now();
    const priorities = [
        { value: 'high', label: '🔥 Высокий' },
        { value: 'medium', label: '⚡ Средний' },
        { value: 'low', label: '💚 Низкий' }
    ];
    
    const formHtml = `
        <div class="form-title">📝 Создание новой задачи</div>
        <div class="form-field">
            <label>Название *</label>
            <input type="text" id="title-${formId}" placeholder="Введите название задачи">
        </div>
        <div class="form-field">
            <label>Описание</label>
            <textarea id="desc-${formId}" rows="3" placeholder="Подробное описание"></textarea>
        </div>
        <div class="form-field">
            <label>Приоритет</label>
            <select id="priority-${formId}">
                ${priorities.map(p => `<option value="${p.value}">${p.label}</option>`).join('')}
            </select>
        </div>
        <div class="form-field">
            <label>Срок выполнения</label>
            <input type="date" id="dueDate-${formId}">
        </div>
        <div class="form-buttons">
            <button class="form-submit" onclick="submitCreateForm('${formId}')">✅ Создать</button>
            <button class="form-cancel" onclick="cancelForm()">❌ Отмена</button>
        </div>
        <div id="error-${formId}" class="form-error"></div>
    `;
    addForm(formHtml);
}

window.submitCreateForm = async function(formId) {
    const title = document.getElementById(`title-${formId}`).value.trim();
    const description = document.getElementById(`desc-${formId}`).value.trim();
    const priority = document.getElementById(`priority-${formId}`).value;
    const dueDate = document.getElementById(`dueDate-${formId}`).value;
    const errorDiv = document.getElementById(`error-${formId}`);
    
    if (!title) {
        errorDiv.textContent = '❌ Название задачи обязательно!';
        return;
    }
    
    try {
        const response = await fetch(`${API_URL}/tasks`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title, description, priority, due_date: dueDate })
        });
        
        if (response.ok) {
            const task = await response.json();
            addBotMessage(`✅ Задача <strong>"${task.title}"</strong> успешно создана! 🎉`, true);
            cancelForm();
            // Обновляем список всех задач
            await loadAllTasks();
            // Показываем обновленный список (с учетом текущих фильтров)
            await showAllTasks();
        } else {
            const error = await response.json();
            errorDiv.textContent = `❌ ${error.error || 'Ошибка создания'}`;
        }
    } catch (error) {
        errorDiv.textContent = '❌ Ошибка соединения с сервером';
    }
};

window.cancelForm = function() {
    const form = document.querySelector('.form-message');
    if (form) form.remove();
};

// Переключение статуса задачи
window.toggleTask = async function(taskId) {
    try {
        const response = await fetch(`${API_URL}/tasks/${taskId}/toggle`, {
            method: 'PATCH'
        });
        
        if (response.ok) {
            // Обновляем список всех задач
            await loadAllTasks();
            // Показываем обновленный список (с учетом текущих фильтров)
            await showAllTasks();
        }
    } catch (error) {
        addBotMessage('❌ Ошибка при обновлении задачи');
    }
};

// Удаление задачи
window.deleteTask = async function(taskId) {
    if (confirm('Удалить эту задачу?')) {
        try {
            const response = await fetch(`${API_URL}/tasks/${taskId}`, {
                method: 'DELETE'
            });
            
            if (response.ok) {
                addBotMessage(`✅ Задача удалена`);
                // Обновляем список всех задач
                await loadAllTasks();
                // Показываем обновленный список (с учетом текущих фильтров)
                await showAllTasks();
            }
        } catch (error) {
            addBotMessage('❌ Ошибка при удалении');
        }
    }
};

// Очистить выполненные
async function clearCompleted() {
    if (confirm('Удалить все выполненные задачи?')) {
        try {
            const response = await fetch(`${API_URL}/tasks/clear/completed`, {
                method: 'DELETE'
            });
            
            if (response.ok) {
                addBotMessage(`✅ Выполненные задачи удалены`);
                // Обновляем список всех задач
                await loadAllTasks();
                // Показываем обновленный список (с учетом текущих фильтров)
                await showAllTasks();
            }
        } catch (error) {
            addBotMessage('❌ Ошибка при очистке');
        }
    }
}

// Показать активные задачи
async function showActiveTasks() {
    currentFilter = 'active';
    currentPriority = 'all';
    updateActiveNav('active');
    // Сбрасываем выделение приоритетов
    document.querySelectorAll('.priority-btn').forEach(btn => btn.classList.remove('active'));
    await showAllTasks();
}

// Показать выполненные задачи
async function showCompletedTasks() {
    currentFilter = 'completed';
    currentPriority = 'all';
    updateActiveNav('completed');
    // Сбрасываем выделение приоритетов
    document.querySelectorAll('.priority-btn').forEach(btn => btn.classList.remove('active'));
    await showAllTasks();
}

// Показать все задачи
async function showAllTasksFilter() {
    currentFilter = 'all';
    currentPriority = 'all';
    updateActiveNav('all');
    // Сбрасываем выделение приоритетов
    document.querySelectorAll('.priority-btn').forEach(btn => btn.classList.remove('active'));
    await showAllTasks();
}

// Обновление активной навигации
function updateActiveNav(filter) {
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
    });
    const activeItem = document.querySelector(`.nav-item[data-filter="${filter}"]`);
    if (activeItem) activeItem.classList.add('active');
}

// Фильтр по приоритету
async function filterByPriority(priority) {
    currentPriority = priority;
    // Не меняем currentFilter, сохраняем текущий фильтр статуса
    document.querySelectorAll('.priority-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    const activeBtn = document.querySelector(`.priority-btn[data-priority="${priority}"]`);
    if (activeBtn) activeBtn.classList.add('active');
    await showAllTasks();
}

// Очистка истории
function clearHistory() {
    if (confirm('Очистить всю историю сообщений?')) {
        localStorage.removeItem(STORAGE_KEY);
        messageHistory = [];
        chatMessages.innerHTML = '';
        addBotMessage('👋 История очищена! Напишите "помощь" чтобы начать.');
    }
}

// Обработка команд
async function processCommand(input) {
    const lowerInput = input.toLowerCase().trim();
    
    if (lowerInput === 'создать' || lowerInput === '1') {
        showCreateForm();
        return;
    }
    
    if (lowerInput === 'показать' || lowerInput === 'все' || lowerInput === '2') {
        await showAllTasksFilter();
        return;
    }
    
    if (lowerInput === 'активные' || lowerInput === '3') {
        await showActiveTasks();
        return;
    }
    
    if (lowerInput === 'выполненные' || lowerInput === '4') {
        await showCompletedTasks();
        return;
    }
    
    if (lowerInput.startsWith('выполнить')) {
        const match = input.match(/выполнить\s+(\d+)/i);
        if (match) {
            await toggleTask(match[1]);
        } else {
            addBotMessage('Укажите ID задачи: "выполнить 1234567890"');
        }
        return;
    }
    
    if (lowerInput === 'высокие' || lowerInput === 'высокий') {
        await filterByPriority('high');
        return;
    }
    
    if (lowerInput === 'средние' || lowerInput === 'средний') {
        await filterByPriority('medium');
        return;
    }
    
    if (lowerInput === 'низкие' || lowerInput === 'низкий') {
        await filterByPriority('low');
        return;
    }
    
    if (lowerInput === 'очистить') {
        clearHistory();
        return;
    }
    
    if (lowerInput === 'помощь' || lowerInput === 'help') {
        addBotMessage(`
            <strong>📚 Доступные команды:</strong><br><br>
            • <strong>создать</strong> или <strong>1</strong> - создать задачу<br>
            • <strong>показать</strong> или <strong>2</strong> - все задачи<br>
            • <strong>активные</strong> или <strong>3</strong> - активные задачи<br>
            • <strong>выполненные</strong> или <strong>4</strong> - выполненные задачи<br>
            • <strong>выполнить [ID]</strong> - отметить задачу<br>
            • <strong>высокие</strong> - задачи с высоким приоритетом<br>
            • <strong>средние</strong> - задачи со средним приоритетом<br>
            • <strong>низкие</strong> - задачи с низким приоритетом<br>
            • <strong>очистить</strong> - очистить историю чата<br><br>
            💡 Также можно использовать кнопки в боковой панели!
        `, true);
        return;
    }
    
    addBotMessage('❓ Не понял команду. Напишите "помощь"');
}

// Отправка сообщения
async function handleSend() {
    const input = userInput.value.trim();
    if (!input) return;
    
    addUserMessage(input);
    userInput.value = '';
    await processCommand(input);
}

// Экранирование HTML
function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Инициализация
async function init() {
    // Загружаем историю сообщений
    loadHistory();
    
    // Проверяем соединение и загружаем задачи
    const isConnected = await checkConnection();
    
    if (isConnected) {
        // Загружаем все задачи с сервера
        await loadAllTasks();
        console.log('✅ Задачи загружены с сервера');
    }
    
    // Если история пуста, добавляем приветствие
    if (messageHistory.length === 0) {
        addBotMessage('👋 Привет! Я ваш помощник по задачам.<br><br>Напишите <strong>"помощь"</strong> чтобы увидеть список команд', true);
    }
    
    // Event listeners
    sendBtn.addEventListener('click', handleSend);
    userInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') handleSend();
    });
    clearHistoryBtn.addEventListener('click', clearHistory);
    clearCompletedBtn.addEventListener('click', clearCompleted);
    
    document.querySelectorAll('.nav-item').forEach(btn => {
        btn.addEventListener('click', async () => {
            const filter = btn.dataset.filter;
            if (filter === 'all') await showAllTasksFilter();
            else if (filter === 'active') await showActiveTasks();
            else if (filter === 'completed') await showCompletedTasks();
        });
    });
    
    document.querySelectorAll('.priority-btn').forEach(btn => {
        btn.addEventListener('click', async () => {
            const priority = btn.dataset.priority;
            if (priority === 'all') {
                currentPriority = 'all';
                document.querySelectorAll('.priority-btn').forEach(b => b.classList.remove('active'));
                await showAllTasks();
            } else {
                await filterByPriority(priority);
            }
        });
    });
    
    setInterval(checkConnection, 30000);
}

// Запуск
init();