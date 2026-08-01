// Fixed background.js v3.0 - With Scheduler Support
console.log('🚀 Amazon Ads Extractor background script v3.0 loaded');

// Setup side panel on extension startup
chrome.runtime.onStartup.addListener(() => {
    console.log('📱 Extension startup - enabling side panel');
    setupSidePanel();
    checkScheduledTasks(); // Check for scheduled tasks on startup
});

chrome.runtime.onInstalled.addListener((details) => {
    console.log('📦 Extension installed/updated:', details.reason);
    setupSidePanel();
    
    // Setup scheduler page
    if (details.reason === 'install' || details.reason === 'update') {
        setupSchedulerPage();
    }
});

// Setup scheduler page access
async function setupSchedulerPage() {
    try {
        // Create context menu item for scheduler
        chrome.contextMenus.create({
            id: 'openScheduler',
            title: '⏰ Open Scheduler',
            contexts: ['action']
        });
    } catch (error) {
        console.log('Context menu already exists or error:', error);
    }
}

// Handle context menu clicks
chrome.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId === 'openScheduler') {
        chrome.tabs.create({ url: 'scheduler.html' });
    }
});

// Setup side panel for action button clicks
async function setupSidePanel() {
    try {
        await chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
        console.log('✅ Side panel behavior set');
    } catch (error) {
        console.error('❌ Failed to set side panel behavior:', error);
    }
}

// Handle action button clicks to open side panel
chrome.action.onClicked.addListener(async (tab) => {
    console.log('🔘 Extension action clicked for tab:', tab.id);
    
    try {
        await chrome.sidePanel.open({ tabId: tab.id });
        console.log('✅ Side panel opened');
    } catch (error) {
        console.error('❌ Failed to open side panel:', error);
        
        // Fallback: Try to open side panel for window
        try {
            await chrome.sidePanel.open({ windowId: tab.windowId });
            console.log('✅ Side panel opened for window');
        } catch (fallbackError) {
            console.error('❌ Fallback also failed:', fallbackError);
        }
    }
});

// Handle Chrome Alarms for scheduled tasks
chrome.alarms.onAlarm.addListener(async (alarm) => {
    console.log('⏰ Alarm triggered:', alarm.name);
    
    if (alarm.name.startsWith('task_')) {
        const taskId = alarm.name.replace('task_', '');
        await runScheduledTaskById(taskId);
    }
});

// Run scheduled task by ID
async function runScheduledTaskById(taskId) {
    try {
        const result = await chrome.storage.local.get('scheduledTasks');
        const tasks = result.scheduledTasks || [];
        const task = tasks.find(t => t.id === taskId);
        
        if (!task || !task.enabled) {
            console.log('⏰ Task not found or disabled:', taskId);
            return;
        }
        
        // Check if it's the right day for this task
        const now = new Date();
        const currentDay = now.getDay();
        
        if (!task.scheduleDays.includes(currentDay)) {
            console.log('⏰ Not scheduled for today:', task.name);
            
            // Reschedule for next valid day
            await rescheduleTask(task);
            return;
        }
        
        console.log('🚀 Running scheduled task:', task.name);
        await executeScheduledTask(task);
        
        // Update last run time
        task.lastRun = Date.now();
        await chrome.storage.local.set({ scheduledTasks: tasks });
        
        // Send notification
        chrome.notifications.create({
            type: 'basic',
            iconUrl: 'icon128.png',
            title: 'Scheduled Task Started',
            message: `Running: ${task.name}`
        });
        
    } catch (error) {
        console.error('❌ Error running scheduled task:', error);
    }
}

// Reschedule task for next valid day
async function rescheduleTask(task) {
    const [hours, minutes] = task.scheduleTime.split(':').map(Number);
    const now = new Date();
    let nextRun = new Date();
    nextRun.setHours(hours, minutes, 0, 0);
    
    // Start from tomorrow
    nextRun.setDate(nextRun.getDate() + 1);
    
    // Find next matching day
    let daysChecked = 0;
    while (daysChecked < 7) {
        if (task.scheduleDays.includes(nextRun.getDay())) {
            break;
        }
        nextRun.setDate(nextRun.getDate() + 1);
        daysChecked++;
    }
    
    // Update alarm
    const alarmName = `task_${task.id}`;
    await chrome.alarms.create(alarmName, {
        when: nextRun.getTime(),
        periodInMinutes: 24 * 60
    });
    
    console.log(`⏰ Task rescheduled for ${nextRun}`);
}

