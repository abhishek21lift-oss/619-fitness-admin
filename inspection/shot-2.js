async (page) => {
  const items = [
  {u:"/merchant/fitness-center/customers/trainer-session-feedback/", f:"052-merchant-fitness-center-customers-trainer-session-feedback"},
  {u:"/merchant/fitness-center/customers/day-classes-appointment/", f:"053-merchant-fitness-center-customers-day-classes-appointment"},
  {u:"/gym-collection-report/", f:"054-gym-collection-report"},
  {u:"/merchant/fitness-center/customers/payments/", f:"055-merchant-fitness-center-customers-payments"},
  {u:"/merchant/fitness-center/customers/sales-resgister/", f:"056-merchant-fitness-center-customers-sales-resgister"},
  {u:"/merchant/fitness-center/customers/cash-payment-register/", f:"057-merchant-fitness-center-customers-cash-payment-register"},
  {u:"/merchant/fitness-center/customers/pt-register/", f:"058-merchant-fitness-center-customers-pt-register"},
  {u:"/merchant/fitness-center/customers/recorded_session/", f:"059-merchant-fitness-center-customers-recorded_session"},
  {u:"/merchant/fitness-center/customers/delete-pt-register/", f:"060-merchant-fitness-center-customers-delete-pt-register"},
  {u:"/merchant/fitness-center/customers/coupon-code-register/", f:"061-merchant-fitness-center-customers-coupon-code-register"},
  {u:"/merchant/fitness-center/customers/expiry-membership-resgister/", f:"062-merchant-fitness-center-customers-expiry-membership-resgister"},
  {u:"/merchant/fitness-center/customers/expiry-membership-resgister-future/", f:"063-merchant-fitness-center-customers-expiry-membership-resgister-future"},
  {u:"/merchant/fitness-center/customers/balance-due-register/", f:"064-merchant-fitness-center-customers-balance-due-register"},
  {u:"/merchant/fitness-center/customers/gst-register/", f:"065-merchant-fitness-center-customers-gst-register"},
  {u:"/merchant/fitness-center/customers/write-off-register/", f:"066-merchant-fitness-center-customers-write-off-register"},
  {u:"/merchant/fitness-center/customers/deleted-subs-register/", f:"067-merchant-fitness-center-customers-deleted-subs-register"},
  {u:"/merchant/fitness-center/customers/trial-subs-register/", f:"068-merchant-fitness-center-customers-trial-subs-register"},
  {u:"/merchant/fitness-center/customers/cancel-subs-register/", f:"069-merchant-fitness-center-customers-cancel-subs-register"},
  {u:"/merchant/fitness-center/customers/transfer-subs-register/", f:"070-merchant-fitness-center-customers-transfer-subs-register"},
  {u:"/merchant/fitness-center/customers/freeze-subs-register/", f:"071-merchant-fitness-center-customers-freeze-subs-register"},
  {u:"/merchant/fitness-center/customers/upgrade-register/", f:"072-merchant-fitness-center-customers-upgrade-register"},
  {u:"/merchant/fitness-center/customers/extend-subs-register/", f:"073-merchant-fitness-center-customers-extend-subs-register"},
  {u:"/merchant/fitness-center/customers/downgrade-subs-register/", f:"074-merchant-fitness-center-customers-downgrade-subs-register"},
  {u:"/fitness-centers/course-my-orders/", f:"075-fitness-centers-course-my-orders"},
  {u:"/merchant/fitness-center/customers/updated-receipt-register/", f:"076-merchant-fitness-center-customers-updated-receipt-register"},
  {u:"/merchant/fitness-center/customers/recurring-subs-register/", f:"077-merchant-fitness-center-customers-recurring-subs-register"}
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