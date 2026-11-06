async (page) => {
  const items = [
  {u:"/fitness-center/dashboard/", f:"000-fitness-center-dashboard"},
  {u:"/merchant/fitness-center/customers/enquiry-form/", f:"001-merchant-fitness-center-customers-enquiry-form"},
  {u:"/merchant/fitness-center/customers/enquiry-list/", f:"002-merchant-fitness-center-customers-enquiry-list"},
  {u:"/merchant/fitness-center/customers/follow-up-list/", f:"003-merchant-fitness-center-customers-follow-up-list"},
  {u:"/fitness-center/customer/basic-information/", f:"004-fitness-center-customer-basic-information"},
  {u:"/fitness-center/customer-basic/basic-information/", f:"005-fitness-center-customer-basic-basic-information"},
  {u:"/merchant/fitness-centers/customers/", f:"006-merchant-fitness-centers-customers"},
  {u:"/merchant/fitness-center/client-database/", f:"007-merchant-fitness-center-client-database"},
  {u:"/merchant/fitness-center/referals-client-database/", f:"008-merchant-fitness-center-referals-client-database"},
  {u:"/merchant/fitness-center/customer-birthday/", f:"009-merchant-fitness-center-customer-birthday"},
  {u:"/merchant/fitness-centers/other-branch-member/", f:"010-merchant-fitness-centers-other-branch-member"},
  {u:"/gym-traffic/", f:"011-gym-traffic"},
  {u:"/gym-members-report/", f:"012-gym-members-report"},
  {u:"/gym-enquiry-report/", f:"013-gym-enquiry-report"},
  {u:"/gym-collection-analysis/", f:"014-gym-collection-analysis"},
  {u:"/gym-subscription-analysis/", f:"015-gym-subscription-analysis"},
  {u:"/followup-analysis/", f:"016-followup-analysis"},
  {u:"/conversion-analysis/", f:"017-conversion-analysis"},
  {u:"/enquiry-analysis/", f:"018-enquiry-analysis"},
  {u:"/staff-conversion-analysis/", f:"019-staff-conversion-analysis"},
  {u:"/gym-expense-analysis/", f:"020-gym-expense-analysis"},
  {u:"/profit-loss-analysis/", f:"021-profit-loss-analysis"},
  {u:"/merchant/fitness-center/customers/payments-graph/", f:"022-merchant-fitness-center-customers-payments-graph"},
  {u:"/sales-leaderboard/", f:"023-sales-leaderboard"},
  {u:"/daily-collection-analysis/", f:"024-daily-collection-analysis"},
  {u:"/pt-analysis/", f:"025-pt-analysis"}
  ];
  await page.setViewportSize({width:1440,height:900});
  const done=[];
  for (const it of items) {
    try {
      await page.goto('https://www.yourdigitallift.com'+it.u, {waitUntil:'domcontentloaded', timeout:20000});
      await page.waitForTimeout(400);
      await page.screenshot({path:'/home/oem/Desktop/ydl/inspection/screens/'+it.f+'.png', fullPage:false});
      done.push({u:it.u, ok:true, title:await page.title()});
    } catch(e) { done.push({u:it.u, ok:false, error:String(e).slice(0,200)}); }
  }
  return done;
}