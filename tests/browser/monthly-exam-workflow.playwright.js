// CLI function expression: actual modal/download endpoint, simulated Auth/roster and Google failure.
// eslint-disable-next-line @typescript-eslint/no-unused-expressions
async page => {
  const check=(value,message)=>{if(!value)throw Error(message);};
  await page.setViewportSize({width:1440,height:1000});
  await page.goto('http://127.0.0.1:4189/admin/master-scores');
  const year=page.getByLabel('ឆ្នាំសិក្សាឯកសារប្រឡង');
  await year.waitFor();
  check(await year.inputValue()==='00000000-0000-4000-8000-000000000003','Page-selected year is used, even when not the active year');
  const google=page.getByRole('button',{name:/បង្កើត Google Sheet ដោយផ្ទាល់/});
  await google.waitFor();await google.click();
  await page.getByText('សូមកំណត់ OAuth សម្រាប់ Google Drive របស់សាលា។',{exact:true}).waitFor();
  check(await google.isEnabled(),'Native failure remains recoverable');
  await year.selectOption('00000000-0000-4000-8000-000000000002');
  await page.evaluate(async()=>{await Promise.all(document.getAnimations().filter(a=>a.effect?.getComputedTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));});
  await page.screenshot({path:'.playwright-cli/monthly-exam-desktop.png',fullPage:true});
  const downloadEvent=page.waitForEvent('download');
  await page.getByRole('button',{name:/ទាញយកជា File/}).click();
  const download=await downloadEvent;await download.saveAs('.playwright-cli/monthly-exam-browser.xlsx');
  check((await download.suggestedFilename()).includes('2026-2027'),'Download name uses selected year');
  await page.getByText('បានទាញយកឯកសារ Excel (.xlsx) ដោយជោគជ័យ!',{exact:true}).waitFor();
  await page.getByRole('button',{name:'បិទ (Close)',exact:true}).click();
  await page.getByRole('button',{name:'Open exam export'}).click();
  await year.waitFor();
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(async()=>{await Promise.all(document.getAnimations().filter(a=>a.effect?.getComputedTiming().iterations!==Infinity).map(a=>a.finished.catch(()=>{})));});
  check(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'Phone modal fits viewport');
  await page.screenshot({path:'.playwright-cli/monthly-exam-mobile.png',fullPage:true});
  return {result:'PASS',coverage:'Selected year, recoverable Google failure, real XLSX download, reset/reopen, desktop and phone',boundary:'Simulated Auth/roster/Google transport. Native Google conversion is not exercised.'};
}