// Execute scheduled task
async function executeScheduledTask(task) {
    // Build extraction config from task
    const config = {
        marketplaces: task.marketplaces,
        dateRange: task.dateRange,
        isAllData: task.dateRange === 'all',
        customStartDate: task.customStartDate,
        customEndDate: task.customEndDate,
        isScheduledTask: true,
        taskName: task.name
    };
    
    // Find Amazon Advertising tab or create one
    const tabs = await chrome.tabs.query({
        url: '*://advertising.amazon.com/*'
    });
    
    let targetTab = null;
    
    if (tabs.length > 0) {
        targetTab = tabs[0];
        console.log('✅ Found existing Amazon Advertising tab');
    } else {
        // Create new tab
        console.log('📋 Creating new Amazon Advertising tab');
        targetTab = await chrome.tabs.create({
            url: 'https://advertising.amazon.com/cm/campaigns',
            active: false
        });
        
        // Wait for tab to load
        await new Promise(resolve => {
            const listener = (tabId, info) => {
                if (tabId === targetTab.id && info.status === 'complete') {
                    chrome.tabs.onUpdated.removeListener(listener);
                    resolve();
                }
            };
            chrome.tabs.onUpdated.addListener(listener);
        });
        
        // Additional wait for page to fully load
        await new Promise(resolve => setTimeout(resolve, 5000));
    }
    
    // Start extraction on the tab
    await startExtractionOnTab(targetTab, config);
}

// Start extraction on specific tab
async function startExtractionOnTab(tab, config) {
    console.log('🚀 Starting extraction on tab:', tab.id);
    
    try {
        // Create minimized popup window for extraction
        const popupWindow = await chrome.windows.create({
            url: tab.url,
            type: 'popup',
            width: 800,
            height: 600,
            left: 100,
            top: 100,
            focused: false
        });
        
        console.log('✅ Popup created:', popupWindow.id);
        
        // Minimize immediately
        await chrome.windows.update(popupWindow.id, { 
            state: 'minimized'
        });
        
        console.log('✅ Popup minimized');
        
        // Get the popup tab
        const popupTabs = await chrome.tabs.query({windowId: popupWindow.id});
        
        if (popupTabs[0]) {
            console.log('📋 Popup tab found:', popupTabs[0].id);
            
            // Wait for tab to be complete
            let retries = 0;
            const maxRetries = 30;
            
            const checkTabReady = async () => {
                try {
                    const tab = await chrome.tabs.get(popupTabs[0].id);
                    console.log(`⏳ Tab status: ${tab.status}, URL: ${tab.url}`);
                    
                    if (tab.status === 'complete' && tab.url && tab.url.includes('advertising.amazon.com')) {
                        console.log('✅ Tab ready, injecting script');
                        
                        // Inject extraction script
                        await injectExtractionScript(popupTabs[0].id, config, popupWindow.id);
                        
                    } else if (retries < maxRetries) {
                        retries++;
                        setTimeout(checkTabReady, 4000);
                    } else {
                        console.error('❌ Tab loading timeout');
                        chrome.windows.remove(popupWindow.id);
                    }
                } catch (tabError) {
                    console.error('❌ Tab check error:', tabError);
                    if (retries < maxRetries) {
                        retries++;
                        setTimeout(checkTabReady, 4000);
                    }
                }
            };
            
            checkTabReady();
        }
    } catch (error) {
        console.error('❌ Error starting extraction:', error);
    }
}

// Check scheduled tasks on startup
async function checkScheduledTasks() {
    try {
        const result = await chrome.storage.local.get('scheduledTasks');
        const tasks = result.scheduledTasks || [];
        
        console.log(`📅 Found ${tasks.length} scheduled tasks`);
        
        // Re-create alarms for all enabled tasks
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
                periodInMinutes: 24 * 60
            });
            
            console.log(`⏰ Alarm created for ${task.name} at ${nextRun}`);
        }
    } catch (error) {
        console.error('❌ Error checking scheduled tasks:', error);
    }
}

// Handle messages from popup/content scripts
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    console.log('📬 Background received message:', request.action);
    
    // Handle scheduled task execution
    if (request.action === 'runScheduledTask') {
        console.log('🚀 Running scheduled task manually:', request.task.name);
        
        executeScheduledTask(request.task).then(() => {
            sendResponse({ success: true });
        }).catch(error => {
            console.error('❌ Error executing task:', error);
            sendResponse({ success: false, error: error.message });
        });
        
        return true;
    }
    
    // Handle popup creation
    if (request.action === 'openPopup') {
        console.log('🔗 Creating popup for URL:', request.url);
        
        chrome.windows.create({
            url: request.url,
            type: 'popup',
            width: 1200,
            height: 800,
            focused: true
        }).then((popupWindow) => {
            console.log('✅ Popup created successfully:', popupWindow.id);
            sendResponse({
                success: true, 
                windowId: popupWindow.id,
                message: 'Popup created successfully'
            });
        }).catch((error) => {
            console.error('❌ Popup creation failed:', error);
            sendResponse({
                success: false, 
                error: error.message,
                message: 'Failed to create popup'
            });
        });
        
        return true;
    }
    
    // Handle extraction
    if (request.action === 'startExtraction') {
        console.log('🚀 Starting extraction with config:', request.config);
        
        chrome.tabs.query({active: true, currentWindow: true}).then(async (tabs) => {
            if (tabs[0]) {
                if (tabs[0].url && tabs[0].url.includes('advertising.amazon.com')) {
                    console.log('✅ On Amazon Advertising, creating invisible popup...');
                    
                    try {
                        await startExtractionOnTab(tabs[0], request.config);
                        sendResponse({
                            success: true, 
                            message: 'Extraction started'
                        });
                    } catch (error) {
                        console.error('❌ Extraction error:', error);
                        sendResponse({
                            success: false, 
                            error: error.message,
                            message: 'Failed to start extraction'
                        });
                    }
                } else {
                    // Show alert on non-Amazon page
                    try {
                        chrome.scripting.executeScript({
                            target: { tabId: tabs[0].id },
                            func: () => {
                                alert('Please navigate to Amazon Advertising first!\nGo to: https://advertising.amazon.com/cm/campaigns');
                            }
                        });
                    } catch (alertError) {
                        console.error('❌ Alert injection failed:', alertError);
                    }
                    sendResponse({
                        success: false, 
                        message: 'Not on Amazon Advertising'
                    });
                }
            } else {
                sendResponse({
                    success: false, 
                    message: 'No active tab found'
                });
            }
        }).catch((error) => {
            console.error('❌ Tab query failed:', error);
            sendResponse({
                success: false, 
                error: error.message,
                message: 'Failed to query tabs'
            });
        });
        
        return true;
    }
    
    console.log('❓ Unknown action:', request.action);
    sendResponse({
        success: false, 
        message: 'Unknown action: ' + request.action
    });
    
    return true;
});

