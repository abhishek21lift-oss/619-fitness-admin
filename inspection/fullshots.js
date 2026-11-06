async (page) => {
  const items = [
  {u:"/fitness-center/dashboard/", f:"000-dashboard"},
  {u:"/fitness-center/customer/basic-information/", f:"004-add-member"},
  {u:"/merchant/fitness-center/customers/enquiry-form/", f:"001-add-enquiry"},
  {u:"/fitness-center/membership-plan/basic-information/", f:"031-create-membership"},
  {u:"/fitness-center/batch/add-batch/", f:"038-add-batch"},
  {u:"/fitness-center/trainer/basic-information/", f:"093-add-trainer"},
  {u:"/fitness-center/account/basic-information/", f:"110-add-staff"},
  {u:"/fitness-center/customer/quick-add-customer-subscription/", f:"quick-billing"},
  {u:"/fitness-center/customer/Customer-358261674/", f:"member-profile"},
  {u:"/merchant/fitness-center/customers/enquiry-list/", f:"002-enquiry-list"},
  {u:"/merchant/fitness-centers/customers/", f:"006-my-members"},
  {u:"/merchant/fitness-center/membership-plan/", f:"032-membership-list"},
  {u:"/merchant/fitness-centers/trainers/", f:"094-trainers-list"},
  {u:"/merchant/fitness-center/customers/payments/", f:"055-receipts"},
  {u:"/merchant/fitness-center/customers/traffic/", f:"115-traffic"},
  {u:"/fitness-center/app/settings/", f:"098-settings"},
  {u:"/book-appoinment/", f:"142-appointments"},
  {u:"/gym-members-report/", f:"012-members-analysis"},
  {u:"/gym-collection-analysis/", f:"014-collection-analysis"},
  {u:"/merchant/fitness-center/customers/subscriptions/", f:"033-subscriptions"}
  ];
  await page.setViewportSize({width:1440,height:900});
  const done=[];
  for (const it of items) {
    try {
      await page.goto('https://www.yourdigitallift.com'+it.u, {waitUntil:'domcontentloaded', timeout:25000});
      await page.waitForTimeout(600);
      await page.screenshot({path:'/home/oem/Desktop/ydl/inspection/full/'+it.f+'.png', fullPage:true});
      done.push({u:it.u, ok:true});
    } catch(e) { done.push({u:it.u, ok:false, error:String(e).slice(0,200)}); }
  }
  return done;
}