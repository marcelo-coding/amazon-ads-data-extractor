// scheduler.js - Task Scheduler for Amazon Ads Extractor
console.log('📅 Scheduler loaded');

// Global variables
let tasks = [];
let editingTaskId = null;

// DOM elements
const modal = document.getElementById('taskModal');
const modalTitle = document.getElementById('modalTitle');
const taskForm = document.getElementById('taskForm');
const tasksTableBody = document.getElementById('tasksTableBody');
const emptyState = document.getElementById('emptyState');
const createTaskBtn = document.getElementById('createTaskBtn');
const saveTaskBtn = document.getElementById('saveTaskBtn');
const cancelBtn = document.getElementById('cancelBtn');
const closeBtn = document.querySelector('.close');
const dateRangeSelect = document.getElementById('dateRange');
const customDates = document.getElementById('customDates');
const scheduleTypeSelect = document.getElementById('scheduleType');
const daysSelector = document.getElementById('daysSelector');

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    loadTasks();
    setupEventListeners();
    requestNotificationPermission();
});

// Request notification permission
function requestNotificationPermission() {
    if ('Notification' in window && Notification.permission === 'default') {
        Notification.requestPermission();
    }
}

// Setup event listeners
function setupEventListeners() {
    createTaskBtn.addEventListener('click', () => openModal());
    saveTaskBtn.addEventListener('click', saveTask);
    cancelBtn.addEventListener('click', closeModal);
    closeBtn.addEventListener('click', closeModal);
    
    // Close modal when clicking outside
    window.addEventListener('click', (e) => {
        if (e.target === modal) {
            closeModal();
        }
    });
    
    // Date range change
    dateRangeSelect.addEventListener('change', (e) => {
        customDates.style.display = e.target.value === 'custom' ? 'block' : 'none';
    });
    
    // Schedule type change
    scheduleTypeSelect.addEventListener('change', (e) => {
        daysSelector.style.display = e.target.value === 'custom' ? 'block' : 'none';
    });
}

// Load tasks from storage
async function loadTasks() {
    try {
        const result = await chrome.storage.local.get('scheduledTasks');
        tasks = result.scheduledTasks || [];
        renderTasks();
        updateAlarms();
    } catch (error) {
        console.error('Error loading tasks:', error);
    }
}

// Save tasks to storage
async function saveTasks() {
    try {
        await chrome.storage.local.set({ scheduledTasks: tasks });
        updateAlarms();
    } catch (error) {
        console.error('Error saving tasks:', error);
    }
}

// Render tasks table
function renderTasks() {
    if (tasks.length === 0) {
        tasksTableBody.style.display = 'none';
        emptyState.style.display = 'block';
        return;
    }
    
    tasksTableBody.style.display = 'table-row-group';
    emptyState.style.display = 'none';
    
    tasksTableBody.innerHTML = tasks.map(task => `
        <tr>
            <td>
                <label class="switch">
                    <input type="checkbox" ${task.enabled ? 'checked' : ''} 
                           onchange="toggleTask('${task.id}')">
                    <span class="slider"></span>
                </label>
            </td>
            <td><strong>${task.name}</strong></td>
            <td>${task.marketplaces.map(m => getMarketplaceFlag(m)).join(' ')}</td>
            <td>${getDateRangeLabel(task.dateRange, task.customStartDate, task.customEndDate)}</td>
            <td>${getScheduleLabel(task)}</td>
            <td>${getNextRunTime(task)}</td>
            <td>${task.lastRun ? new Date(task.lastRun).toLocaleString() : 'Never'}</td>
            <td>
                <div class="action-buttons">
                    <button class="btn btn-sm btn-secondary" onclick="editTask('${task.id}')" title="Edit">
                        ✏️
                    </button>
                    <button class="btn btn-sm btn-info" onclick="copyTask('${task.id}')" title="Copy">
                        📋
                    </button>
                    <button class="btn btn-sm btn-danger" onclick="deleteTask('${task.id}')" title="Delete">
                        🗑️
                    </button>
                    <button class="btn btn-sm btn-primary" onclick="runTaskNow('${task.id}')" title="Run Now">
                        ▶️
                    </button>
                </div>
            </td>
        </tr>
    `).join('');
}

// Get marketplace flag emoji
function getMarketplaceFlag(code) {
    const flags = {
        'US': '🇺🇸',
        'CA': '🇨🇦',
        'UK': '🇬🇧',
        'DE': '🇩🇪',
        'JP': '🇯🇵',
        'FR': '🇫🇷',
        'IT': '🇮🇹',
        'ES': '🇪🇸',
        'AU': '🇦🇺'
    };
    return flags[code] || code;
}

// Get date range label
function getDateRangeLabel(dateRange, startDate, endDate) {
    if (dateRange === 'custom' && startDate && endDate) {
        return `${startDate} to ${endDate}`;
    }
    const labels = {
        'today': 'Today',
        'yesterday': 'Yesterday',
        'last7days': 'Last 7 days',
        'lastweek': 'Last week',
        'last30days': 'Last 30 days',
        'thismonth': 'This month',
        'lastmonth': 'Last month',
        'lifetime': 'Lifetime',
        'all': 'All Date Ranges'
    };
    return labels[dateRange] || dateRange;
}

