// Shared Chromium launcher for the browser checks.
// Set CHROMIUM_PATH to use a specific browser binary; otherwise Playwright's bundled Chromium is used.
import {chromium} from '@playwright/test';

export function launch(){
 const executablePath=process.env.CHROMIUM_PATH||undefined;
 return chromium.launch({executablePath,headless:true,args:['--no-sandbox']});
}
