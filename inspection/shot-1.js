async (page) => {
  const items = [
  {u:"/tr-sales-leaderboard/", f:"026-tr-sales-leaderboard"},
  {u:"/revenue-forecast/", f:"027-revenue-forecast"},
  {u:"/merchant/fitness-center/measurement_list/", f:"028-merchant-fitness-center-measurement_list"},
  {u:"/lead-source-analysis/", f:"029-lead-source-analysis"},
  {u:"/merchant/fitness-center/multi-branch-analysis/", f:"030-merchant-fitness-center-multi-branch-analysis"},
  {u:"/fitness-center/membership-plan/basic-information/", f:"031-fitness-center-membership-plan-basic-information"},
  {u:"/merchant/fitness-center/membership-plan/", f:"032-merchant-fitness-center-membership-plan"},
  {u:"/merchant/fitness-center/customers/subscriptions/", f:"033-merchant-fitness-center-customers-subscriptions"},
  {u:"/fitness-center/customer/coupon-basic-information/", f:"034-fitness-center-customer-coupon-basic-information"},
  {u:"/fitness-center/customer/coupons-list/", f:"035-fitness-center-customer-coupons-list"},
  {u:"/merchant/fitness-center/create-combo-offer/", f:"036-merchant-fitness-center-create-combo-offer"},
  {u:"/merchant/fitness-center/combo-offer-list/", f:"037-merchant-fitness-center-combo-offer-list"},
  {u:"/fitness-center/batch/add-batch/", f:"038-fitness-center-batch-add-batch"},
  {u:"/fitness-center/batch/batch-list/", f:"039-fitness-center-batch-batch-list"},
  {u:"/fitness-center/class/customer-list/0/", f:"040-fitness-center-class-customer-list-0"},
  {u:"/merchant/fitness-center/customers/day-classes/", f:"041-merchant-fitness-center-customers-day-classes"},
  {u:"/fixed-program/basic-information/", f:"042-fixed-program-basic-information"},
  {u:"/fixed-program/list/", f:"043-fixed-program-list"},
  {u:"/fitness-center/program/program-attendance-list/", f:"044-fitness-center-program-program-attendance-list"},
  {u:"/fitness-center/class/class-list/", f:"045-fitness-center-class-class-list"},
  {u:"/fitness-center/batch/batch-attendance-list/", f:"046-fitness-center-batch-batch-attendance-list"},
  {u:"/fitness-center/class/customer-class-bookings/", f:"047-fitness-center-class-customer-class-bookings"},
  {u:"/merchant/fitness-center/customers/class-register/", f:"048-merchant-fitness-center-customers-class-register"},
  {u:"/merchant/fitness-center/customers/cancel-class-register/", f:"049-merchant-fitness-center-customers-cancel-class-register"},
  {u:"/merchant/fitness-center/customers/delete-class-register/", f:"050-merchant-fitness-center-customers-delete-class-register"},
  {u:"/merchant/fitness-center/customers/class-feedback-listing/", f:"051-merchant-fitness-center-customers-class-feedback-listing"}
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