// Get schedule label
function getScheduleLabel(task) {
    if (task.scheduleType === 'daily') {
        return `Daily at ${task.scheduleTime}`;
    } else if (task.scheduleType === 'weekly') {
        const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const days = task.scheduleDays.map(d => dayNames[d]).join(', ');
        return `Weekly on ${days} at ${task.scheduleTime}`;
    } else {
        const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const days = task.scheduleDays.map(d => dayNames[d]).join(', ');
        return `${days} at ${task.scheduleTime}`;
    }
}

// Get next run time
function getNextRunTime(task) {
    if (!task.enabled) return 'Disabled';
    
    const now = new Date();
    const [hours, minutes] = task.scheduleTime.split(':').map(Number);
    
    // Find next run date
    let nextRun = new Date();
    nextRun.setHours(hours, minutes, 0, 0);
    
    // If time has passed today, start checking from tomorrow
    if (nextRun <= now) {
        nextRun.setDate(nextRun.getDate() + 1);
    }
    
    if (task.scheduleType === 'daily') {
        // Already set for today or tomorrow
    } else {
        // Find next matching day
        const scheduleDays = task.scheduleDays.map(Number);
        let daysChecked = 0;
        
        while (daysChecked < 7) {
            if (scheduleDays.includes(nextRun.getDay())) {
                break;
            }
            nextRun.setDate(nextRun.getDate() + 1);
            daysChecked++;
        }
    }
    
    // Format relative time
    const diffMs = nextRun - now;
    const diffHours = Math.floor(diffMs / (1000 * 60 * 60));
    const diffDays = Math.floor(diffHours / 24);
    
    if (diffDays === 0) {
        return `Today at ${task.scheduleTime}`;
    } else if (diffDays === 1) {
        return `Tomorrow at ${task.scheduleTime}`;
    } else {
        return `In ${diffDays} days at ${task.scheduleTime}`;
    }
}

// Open modal
function openModal(taskId = null) {
    editingTaskId = taskId;
    
    if (taskId) {
        const task = tasks.find(t => t.id === taskId);
        if (!task) return;
        
        modalTitle.textContent = 'Edit Task';
        
        // Populate form with task data
        document.getElementById('taskName').value = task.name;
        
        // Clear and set marketplaces
        document.querySelectorAll('input[name="marketplace"]').forEach(cb => {
            cb.checked = task.marketplaces.includes(cb.value);
        });
        
        document.getElementById('dateRange').value = task.dateRange;
        if (task.dateRange === 'custom') {
            customDates.style.display = 'block';
            document.getElementById('customStartDate').value = task.customStartDate || '';
            document.getElementById('customEndDate').value = task.customEndDate || '';
        }
        
        document.getElementById('scheduleType').value = task.scheduleType;
        if (task.scheduleType === 'custom' || task.scheduleType === 'weekly') {
            daysSelector.style.display = 'block';
            document.querySelectorAll('input[name="scheduleDays"]').forEach(cb => {
                cb.checked = task.scheduleDays.includes(Number(cb.value));
            });
        }
        
        document.getElementById('scheduleTime').value = task.scheduleTime;
        document.getElementById('taskEnabled').checked = task.enabled;
    } else {
        modalTitle.textContent = 'Create Task';
        taskForm.reset();
        customDates.style.display = 'none';
        daysSelector.style.display = 'none';
    }
    
    modal.style.display = 'block';
}

// Close modal
function closeModal() {
    modal.style.display = 'none';
    editingTaskId = null;
    taskForm.reset();
}

// Save task
async function saveTask() {
    const name = document.getElementById('taskName').value.trim();
    if (!name) {
        alert('Please enter a task name');
        return;
    }
    
    const marketplaces = Array.from(document.querySelectorAll('input[name="marketplace"]:checked'))
        .map(cb => cb.value);
    
    if (marketplaces.length === 0) {
        alert('Please select at least one marketplace');
        return;
    }
    
    const dateRange = document.getElementById('dateRange').value;
    let customStartDate = null;
    let customEndDate = null;
    
    if (dateRange === 'custom') {
        customStartDate = document.getElementById('customStartDate').value;
        customEndDate = document.getElementById('customEndDate').value;
        
        if (!customStartDate || !customEndDate) {
            alert('Please select both start and end dates for custom range');
            return;
        }
    }
    
    const scheduleType = document.getElementById('scheduleType').value;
    let scheduleDays = [];
    
    if (scheduleType === 'daily') {
        scheduleDays = [0, 1, 2, 3, 4, 5, 6]; // All days
    } else {
        scheduleDays = Array.from(document.querySelectorAll('input[name="scheduleDays"]:checked'))
            .map(cb => Number(cb.value));
        
        if (scheduleDays.length === 0) {
            alert('Please select at least one day');
            return;
        }
    }
    
    const scheduleTime = document.getElementById('scheduleTime').value;
    const enabled = document.getElementById('taskEnabled').checked;
    
    const task = {
        id: editingTaskId || Date.now().toString(),
        name,
        marketplaces,
        dateRange,
        customStartDate,
        customEndDate,
        scheduleType,
        scheduleDays,
        scheduleTime,
        enabled,
        lastRun: editingTaskId ? (tasks.find(t => t.id === editingTaskId)?.lastRun || null) : null,
        createdAt: editingTaskId ? (tasks.find(t => t.id === editingTaskId)?.createdAt || Date.now()) : Date.now()
    };
    
    if (editingTaskId) {
        const index = tasks.findIndex(t => t.id === editingTaskId);
        tasks[index] = task;
    } else {
        tasks.push(task);
    }
    
    await saveTasks();
    renderTasks();
    closeModal();
    
    showNotification('✅ Task saved successfully!');
}

