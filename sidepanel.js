// sidepanel.js v2.3 - Updated for Side Panel
console.log('📱 Side panel script loaded');

document.addEventListener('DOMContentLoaded', function() {
    console.log('📱 Side panel DOM ready');
    
    const dateRange = document.getElementById('dateRange');
    const customDates = document.getElementById('customDates');
    const startBtn = document.getElementById('startBtn');
    const openPopupBtn = document.getElementById('openPopupBtn');
    
    // Validate elements exist
    if (!dateRange || !customDates || !startBtn || !openPopupBtn) {
        console.error('❌ Required elements not found in DOM');
        return;
    }
    
    console.log('✅ All elements found');
    
    // Toggle custom date inputs
    dateRange.addEventListener('change', function() {
        console.log('📅 Date range changed to:', this.value);
        customDates.style.display = this.value === 'custom' ? 'block' : 'none';
    });
    
    // Set initial state
    if (dateRange.value === 'custom') {
        customDates.style.display = 'block';
    }
    
    // Open Popup Feature
    openPopupBtn.addEventListener('click', async function() {
        console.log('🔗 Popup button clicked');
        
        const originalText = openPopupBtn.textContent;
        openPopupBtn.textContent = '🔄 Opening...';
        openPopupBtn.disabled = true;
        
        try {
            // Get current active tab
            console.log('📋 Getting current tab...');
            const [tab] = await chrome.tabs.query({active: true, currentWindow: true});
            console.log('📋 Current tab:', tab ? tab.url : 'No tab');
            
            if (tab && tab.url && tab.url.includes('advertising.amazon.com')) {
                console.log('✅ On Amazon Advertising, sending popup message...');
                
                // Send message to background to open popup
                const response = await chrome.runtime.sendMessage({
                    action: 'openPopup',
                    url: tab.url
                });
                
                console.log('📬 Background response:', response);
                
                if (response && response.success) {
                    openPopupBtn.textContent = '✅ Popup Opened!';
                    console.log('✅ Popup created successfully');
                } else {
                    openPopupBtn.textContent = '❌ Failed to Open';
                    console.error('❌ Popup creation failed:', response);
                }
                
            } else {
                console.log('❌ Not on Amazon Advertising:', tab ? tab.url : 'No tab');
                openPopupBtn.textContent = '❌ Not on Amazon Ads';
            }
        } catch (error) {
            console.error('❌ Popup error:', error);
            openPopupBtn.textContent = '❌ Error: ' + error.message;
        }
        
        // Reset button after delay
        setTimeout(() => {
            openPopupBtn.textContent = originalText;
            openPopupBtn.disabled = false;
        }, 3000);
    });
    
    // Start extraction
    startBtn.addEventListener('click', async function() {
        console.log('🚀 Start button clicked');
        
        // Get selected marketplaces
        const marketplaces = [];
        document.querySelectorAll('input[type="checkbox"]:checked').forEach(cb => {
            marketplaces.push(cb.value);
            console.log('✅ Selected marketplace:', cb.value);
        });
        
        if (marketplaces.length === 0) {
            alert('⚠️ Please select at least one marketplace');
            return;
        }
        
        // Validate custom dates if selected
        const selectedDateRange = dateRange.value;
        const customStartDate = document.getElementById('startDate')?.value;
        const customEndDate = document.getElementById('endDate')?.value;
        
        if (selectedDateRange === 'custom') {
            if (!customStartDate || !customEndDate) {
                alert('⚠️ Please select both start and end dates for custom range');
                return;
            }
            
            if (new Date(customStartDate) > new Date(customEndDate)) {
                alert('⚠️ Start date must be before or equal to end date');
                return;
            }
        }
        
        const config = {
            marketplaces: marketplaces,
            dateRange: selectedDateRange,
            isAllData: selectedDateRange === 'all',
            customStartDate: customStartDate,
            customEndDate: customEndDate
        };
        
        console.log('📤 Sending extraction config:', config);
        
        const originalText = startBtn.textContent;
        startBtn.textContent = '🔄 Starting...';
        startBtn.disabled = true;
        
        try {
            // Send message to background script
            const response = await chrome.runtime.sendMessage({
                action: 'startExtraction',
                config: config
            });
            
            console.log('📬 Background response:', response);
            
            if (response && response.success) {
                startBtn.textContent = '✅ Extraction Started!';
                
                // Show success message and close after delay
                setTimeout(() => {
                    console.log('📱 Closing side panel after successful start');
                    window.close();
                }, 3000);
            } else {
                startBtn.textContent = '❌ Failed to Start';
                console.error('❌ Extraction start failed:', response);
                
                // Show error details if available
                if (response && response.message) {
                    setTimeout(() => {
                        alert(`❌ Error: ${response.message}`);
                    }, 100);
                }
                
                setTimeout(() => {
                    startBtn.textContent = originalText;
                    startBtn.disabled = false;
                }, 4000);
            }
        } catch (error) {
            console.error('❌ Error:', error);
            startBtn.textContent = '❌ Error: ' + error.message;
            
            setTimeout(() => {
                alert(`❌ Extension Error: ${error.message}`);
                startBtn.textContent = originalText;
                startBtn.disabled = false;
            }, 100);
        }
    });
    
    // Add keyboard shortcuts
    document.addEventListener('keydown', function(e) {
        if (e.ctrlKey || e.metaKey) {
            if (e.key === 'Enter') {
                e.preventDefault();
                startBtn.click();
            } else if (e.key === 'p') {
                e.preventDefault();
                openPopupBtn.click();
            }
        }
    });
    
    console.log('✅ Side panel fully initialized');
    console.log('💡 Keyboard shortcuts: Ctrl+Enter (Start), Ctrl+P (Popup)');
});