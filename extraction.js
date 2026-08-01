// extraction.js v2.3 - Content Script for Amazon Ads Data Extraction
console.log('📦 Extraction content script v2.3 loaded');

// Check if we're on the correct domain
if (window.location.hostname.includes('advertising.amazon.com')) {
    console.log('✅ On Amazon Advertising domain');
    
    // Listen for messages from background script
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
        console.log('📨 Content script received message:', request.action);
        
        if (request.action === 'startExtraction') {
            console.log('🚀 Starting extraction from content script');
            
            try {
                // Inject the extraction code into the page context
                injectExtractionScript(request.config, request.windowId);
                sendResponse({ success: true, message: 'Extraction script injected' });
            } catch (error) {
                console.error('❌ Failed to inject extraction script:', error);
                sendResponse({ success: false, error: error.message });
            }
        } else {
            sendResponse({ success: false, message: 'Unknown action' });
        }
        
        return true;
    });
    
    function injectExtractionScript(config, windowId) {
        console.log('💉 Injecting extraction script into page context');
        
        // Create and inject script element
        const script = document.createElement('script');
        script.textContent = `
            (function() {
                console.log('🎯 Extraction script injected into page context v2.3');
                
                // Global configuration
                const config = ${JSON.stringify(config)};
                const windowId = ${windowId || 'null'};
                
                // Global variables
                window.WEB_APP_URL = 'https://script.google.com/macros/s/YOUR_APPS_SCRIPT_DEPLOYMENT_ID/exec';
                window.currentDayIndex = 0;
                window.datesArray = [];
                window.extractionInProgress = false;
                window.currentMarketplace = '';
                window.marketplacesQueue = [];
                window.dateRangesQueue = [];
                window.extractionStats = { total: 0, successful: 0, failed: 0, empty: 0 };
                window.lastExtractedData = null;
                window.extractionTimeout = null;
                window.extractionWindowId = windowId;
                
                // Simple logging functions
                function logMessage(type, data = null) {
                    const timestamp = new Date().toLocaleTimeString();
                    console.log(\`[\${timestamp}] \${type}\`, data || '');
                }
                
                function logProgress(current, total, item) {
                    const percent = Math.round((current / total) * 100);
                    console.log(\`📊 Progress: \${current}/\${total} (\${percent}%) - \${item}\`);
                }
                
                function logStats() {
                    console.log(\`📈 Stats: \${window.extractionStats.successful} successful, \${window.extractionStats.failed} failed, \${window.extractionStats.empty} empty\`);
                }
                
                // Enhanced background execution prevention
                window.preventBackgroundSuspension = function() {
                    // Multiple strategies to prevent tab suspension
                    
                    // 1. Frequent DOM interaction
                    const keepAlive1 = setInterval(() => {
                        document.body.offsetHeight;
                        document.documentElement.scrollTop += 0;
                    }, 500);
                    
                    // 2. Audio context keep-alive
                    try {
                        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
                        const oscillator = audioContext.createOscillator();
                        const gainNode = audioContext.createGain();
                        oscillator.connect(gainNode);
                        gainNode.connect(audioContext.destination);
                        gainNode.gain.value = 0; // Silent
                        oscillator.start();
                        
                        const keepAlive2 = setInterval(() => {
                            if (audioContext.state === 'suspended') {
                                audioContext.resume();
                            }
                        }, 1000);
                    } catch (e) {
                        console.log('Audio context keep-alive failed:', e);
                    }
                    
                    // 3. Worker-based keep-alive
                    try {
                        const workerBlob = new Blob([\`
                            setInterval(() => {
                                self.postMessage('ping');
                            }, 1000);
                        \`], { type: 'application/javascript' });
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
                    
                    logMessage('🛡️ Background suspension prevention activated');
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
                    
                    logMessage('🚀 Starting extraction', config);
                    
                    // Start background prevention immediately
                    preventBackgroundSuspension();
                    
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
                        setTimeout(applyZoomOut, 2000);
                    } else {
                        window.addEventListener('load', () => {
                            setTimeout(applyZoomOut, 2000);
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
                        await waitForBackground(1000);
                        
                        const dataTable = document.querySelector('.ag-root-wrapper, .ag-grid-container, [role="grid"]');
                        if (dataTable) {
                            dataTable.scrollIntoView({ behavior: 'smooth', block: 'center' });
                        } else {
                            window.scrollTo(500, 800);
                        }
                        
                        await waitForBackground(2000);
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
                        '#UCM-CM-APP\\\\:globalBetaAllCampaigns\\\\:filterBar\\\\:removeAll',
                        '[data-takt-id*="removeAll"]',
                        'button[aria-label*="Remove all"]',
                        '[id*="removeAll"]'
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
                        await waitForBackground(8000);
                        logMessage('✅ Filters removed');
                    } else {
                        logMessage('⚠️ Remove all button not found, continuing anyway');
                    }
                    
                    customizeColumns();
                };
                
                window.customizeColumns = async function() {
                    logMessage('🔧 Customizing columns');
                    
                    // Try multiple selectors for columns button
                    const columnsSelectors = [
                        'button[aria-label="Columns"]',
                        '#UCM-CM-APP\\\\:globalBetaAllCampaigns\\\\:columnManager\\\\:optionsSelector',
                        '[data-takt-id*="columnManager"]',
                        '[id*="columnManager"]'
                    ];
                    
                    let columnsButton = null;
                    for (const selector of columnsSelectors) {
                        try {
                            columnsButton = document.querySelector(selector);
                            if (!columnsButton) {
                                // Manual text search for buttons
                                const buttons = document.querySelectorAll('button');
                                for (const btn of buttons) {
                                    if (btn.textContent && btn.textContent.trim() === 'Columns') {
                                        columnsButton = btn;
                                        break;
                                    }
                                }
                            }
                            if (columnsButton) break;
                        } catch (e) {
                            // Try next selector
                        }
                    }
                    
                    if (!columnsButton) {
                        logMessage('⚠️ Columns button not found, continuing');
                        selectCountry();
                        return;
                    }
                    
                    logMessage('✅ Found columns button');
                    columnsButton.click();
                    await waitForBackground(2000);
                    
                    const customizeButton = document.querySelector('#UCM-CM-APP\\\\:globalBetaAllCampaigns\\\\:columnManager\\\\:option-CUSTOMIZE_COLUMNS_DROPDOWN_ITEM_KEY') ||
                                           document.querySelector('[data-takt-id*="CUSTOMIZE_COLUMNS"]');
                                           
                    if (customizeButton) {
                        customizeButton.click();
                        await waitForBackground(2000);
                        
                        const selectAllButton = document.querySelector('#UCM-CM-APP\\\\:globalBetaAllCampaigns\\\\:columnManager\\\\:selectAll') ||
                                               document.querySelector('[data-takt-id*="selectAll"]');
                                               
                        if (selectAllButton) {
                            selectAllButton.click();
                            await waitForBackground(2000);
                        }
                        
                        const applyButton = document.querySelector('#UCM-CM-APP\\\\:globalBetaAllCampaigns\\\\:columnManager\\\\:apply') ||
                                           document.querySelector('[data-takt-id*="apply"]');
                                           
                        if (applyButton) {
                            applyButton.click();
                            await waitForBackground(3000);
                        }
                    }
                    
                    selectCountry();
                };
                
                window.selectCountry = async function() {
                    if (window.marketplacesQueue.length === 0) {
                        logMessage('✅ All marketplaces completed');
                        logStats();
                        
                        // Close the popup window after completion
                        if (window.extractionWindowId) {
                            setTimeout(() => {
                                window.close();
                            }, 5000);
                        }
                        return;
                    }
                    
                    window.currentMarketplace = window.marketplacesQueue.shift();
                    logMessage('🌍 Selecting marketplace', window.currentMarketplace);
                    
                    const filterBtn = document.querySelector('#UCM-CM-APP\\\\:globalBetaAllCampaigns\\\\:addFilterSelector\\\\:optionSelector') ||
                                     document.querySelector('[data-takt-id*="addFilterSelector"]');
                                     
                    if (!filterBtn) {
                        logMessage('⚠️ Filter button not found');
                        processDateRanges();
                        return;
                    }
                    
                    filterBtn.click();
                    await waitForBackground(3000);
                    
                    const countryBtn = document.querySelector('#UCM-CM-APP\\\\:globalBetaAllCampaigns\\\\:addFilterSelector\\\\:option-country') ||
                                      document.querySelector('[data-takt-id*="option-country"]');
                                      
                    if (countryBtn) {
                        countryBtn.click();
                        await waitForBackground(3000);
                        
                        const checkboxSelector = '#UCM-CM-APP\\\\:globalBetaAllCampaigns\\\\:-' + window.currentMarketplace;
                        const checkbox = document.querySelector(checkboxSelector) ||
                                        document.querySelector(\`[data-takt-id*="\${window.currentMarketplace}"]\`);
                                        
                        if (checkbox) {
                            checkbox.click();
                            await waitForBackground(2000);
                            
                            const applyButton = document.querySelector('#UCM-CM-APP\\\\:globalBetaAllCampaigns\\\\:filter\\\\:country\\\\:apply') ||
                                               document.querySelector('[data-takt-id*="country:apply"]');
                                               
                            if (applyButton) {
                                applyButton.click();
                                await waitForBackground(12000);
                                logMessage('✅ Country filter applied', window.currentMarketplace);
                            }
                        }
                    }
                    
                    processDateRanges();
                };
                
                window.processDateRanges = async function() {
                    for (const dateRange of window.dateRangesQueue) {
                        logMessage('📅 Processing', \`\${dateRange.label} for \${window.currentMarketplace}\`);
                        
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
                    logMessage('📅 Generated dates', \`\${window.datesArray.length} dates\`);
                    
                    for (let i = 0; i < window.datesArray.length; i++) {
                        window.currentDayIndex = i;
                        const currentDate = window.datesArray[i];
                        logProgress(i + 1, window.datesArray.length, currentDate);
                        
                        // Set timeout for each date to prevent infinite loops
                        window.extractionTimeout = setTimeout(() => {
                            logMessage('⚠️ TIMEOUT for date', currentDate);
                            window.extractionStats.failed++;
                            // Force continue to next date
                            window.currentDayIndex++;
                            if (window.currentDayIndex < window.datesArray.length) {
                                setTimeout(() => processNextDate(), 1000);
                            }
                        }, 60000); // 60 second timeout per date
                        
                        await selectDateAndExtract(currentDate);
                        
                        // Clear timeout if extraction completed normally
                        if (window.extractionTimeout) {
                            clearTimeout(window.extractionTimeout);
                            window.extractionTimeout = null;
                        }
                        
                        await waitForBackground(15000); // 15 second delay between dates
                    }
                };
                
                window.processNextDate = function() {
                    if (window.currentDayIndex < window.datesArray.length) {
                        const currentDate = window.datesArray[window.currentDayIndex];
                        logProgress(window.currentDayIndex + 1, window.datesArray.length, currentDate);
                        selectDateAndExtract(currentDate);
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
                
                window.selectDateAndExtract = async function(targetDate) {
                    logMessage('🗓️ Selecting date', targetDate);
                    
                    const dateTrigger = document.querySelector('#UCM-CM-APP\\\\:globalBetaAllCampaigns\\\\:dateRangeFilter\\\\:openContainer') ||
                                       document.querySelector('[data-takt-id*="dateRangeFilter"]');
                                       
                    if (!dateTrigger) {
                        logMessage('❌ Date picker not found');
                        await performDataExtraction(targetDate);
                        return;
                    }
                    
                    dateTrigger.click();
                    await waitForBackground(4000);
                    
                    // Enhanced date selection with better navigation
                    await navigateToTargetDate(targetDate);
                    
                    // Apply the date selection
                    const applyButton = document.querySelector('button[data-takt-id="UCM-CM-APP:globalBetaAllCampaigns:dateRangeFilter:dateRange-save"]') ||
                                       document.querySelector('[data-takt-id*="dateRange-save"]');
                                       
                    if (applyButton) {
                        applyButton.click();
                        logMessage('✅ Date applied, waiting for data');
                        await waitForBackground(15000); // Wait for data to load
                        
                        await performDataExtraction(targetDate);
                    } else {
                        logMessage('❌ Apply button not found');
                        await performDataExtraction(targetDate);
                    }
                };
                
                // Enhanced date navigation
                window.navigateToTargetDate = async function(targetDate) {
                    const date = new Date(targetDate);
                    const targetYear = date.getFullYear();
                    const targetMonth = date.getMonth(); // 0-based
                    const targetDay = date.getDate();
                    
                    logMessage('🗓️ Navigating to date', \`\${targetYear}-\${targetMonth + 1}-\${targetDay}\`);
                    
                    // First try to click "Today" to reset calendar state
                    const todayButton = document.querySelector('button[value="TODAY"]');
                    if (todayButton) {
                        todayButton.click();
                        await waitForBackground(3000);
                        
                        // Now reopen for custom date selection
                        const dateTrigger = document.querySelector('#UCM-CM-APP\\\\:globalBetaAllCampaigns\\\\:dateRangeFilter\\\\:openContainer') ||
                                           document.querySelector('[data-takt-id*="dateRangeFilter"]');
                        if (dateTrigger) {
                            dateTrigger.click();
                            await waitForBackground(2000);
                        }
                    }
                    
                    // Try multiple date selection strategies
                    let dateSelected = false;
                    
                    // Strategy 1: Try direct ISO date selector
                    let dateButton = document.querySelector(\`[data-iso-date="\${targetDate}"]\`);
                    if (dateButton) {
                        dateButton.click();
                        dateSelected = true;
                        logMessage('✅ Date selected with ISO selector', targetDate);
                    } else {
                        // Strategy 2: Navigate to month and find date
                        const dayButtons = document.querySelectorAll('button');
                        for (const btn of dayButtons) {
                            if (btn.textContent.trim() === targetDay.toString() && 
                                btn.getAttribute('type') !== 'submit' &&
                                !btn.disabled) {
                                const btnRect = btn.getBoundingClientRect();
                                if (btnRect.width > 20 && btnRect.height > 20) { // Ensure it's a real button
                                    btn.click();
                                    dateSelected = true;
                                    logMessage('✅ Date selected with day button', targetDate);
                                    break;
                                }
                            }
                        }
                    }
                    
                    if (!dateSelected) {
                        logMessage('❌ Could not select date, using current data', targetDate);
                        // Close date picker and use current data
                        document.body.click();
                        await waitForBackground(2000);
                        return;
                    }
                    
                    await waitForBackground(2000);
                };
                
                window.selectPredefinedDateRange = async function(dateRange) {
                    const dateTrigger = document.querySelector('#UCM-CM-APP\\\\:globalBetaAllCampaigns\\\\:dateRangeFilter\\\\:openContainer') ||
                                       document.querySelector('[data-takt-id*="dateRangeFilter"]');
                                       
                    if (!dateTrigger) return;
                    
                    dateTrigger.click();
                    await waitForBackground(3000);
                    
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
                        await waitForBackground(2000);
                        
                        const applyButton = document.querySelector('button[data-takt-id="UCM-CM-APP:globalBetaAllCampaigns:dateRangeFilter:dateRange-save"]') ||
                                           document.querySelector('[data-takt-id*="dateRange-save"]');
                                           
                        if (applyButton) {
                            applyButton.click();
                            await waitForBackground(12000);
                            await performDataExtraction(dateRange.label);
                        }
                    }
                };
                
                // Enhanced data extraction with better duplicate detection
                window.performDataExtraction = async function(dateInfo) {
                    logMessage('📊 EXTRACTING', { date: dateInfo, marketplace: window.currentMarketplace });
                    
                    // Wait for data to load
                    await waitForDataToLoad();
                    
                    function parseNumber(str) {
                        if (!str) return '';
                        return str.replace(/^(US|CA|JP|EUR|GBP|AUD)?\\$?/, '').replace(/[,%]/g, '').trim();
                    }
                    
                    function getCellValueByColumnId(columnId) {
                        const cells = document.querySelectorAll('[col-id="' + columnId + '"] .cell-renderer-content-text');
                        logMessage(\`🔍 \${columnId}: \${cells.length} cells\`);
                        if (cells.length > 0) {
                            const value = cells[cells.length - 1].textContent.trim();
                            logMessage(\`📊 \${columnId}: "\${value}"\`);
                            return value;
                        }
                        return '';
                    }
                    
                    const allCells = document.querySelectorAll('[col-id] .cell-renderer-content-text');
                    logMessage(\`📊 Total cells found: \${allCells.length}\`);
                    
                    const data = {
                        sales: parseNumber(getCellValueByColumnId('sales')),
                        spend: parseNumber(getCellValueByColumnId('spend')),
                        orders: parseNumber(getCellValueByColumnId('orders')),
                        roas: parseNumber(getCellValueByColumnId('roas')),
                        impressions: parseNumber(getCellValueByColumnId('impressions')),
                        clicks: parseNumber(getCellValueByColumnId('clicks'))
                    };
                    
                    // Calculate ACOS
                    if (data.spend && data.sales && parseFloat(data.sales) > 0) {
                        const acosValue = (parseFloat(data.spend) / parseFloat(data.sales)) * 100;
                        data.acos = acosValue.toFixed(2) + '%';
                        logMessage('💰 ACOS calculated', data.acos);
                    }
                    
                    // Enhanced duplicate detection with date consideration
                    const dataFingerprint = \`\${dateInfo}-\${window.currentMarketplace}-\${data.sales}-\${data.spend}-\${data.orders}\`;
                    if (window.lastExtractedData === dataFingerprint) {
                        logMessage('⚠️ DUPLICATE DATA DETECTED - SKIPPING', dataFingerprint);
                        window.extractionStats.failed++;
                        return;
                    }
                    
                    window.lastExtractedData = dataFingerprint;
                    
                    const hasData = Object.values(data).some(v => v && v !== '0' && v !== '0.00');
                    
                    window.extractionStats.total++;
                    if (hasData) {
                        window.extractionStats.successful++;
                        logMessage('✅ Data found');
                    } else {
                        window.extractionStats.empty++;
                        logMessage('⚠️ No data');
                    }
                    
                    const accountName = extractAccountName();
                    logMessage('🏢 Account', accountName);
                    
                    const payload = {
                        append: 'true',
                        accountName: accountName,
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
                        hasData: hasData ? 'true' : 'false',
                        fingerprint: dataFingerprint
                    };
                    
                    logMessage('📤 Sending', { date: dateInfo, hasData, fingerprint: dataFingerprint });
                    logStats();
                    
                    await sendToGoogleSheetsHidden(payload);
                    logMessage('✅ Completed', dateInfo);
                };
                
                // Lighter data loading wait
                window.waitForDataToLoad = async function() {
                    logMessage('⏳ Waiting for data to populate');
                    
                    const maxWait = 30000; // 30 seconds max
                    const checkInterval = 3000; // Check every 3 seconds
                    let waited = 0;
                    
                    while (waited < maxWait) {
                        const salesCells = document.querySelectorAll('[col-id="sales"] .cell-renderer-content-text');
                        const spendCells = document.querySelectorAll('[col-id="spend"] .cell-renderer-content-text');
                        
                        let hasData = false;
                        let hasLoadingIndicators = false;
                        
                        for (const cell of [...salesCells, ...spendCells]) {
                            const value = cell.textContent.trim();
                            
                            if (value.includes('...') || value.includes('Loading') || cell.querySelector('.loading')) {
                                hasLoadingIndicators = true;
                            }
                            
                            if (value && value !== '--' && value !== 'N/A' && value !== '0' && value !== '$0.00' && !value.includes('Loading')) {
                                hasData = true;
                            }
                        }
                        
                        if (hasData && !hasLoadingIndicators) {
                            logMessage(\`✅ Data loaded after \${waited}ms\`);
                            await waitForBackground(3000);
                            return true;
                        }
                        
                        if (waited % 15000 === 0 && waited > 0) {
                            logMessage(\`⏳ Still waiting... \${waited/1000}s elapsed\`);
                        }
                        
                        await waitForBackground(checkInterval);
                        waited += checkInterval;
                    }
                    
                    logMessage('⚠️ Data load timeout, proceeding anyway');
                    return false;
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
                
                window.sendToGoogleSheetsHidden = async function(data) {
                    return new Promise((resolve) => {
                        logMessage('📡 Sending to sheets');
                        const iframe = document.createElement('iframe');
                        iframe.style.display = 'none';
                        const params = new URLSearchParams(data);
                        const fullUrl = window.WEB_APP_URL + '?' + params.toString();
                        iframe.src = fullUrl;
                        document.body.appendChild(iframe);
                        
                        setTimeout(() => {
                            if (iframe.parentNode) {
                                document.body.removeChild(iframe);
                            }
                            resolve();
                        }, 8000);
                    });
                };
                
                // Start extraction with delay
                logMessage('🚀 Starting in 5 seconds');
                setTimeout(window.startMultiMarketExtraction, 5000);
            })();
        `;
        
        document.documentElement.appendChild(script);
        script.remove();
        
        console.log('✅ Extraction script injected successfully');
    }
} else {
    console.log('⚠️ Not on Amazon Advertising domain:', window.location.hostname);
}