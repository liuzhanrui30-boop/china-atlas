// Drive the explicit three-city trip (seven days unless a suite requests eight) in suites that need a saved itinerary.
// Keep the app's China clock, including when a suite has installed a fixed time.
export async function planUntilPace(page,days=7) {
  const click = name => page.getByRole('button', {name,exact:true}).click();
  await page.locator('[data-testid="plan-step-1"],[data-testid="plan-resume"]').waitFor();
  if (await page.getByTestId('plan-resume').count()) await click('Start again');
  await click('First visit');
  for(const name of ['Beijing','Xi’an','Shanghai']) await click(name);
  await click('Next');
  await click("I don’t know yet");
  await click('7 days');
  if(days===8)await click('One day longer');
  else if(days!==7)throw Error('Unsupported fixture length');
  await click('Next');
  await click('Skip');
  await page.getByTestId('plan-step-4').waitFor();
}
export async function createCityTrip(page,days=7) {
  await planUntilPace(page,days);
  for (const step of [4,5,6]) await page.getByTestId('plan-step-'+step).getByRole('button',{name:'Skip',exact:true}).click();
  await page.getByRole('button',{name:'Create my trip',exact:true}).click();
  await page.getByText('Day by day',{exact:true}).first().waitFor();
}