// Toggle task enabled/disabled
window.toggleTask = async function(taskId) {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;
    
    task.enabled = !task.enabled;
    await saveTasks();
    renderTasks();
};

// Edit task
window.editTask = function(taskId) {
    openModal(taskId);
};

// Copy task
window.copyTask = async function(taskId) {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;
    
    const newTask = {
        ...task,
        id: Date.now().toString(),
        name: `${task.name} (Copy)`,
        lastRun: null,
        createdAt: Date.now()
    };
    
    tasks.push(newTask);
    await saveTasks();
    renderTasks();
    
    showNotification('📋 Task copied successfully!');
};

// Delete task
window.deleteTask = async function(taskId) {
    if (!confirm('Are you sure you want to delete this task?')) {
        return;
    }
    
    tasks = tasks.filter(t => t.id !== taskId);
    await saveTasks();
    renderTasks();
    
    // Remove alarm
    try {
        await chrome.alarms.clear(`task_${taskId}`);
    } catch (error) {
        console.error('Error clearing alarm:', error);
    }
    
    showNotification('🗑️ Task deleted successfully!');
};

// Run task immediately
window.runTaskNow = async function(taskId) {
    const task = tasks.find(t => t.id === taskId);
    if (!task) return;
    
    showNotification('▶️ Running task...');
    
    // Send message to background script to execute task
    try {
        const response = await chrome.runtime.sendMessage({
            action: 'runScheduledTask',
            task: task
        });
        
        if (response && response.success) {
            // Update last run time
            task.lastRun = Date.now();
            await saveTasks();
            renderTasks();
            
            showNotification('✅ Task started successfully!');
        } else {
            showNotification('❌ Failed to start task', 'error');
        }
    } catch (error) {
        console.error('Error running task:', error);
        showNotification('❌ Error: ' + error.message, 'error');
    }
};

// Update Chrome alarms for all tasks
async function updateAlarms() {
    try {
        // Clear all existing alarms
        const alarms = await chrome.alarms.getAll();
        for (const alarm of alarms) {
            if (alarm.name.startsWith('task_')) {
                await chrome.alarms.clear(alarm.name);
            }
        }
        
        // Create alarms for enabled tasks
        for (const task of tasks) {
            if (!task.enabled) continue;
            
            const [hours, minutes] = task.scheduleTime.split(':').map(Number);
            const now = new Date();
            
            // Calculate next run time
            let nextRun = new Date();
            nextRun.setHours(hours, minutes, 0, 0);
            
            // If time has passed today, schedule for tomorrow
            if (nextRun <= now) {
                nextRun.setDate(nextRun.getDate() + 1);
            }
            
            // For non-daily tasks, find the next matching day
            if (task.scheduleType !== 'daily') {
                let daysChecked = 0;
                while (daysChecked < 7) {
                    if (task.scheduleDays.includes(nextRun.getDay())) {
                        break;
                    }
                    nextRun.setDate(nextRun.getDate() + 1);
                    daysChecked++;
                }
            }
            
            // Create alarm
            const alarmName = `task_${task.id}`;
            await chrome.alarms.create(alarmName, {
                when: nextRun.getTime(),
                periodInMinutes: 24 * 60 // Daily check, we'll filter by day in background
            });
            
            console.log(`⏰ Alarm set for ${task.name} at ${nextRun}`);
        }
    } catch (error) {
        console.error('Error updating alarms:', error);
    }
}

// Show notification
function showNotification(message, type = 'success') {
    // Create notification element
    const notification = document.createElement('div');
    notification.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        padding: 15px 20px;
        background: ${type === 'error' ? '#dc3545' : '#28a745'};
        color: white;
        border-radius: 5px;
        box-shadow: 0 2px 10px rgba(0,0,0,0.2);
        z-index: 9999;
        animation: slideIn 0.3s ease;
    `;
    notification.textContent = message;
    
    document.body.appendChild(notification);
    
    // Remove after 3 seconds
    setTimeout(() => {
        notification.style.animation = 'slideOut 0.3s ease';
        setTimeout(() => notification.remove(), 300);
    }, 3000);
}

// Add CSS animations
const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from { transform: translateX(100%); opacity: 0; }
        to { transform: translateX(0); opacity: 1; }
    }
    @keyframes slideOut {
        from { transform: translateX(0); opacity: 1; }
        to { transform: translateX(100%); opacity: 0; }
    }
`;
document.head.appendChild(style);