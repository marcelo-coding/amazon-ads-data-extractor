# Amazon Ads Data Extractor

A Manifest V3 Chrome extension that automates bulk data extraction from the Amazon Advertising console across multiple marketplaces and date ranges, then streams every row into Google Sheets through a Google Apps Script web app.

I built this because pulling month by month performance data for many marketplaces through the console UI is slow, repetitive work, and the official reporting exports do not cover every view an agency needs. The extension drives the console the way an analyst would, so it works on any account the signed in user can already access, and it turns an afternoon of clicking into a queued background job.

## What it does

The extension opens the Amazon Advertising console in a managed tab and walks a queue of marketplace and date range combinations, selecting the country filter and the date picker for each entry, waiting for the metrics table to render, and scraping sales, spend, and order figures from the page. Each extracted row is posted to a Google Apps Script web app endpoint, which appends it to a spreadsheet, and a fingerprint based duplicate check prevents the same extraction from landing twice. Because the console rate limits aggressive automation, the extraction loop applies exponential backoff with capped retries whenever it hits 429 or server errors, and the built in scheduler can run the whole queue on a recurring timetable using chrome.alarms, so weekly pulls happen without anyone touching the browser.

The UI lives in a Chrome side panel, which shows queue progress, per marketplace status, and rate limit state while an extraction runs.

## Setup

You will need your own Google Apps Script web app to receive the data, so create a new Apps Script project bound to a spreadsheet, add a doGet handler that appends the incoming query parameters as a row, and deploy it as a web app. Then replace the placeholder `YOUR_APPS_SCRIPT_DEPLOYMENT_ID` in `background.js` and `extraction.js` with your own deployment id. Load the folder as an unpacked extension at chrome://extensions with developer mode on, sign in to the Amazon Advertising console as you normally would, and open the side panel to build your extraction queue.

## A note on responsible use

This tool automates a logged in Amazon Advertising console session, so use it only on accounts you own or are authorized to manage, and keep the request pacing conservative because the backoff logic exists to respect the console rather than to defeat it.

## License

MIT