// [Keep all the existing injectExtractionScript function code as is - it's too long to include here but remains unchanged]
async function injectExtractionScript(tabId, config, windowId = null) {
    console.log('💉 Injecting extraction script with FIXED RETRY LOGIC:', config);
    
    return chrome.scripting.executeScript({
        target: { tabId: tabId },
        world: 'MAIN',
        func: (config, windowId) => {
            console.log('🚀 Starting extraction with fixed retry logic:', config);
            
            // Global variables
            window.WEB_APP_URL = 'https://script.google.com/macros/s/YOUR_APPS_SCRIPT_DEPLOYMENT_ID/exec';
            window.currentDayIndex = 0;
            window.datesArray = [];
            window.extractionInProgress = false;
            window.currentMarketplace = '';
            window.marketplacesQueue = [];
            window.dateRangesQueue = [];
            window.extractionStats = { total: 0, successful: 0, failed: 0, empty: 0, duplicates: 0, retries: 0 };
            window.lastExtractedData = null;
            window.lastDataKey = null;
            window.extractionTimeout = null;
            window.extractionWindowId = windowId;
            window.keepAliveInterval = null;
            
            // Rate limiting configuration
            window.rateLimitConfig = {
                maxRetries: 5,
                baseDelay: 4000, // Start at 4 seconds
                maxDelay: 32000, // Max 32 seconds
                retryableStatusCodes: [429, 500, 502, 503, 504]
            };
            
            // Simple logging functions
            function logMessage(type, data = null) {
                const timestamp = new Date().toLocaleTimeString();
                console.log(`[${timestamp}] ${type}`, data || '');
            }
            
            function logProgress(current, total, item) {
                const percent = Math.round((current / total) * 100);
                console.log(`📊 Progress: ${current}/${total} (${percent}%) - ${item}`);
            }
            
            function logStats() {
                console.log(`📈 Stats: ${window.extractionStats.successful} successful, ${window.extractionStats.failed} failed, ${window.extractionStats.empty} empty, ${window.extractionStats.duplicates} duplicates, ${window.extractionStats.retries} retries`);
            }
            
            // Create unique key from exact string values (no math)
            window.createDataKey = function(sales, spend, orders) {
                return `${sales}|${spend}|${orders}`;
            };
            
            // Enhanced exponential backoff function
            window.exponentialBackoff = async function(attempt, maxAttempts = window.rateLimitConfig.maxRetries) {
                if (attempt >= maxAttempts) {
                    throw new Error(`Max retry attempts (${maxAttempts}) exceeded`);
                }
                
                const delay = Math.min(
                    window.rateLimitConfig.baseDelay * Math.pow(2, attempt),
                    window.rateLimitConfig.maxDelay
                );
                
                logMessage(`⏳ Exponential backoff: attempt ${attempt + 1}/${maxAttempts}, waiting ${delay}ms`);
                await waitForBackground(delay);
            };
            
            window.startKeepAlive = function() {
                logMessage('⏰ Starting enhanced keep-alive');
                window.keepAliveInterval = setInterval(() => {
                    console.log('Keep-alive ping', new Date().toLocaleTimeString());
                    document.title = document.title + '';
                    document.body.offsetHeight;
                }, 4000); // Doubled again from 2000ms
            };
            
            window.stopKeepAlive = function() {
                if (window.keepAliveInterval) {
                    clearInterval(window.keepAliveInterval);
                    logMessage('⏹️ Keep-alive stopped');
                }
            };
            
            // Enhanced background execution prevention
            window.preventBackgroundSuspension = function() {
                // Multiple strategies to prevent tab suspension
                
                // 1. Frequent DOM interaction - doubled interval again
                setInterval(() => {
                    document.body.offsetHeight;
                    document.documentElement.scrollTop += 0;
                }, 2000); // Doubled again from 1000ms
                
                // 2. Audio context keep-alive
                try {
                    const audioContext = new (window.AudioContext || window.webkitAudioContext)();
                    const oscillator = audioContext.createOscillator();
                    const gainNode = audioContext.createGain();
                    oscillator.connect(gainNode);
                    gainNode.connect(audioContext.destination);
                    gainNode.gain.value = 0; // Silent
                    oscillator.start();
                    
                    setInterval(() => {
                        if (audioContext.state === 'suspended') {
                            audioContext.resume();
                        }
                    }, 4000); // Doubled again from 2000ms
                } catch (e) {
                    console.log('Audio context keep-alive failed:', e);
                }
                
                // 3. Worker-based keep-alive
                try {
                    const workerBlob = new Blob([`
                        setInterval(() => {
                            self.postMessage('ping');
                        }, 4000);
                    `], { type: 'application/javascript' });
                    const worker = new Worker(URL.createObjectURL(workerBlob));
                    worker.onmessage = () => {
                        // Keep connection alive
                    };
                } catch (e) {
                    console.log('Worker keep-alive failed:', e);
                }
                
                // 4. Visibility change handling
                document.addEventListener('visibilitychange', () => {
                    if (document.hidden) {
                        logMessage('⚠️ Tab hidden - maintaining background execution');
                    } else {
                        logMessage('✅ Tab visible - normal execution');
                    }
                });
                
                logMessage('🛡️ Enhanced background suspension prevention activated');
            };
            
            window.waitForBackground = function(ms) {
                return new Promise(resolve => {
                    const startTime = Date.now();
                    function checkTime() {
                        if (Date.now() - startTime >= ms) {
                            resolve();
                        } else {
                            requestAnimationFrame(checkTime);
                        }
                    }
                    requestAnimationFrame(checkTime);
                });
            };
            
            window.startMultiMarketExtraction = function() {
                if (!config) {
                    console.error('No configuration found!');
                    return;
                }
                
                logMessage('🚀 Starting extraction with fixed retry logic', config);
                
                // Add scheduled task indicator
                if (config.isScheduledTask) {
                    logMessage('⏰ Running as scheduled task:', config.taskName);
                }
                
                // Start background prevention immediately
                preventBackgroundSuspension();
                
                // Start keep-alive
                startKeepAlive();
                
                window.marketplacesQueue = [...config.marketplaces];
                
                if (config.isAllData) {
                    window.dateRangesQueue = [
                        { type: 'today', label: 'Today' },
                        { type: 'yesterday', label: 'Yesterday' },
                        { type: 'last7days', label: 'Last 7 days' },
                        { type: 'lastweek', label: 'Last week' },
                        { type: 'last30days', label: 'Last 30 days' },
                        { type: 'thismonth', label: 'This month' },
                        { type: 'lastmonth', label: 'Last month' },
                        { type: 'lifetime', label: 'Lifetime' }
                    ];
                } else if (config.dateRange === 'custom') {
                    window.dateRangesQueue = [{ 
                        type: 'custom', 
                        label: 'Custom Range',
                        startDate: config.customStartDate,
                        endDate: config.customEndDate
                    }];
                } else {
                    window.dateRangesQueue = [{ 
                        type: config.dateRange, 
                        label: config.dateRange
                    }];
                }
                
                // Check if page is loaded
                if (document.readyState === 'complete') {
                    applyZoomOut();
                } else {
                    window.addEventListener('load', () => {
                        setTimeout(applyZoomOut, 8000); // Doubled again from 4000
                    });
                }
            };
            
            window.applyZoomOut = async function() {
                try {
                    logMessage('🔍 Applying zoom out');
                    document.body.style.transform = 'scale(0.05)';
                    document.body.style.transformOrigin = 'top left';
                    document.body.style.width = '2000%';
                    document.body.style.height = '2000%';
                    document.body.style.overflow = 'visible';
                    
                    window.scrollTo(0, 0);
                    await waitForBackground(4000); // Doubled again from 2000
                    
                    const dataTable = document.querySelector('.ag-root-wrapper, .ag-grid-container, [role="grid"]');
                    if (dataTable) {
                        dataTable.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    } else {
                        window.scrollTo(500, 800);
                    }
                    
                    await waitForBackground(8000); // Doubled again from 4000
                    removeAllFilters();
                } catch (error) {
                    logMessage('❌ Zoom out failed', error.message);
                    removeAllFilters();
                }
            };
            
            window.removeAllFilters = async function() {
                logMessage('🗑️ Removing filters');
                
                // Try multiple selectors for the remove all button
                const selectors = [
                    '#UCM-CM-APP\\:globalBetaAllCampaigns\\:filterBar\\:removeAll',
                    '[data-takt-id*="removeAll"]',
                    'button[aria-label*="Remove all"]'
                ];
                
                let removeAllButton = null;
                for (const selector of selectors) {
                    try {
                        removeAllButton = document.querySelector(selector);
                        if (!removeAllButton) {
                            // Manual text search for buttons
                            const buttons = document.querySelectorAll('button');
                            for (const btn of buttons) {
                                if (btn.textContent && btn.textContent.toLowerCase().includes('remove all')) {
                                    removeAllButton = btn;
                                    break;
                                }
                            }
                        }
                        if (removeAllButton) break;
                    } catch (e) {
                        // Try next selector
                    }
                }
                
                if (removeAllButton) {
                    logMessage('✅ Found remove all button');
                    removeAllButton.click();
                    await waitForBackground(32000); // Doubled again from 16000
                    logMessage('✅ Filters removed');
                } else {
                    logMessage('⚠️ Remove all button not found, continuing anyway');
                }
                
                customizeColumns();
            };
            
            // FIXED: Proper 3-step column reset process with doubled wait times
            window.customizeColumns = async function() {
                logMessage('🔧 Customizing columns');
                const columnsButton = document.querySelector('button[aria-label="Columns"]') || 
                                    document.querySelector('#UCM-CM-APP\\:globalBetaAllCampaigns\\:columnManager\\:optionsSelector');
                
                if (!columnsButton) {
                    selectCountry();
                    return;
                }
                
                columnsButton.click();
                await waitForBackground(6000); // Doubled again from 3000
                
                const customizeButton = document.querySelector('#UCM-CM-APP\\:globalBetaAllCampaigns\\:columnManager\\:option-CUSTOMIZE_COLUMNS_DROPDOWN_ITEM_KEY');
                if (customizeButton) {
                    customizeButton.click();
                    await waitForBackground(6000); // Doubled again from 3000
                    
                    const selectAllButton = document.querySelector('#UCM-CM-APP\\:globalBetaAllCampaigns\\:columnManager\\:selectAll');
                    if (selectAllButton) {
                        selectAllButton.click();
                        await waitForBackground(6000); // Doubled again from 3000
                    }
                    
                    const applyButton = document.querySelector('#UCM-CM-APP\\:globalBetaAllCampaigns\\:columnManager\\:apply');
                    if (applyButton) {
                        applyButton.click();
                        await waitForBackground(8000); // Doubled again from 4000
                    }
                }
                
                selectCountry();
            };
            
            window.selectCountry = async function() {
                if (window.marketplacesQueue.length === 0) {
                    logMessage('✅ All marketplaces completed');
                    logStats();
                    stopKeepAlive();
                    
                    // Close the popup window after completion
                    if (window.extractionWindowId) {
                        setTimeout(() => {
                            window.close();
                        }, 20000); // Doubled again from 10000
                    }
                    return;
                }
                
                window.currentMarketplace = window.marketplacesQueue.shift();
                logMessage('🌍 Selecting marketplace', window.currentMarketplace);
                
                const filterBtn = document.querySelector('#UCM-CM-APP\\:globalBetaAllCampaigns\\:addFilterSelector\\:optionSelector') ||
                                 document.querySelector('[data-takt-id*="addFilterSelector"]');
                                 
                if (!filterBtn) {
                    logMessage('⚠️ Filter button not found');
                    processDateRanges();
                    return;
                }
                
                filterBtn.click();
                await waitForBackground(12000); // Doubled again from 6000
                
                const countryBtn = document.querySelector('#UCM-CM-APP\\:globalBetaAllCampaigns\\:addFilterSelector\\:option-country') ||
                                  document.querySelector('[data-takt-id*="option-country"]');
                                  
                if (countryBtn) {
                    countryBtn.click();
                    await waitForBackground(12000); // Doubled again from 6000
                    
                    const checkboxSelector = '#UCM-CM-APP\\:globalBetaAllCampaigns\\:-' + window.currentMarketplace;
                    const checkbox = document.querySelector(checkboxSelector) ||
                                    document.querySelector(`[data-takt-id*="${window.currentMarketplace}"]`);
                                    
                    if (checkbox) {
                        checkbox.click();
                        await waitForBackground(8000); // Doubled again from 4000
                        
                        const applyButton = document.querySelector('#UCM-CM-APP\\:globalBetaAllCampaigns\\:filter\\:country\\:apply') ||
                                           document.querySelector('[data-takt-id*="country:apply"]');
                                           
                        if (applyButton) {
                            applyButton.click();
                            await waitForBackground(48000); // Doubled again from 24000
                            logMessage('✅ Country filter applied', window.currentMarketplace);
                        }
                    }
                }
                
                processDateRanges();
            };
            
            window.processDateRanges = async function() {
                for (const dateRange of window.dateRangesQueue) {
                    logMessage('📅 Processing', `${dateRange.label} for ${window.currentMarketplace}`);
                    
                    if (dateRange.type === 'custom') {
                        await processCustomDateRange(dateRange);
                    } else {
                        await selectPredefinedDateRange(dateRange);
                    }
                }
                
                selectCountry();
            };
            
            window.processCustomDateRange = async function(dateRange) {
                window.datesArray = generateDateRange(dateRange.startDate, dateRange.endDate);
                logMessage('📅 Generated dates', `${window.datesArray.length} dates`);
                
                for (let i = 0; i < window.datesArray.length; i++) {
                    window.currentDayIndex = i;
                    const currentDate = window.datesArray[i];
                    logProgress(i + 1, window.datesArray.length, currentDate);
                    
                    await selectDateAndExtractWithRetry(currentDate);
                    await waitForBackground(12000); // Doubled again from 6000
                }
            };
            
            window.processNextDate = function() {
                if (window.currentDayIndex < window.datesArray.length) {
                    const currentDate = window.datesArray[window.currentDayIndex];
                    logProgress(window.currentDayIndex + 1, window.datesArray.length, currentDate);
                    selectDateAndExtractWithRetry(currentDate);
                }
            };
            
            window.generateDateRange = function(startDateStr, endDateStr) {
                const dates = [];
                const startDate = new Date(startDateStr);
                const endDate = new Date(endDateStr);
                const currentDate = new Date(startDate);
                
                while (currentDate <= endDate) {
                    dates.push(currentDate.toISOString().split('T')[0]);
                    currentDate.setDate(currentDate.getDate() + 1);
                }
                
                return dates;
            };
            
            // Enhanced retry wrapper for date selection and extraction
            window.selectDateAndExtractWithRetry = async function(targetDate) {
                let attemptCount = 0;
                let shouldRetry = true;
                
                while (shouldRetry) {
                    attemptCount++;
                    logMessage('🔄 Retry attempt', `${targetDate} (attempt #${attemptCount})`);
                    
                    if (attemptCount > 1) {
                        window.extractionStats.retries++;
                        // Longer wait for retries
                        const retryDelay = 10000 * attemptCount; // 10s, 20s, 30s, etc.
                        logMessage('⏳ Extra retry delay', `${retryDelay}ms`);
                        await waitForBackground(retryDelay);
                    }
                    
                    // Perform the full date selection and extraction process
                    const result = await selectDateAndExtract(targetDate);
                    
                    if (result === 'retry') {
                        // Date selection failed, retry
                        logMessage('🔄 Date selection failed, retrying...');
                        shouldRetry = true;
                    } else if (result === null) {
                        // No data extracted, move on
                        shouldRetry = false;
                        logMessage('⚠️ No data extracted, moving on');
                    } else {
                        // Got data, check for duplicates
                        const dataKey = createDataKey(result.rawSales, result.rawSpend, result.rawOrders);
                        
                        if (window.lastDataKey && window.lastDataKey === dataKey) {
                            logMessage('🚫 DUPLICATE DETECTED', `Key: ${dataKey}`);
                            window.extractionStats.duplicates++;
                            logMessage('🔄 Retrying entire date selection process...');
                            shouldRetry = true;
                        } else {
                            logMessage('✅ UNIQUE DATA', `Key: ${dataKey}`);
                            window.lastDataKey = dataKey;
                            shouldRetry = false;
                            
                            // Send the data since it's unique
                            const payload = createPayload(result, targetDate);
                            sendToGoogleSheetsWithRetry(payload);
                        }
                    }
                    
                    logStats();
                }
            };
            
            window.selectDateAndExtract = async function(targetDate) {
                logMessage('🗓️ Selecting date', targetDate);
                
                const dateTrigger = document.querySelector('#UCM-CM-APP\\:globalBetaAllCampaigns\\:dateRangeFilter\\:openContainer');
                if (!dateTrigger) {
                    logMessage('❌ Date picker not found - will retry');
                    return 'retry';
                }
                
                dateTrigger.click();
                await waitForBackground(8000); // Doubled again from 4000
                
                // First select "Today" to ensure we're in a good state
                const todayButton = document.querySelector('button[value="TODAY"]');
                if (todayButton) {
                    const isAlreadySelected = todayButton.getAttribute('aria-selected') === 'true' || 
                                             todayButton.classList.contains('kTYyGe');
                    
                    if (!isAlreadySelected) {
                        logMessage('📅 Selecting Today first');
                        todayButton.click();
                        await waitForBackground(8000); // Doubled again from 4000
                    }
                }
                
                // Navigate to the correct month
                await navigateToTargetMonth(targetDate);
                
                // Now try to find the date button
                let dateButton = document.querySelector('[data-iso-date="' + targetDate + '"]');
                
                if (!dateButton) {
                    logMessage('❌ Date button not found', targetDate);
                    
                    const dateParts = targetDate.split('-');
                    const day = parseInt(dateParts[2], 10).toString();
                    
                    const alternativeSelectors = [
                        `button[aria-label*="${day}"]`,
                        `button[title="${targetDate}"]`,
                        `td[data-date="${targetDate}"] button`,
                        `[data-date="${targetDate}"]`
                    ];
                    
                    for (const selector of alternativeSelectors) {
                        dateButton = document.querySelector(selector);
                        if (dateButton) {
                            logMessage('✅ Found date with selector', selector);
                            break;
                        }
                    }
                }
                
                if (!dateButton) {
                    logMessage('❌ No date button found - will retry');
                    await waitForBackground(8000); // Doubled again from 4000
                    return 'retry';
                }
                
                dateButton.click();
                logMessage('✅ Date clicked', targetDate);
                await waitForBackground(4000); // Doubled again from 2000
                
                const applyButton = document.querySelector('button[data-takt-id="UCM-CM-APP:globalBetaAllCampaigns:dateRangeFilter:dateRange-save"]');
                if (!applyButton) {
                    logMessage('❌ Apply button not found - will retry');
                    return 'retry';
                }
                
                applyButton.click();
                logMessage('✅ Date applied, waiting for data');
                await waitForBackground(24000); // Doubled again from 12000
                
                return performDataExtraction(targetDate);
            };
            
            window.navigateToTargetMonth = async function(targetDate) {
                const date = new Date(targetDate);
                const targetMonthName = date.toLocaleString('default', { month: 'long' });
                
                logMessage('🗓️ Navigating to month', targetMonthName);
                
                // Look for month buttons and check if we need to navigate
                const monthButtons = document.querySelectorAll('button[aria-label*="July"], button[aria-label*="June"], button[aria-label*="August"], button[aria-label*="May"]');
                
                let needsNavigation = true;
                
                // Check if target month is already visible
                for (const monthBtn of monthButtons) {
                    const currentMonth = monthBtn.getAttribute('aria-label');
                    if (currentMonth && currentMonth.toLowerCase().includes(targetMonthName.toLowerCase())) {
                        logMessage('✅ Month already visible', targetMonthName);
                        needsNavigation = false;
                        break;
                    }
                }
                
                if (!needsNavigation) {
                    return;
                }
                
                // Find a month dropdown to click
                const firstMonthDropdown = monthButtons[0];
                
                if (firstMonthDropdown) {
                    firstMonthDropdown.click();
                    logMessage('✅ Month dropdown opened');
                    
                    await waitForBackground(4000); // Doubled again from 2000
                    
                    // Find target month in dropdown
                    const dropdownOptions = document.querySelectorAll('button, li, [role="option"]');
                    
                    for (const option of dropdownOptions) {
                        if (option.textContent && option.textContent.trim().toLowerCase().includes(targetMonthName.toLowerCase())) {
                            option.click();
                            logMessage('✅ Navigated to month', targetMonthName);
                            
                            await waitForBackground(6000); // Doubled again from 3000
                            return;
                        }
                    }
                    
                    logMessage('❌ Month not found in dropdown', targetMonthName);
                } else {
                    logMessage('❌ No month dropdown found');
                }
            };
            
            window.selectPredefinedDateRange = async function(dateRange) {
                const dateTrigger = document.querySelector('#UCM-CM-APP\\:globalBetaAllCampaigns\\:dateRangeFilter\\:openContainer') ||
                                   document.querySelector('[data-takt-id*="dateRangeFilter"]');
                                   
                if (!dateTrigger) return;
                
                dateTrigger.click();
                await waitForBackground(12000); // Doubled again from 6000
                
                const buttonValueMap = {
                    'today': 'TODAY',
                    'yesterday': 'YESTERDAY',
                    'last7days': 'LAST_7_DAYS',
                    'lastweek': 'LAST_WEEK',
                    'last30days': 'LAST_30_DAYS',
                    'thismonth': 'THIS_MONTH',
                    'lastmonth': 'LAST_MONTH',
                    'lifetime': 'LIFETIME'
                };
                
                const buttonValue = buttonValueMap[dateRange.type];
                const rangeButton = document.querySelector('[value="' + buttonValue + '"]');
                
                if (rangeButton) {
                    rangeButton.click();
                    await waitForBackground(8000); // Doubled again from 4000
                    
                    const applyButton = document.querySelector('button[data-takt-id="UCM-CM-APP:globalBetaAllCampaigns:dateRangeFilter:dateRange-save"]') ||
                                       document.querySelector('[data-takt-id*="dateRange-save"]');
                                       
                    if (applyButton) {
                        applyButton.click();
                        await waitForBackground(24000); // Doubled again from 12000
                        const extractedData = performDataExtraction(dateRange.label);
                        
                        if (extractedData) {
                            const payload = createPayload(extractedData, dateRange.label);
                            sendToGoogleSheetsWithRetry(payload);
                        }
                    }
                }
            };
            
            // Enhanced data extraction - returns data instead of sending directly
            window.performDataExtraction = function(dateInfo) {
                logMessage('📊 EXTRACTING', { date: dateInfo, marketplace: window.currentMarketplace });
                
                function parseNumber(str) {
                    if (!str) return '';
                    return str.replace(/^(US|CA|JP|EUR|GBP|AUD)?\$?/, '').replace(/[,%]/g, '').trim();
                }
                
                function getCellValueByColumnId(columnId) {
                    const cells = document.querySelectorAll('[col-id="' + columnId + '"] .cell-renderer-content-text');
                    logMessage(`🔍 ${columnId}: ${cells.length} cells`);
                    if (cells.length > 0) {
                        const value = cells[cells.length - 1].textContent.trim();
                        logMessage(`📊 ${columnId}: "${value}"`);
                        return value;
                    }
                    return '';
                }
                
                const allCells = document.querySelectorAll('[col-id] .cell-renderer-content-text');
                logMessage(`📊 Total cells found: ${allCells.length}`);
                
                // Get raw values (exact strings for duplicate detection)
                const rawSales = getCellValueByColumnId('sales');
                const rawSpend = getCellValueByColumnId('spend'); 
                const rawOrders = getCellValueByColumnId('orders');
                
                const data = {
                    sales: parseNumber(rawSales),
                    spend: parseNumber(rawSpend),
                    orders: parseNumber(rawOrders),
                    roas: parseNumber(getCellValueByColumnId('roas')),
                    impressions: parseNumber(getCellValueByColumnId('impressions')),
                    clicks: parseNumber(getCellValueByColumnId('clicks')),
                    // Store raw values for exact duplicate detection
                    rawSales: rawSales,
                    rawSpend: rawSpend, 
                    rawOrders: rawOrders
                };
                
                // Calculate ACOS if possible
                if (data.spend && data.sales && parseFloat(data.sales) > 0) {
                    const acosValue = (parseFloat(data.spend) / parseFloat(data.sales)) * 100;
                    data.acos = acosValue.toFixed(2) + '%';
                    logMessage('💰 ACOS calculated', data.acos);
                }
                
                const hasData = Object.values(data).some(v => v && v !== '0' && v !== '0.00');
                
                window.extractionStats.total++;
                if (hasData) {
                    window.extractionStats.successful++;
                    logMessage('✅ Data found');
                } else {
                    window.extractionStats.empty++;
                    logMessage('⚠️ No data');
                    return null; // Return null for empty data
                }
                
                data.accountName = extractAccountName();
                data.dateInfo = dateInfo;
                
                logMessage('🏢 Account', data.accountName);
                logMessage('📊 Raw values for duplicate check', `Sales: "${rawSales}" | Spend: "${rawSpend}" | Orders: "${rawOrders}"`);
                
                return data;
            };
            
            window.createPayload = function(data, dateInfo) {
                return {
                    append: 'true',
                    accountName: data.accountName,
                    countryCode: window.currentMarketplace,
                    timestamp: new Date().toISOString(),
                    date: dateInfo,
                    sales: data.sales,
                    spend: data.spend,
                    orders: data.orders,
                    acos: data.acos || '',
                    roas: data.roas,
                    impressions: data.impressions,
                    clicks: data.clicks,
                    hasData: 'true'
                };
            };
            
            window.extractAccountName = function() {
                const accountSelectors = [
                    '[data-ccx-e2e-id="aac-account-dropdown-wrapper"] h6',
                    'h6[class*="account"]',
                    'h6'
                ];
                
                for (const selector of accountSelectors) {
                    const elements = document.querySelectorAll(selector);
                    for (const element of elements) {
                        const text = element.textContent?.trim() || '';
                        if (text.match(/^[A-Z][A-Z0-9]*$/) && text.length >= 3 && text.length <= 20) {
                            return text;
                        }
                    }
                }
                
                return 'UNKNOWN';
            };
            
            // Enhanced retry mechanism with exponential backoff
            window.sendToGoogleSheetsWithRetry = async function(data, attempt = 0) {
                try {
                    logMessage(`📡 Sending to sheets (attempt ${attempt + 1})`);
                    
                    const iframe = document.createElement('iframe');
                    iframe.style.display = 'none';
                    const params = new URLSearchParams(data);
                    const fullUrl = window.WEB_APP_URL + '?' + params.toString();
                    
                    // Create promise to handle iframe load/error
                    const iframePromise = new Promise((resolve, reject) => {
                        const timeout = setTimeout(() => {
                            reject(new Error('Request timeout'));
                        }, 30000); // 30 second timeout
                        
                        iframe.onload = () => {
                            clearTimeout(timeout);
                            logMessage('✅ Sheets request successful');
                            resolve();
                        };
                        
                        iframe.onerror = () => {
                            clearTimeout(timeout);
                            reject(new Error('Iframe load error'));
                        };
                    });
                    
                    iframe.src = fullUrl;
                    document.body.appendChild(iframe);
                    
                    try {
                        await iframePromise;
                        
                        // Clean up iframe after success
                        setTimeout(() => {
                            if (iframe.parentNode) {
                                document.body.removeChild(iframe);
                            }
                        }, 20000); // Doubled again from 10000
                        
                    } catch (error) {
                        // Clean up iframe on error
                        if (iframe.parentNode) {
                            document.body.removeChild(iframe);
                        }
                        throw error;
                    }
                    
                } catch (error) {
                    logMessage(`❌ Sheets request failed: ${error.message}`);
                    
                    // Check if we should retry
                    if (attempt < window.rateLimitConfig.maxRetries) {
                        logMessage(`🔄 Retrying with exponential backoff`);
                        
                        try {
                            await exponentialBackoff(attempt);
                            return await sendToGoogleSheetsWithRetry(data, attempt + 1);
                        } catch (backoffError) {
                            logMessage(`❌ Max retries exceeded: ${backoffError.message}`);
                            window.extractionStats.failed++;
                        }
                    } else {
                        logMessage(`❌ Max retries exceeded for this request`);
                        window.extractionStats.failed++;
                    }
                }
            };
            
            // Fallback hidden method for compatibility
            window.sendToGoogleSheetsHidden = function(data) {
                sendToGoogleSheetsWithRetry(data);
            };
            
            // Start extraction with enhanced delay
            logMessage('🚀 Starting in 20 seconds with fixed retry logic'); // Doubled again from 10
            setTimeout(window.startMultiMarketExtraction, 20000); // Doubled again from 10000
        },
        args: [config, windowId]
    });
}