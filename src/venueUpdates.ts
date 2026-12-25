import type { Place } from './catalogTypes';

// Per-venue checks with dated references in VENUE-REVIEW.md. A guide never guarantees admission.
const edits:Record<string,Partial<Place>>={
  "palace": {
    "verified": "2026-12-18",
    "hours": "Apr–Oct 08:30–17:00, last entry 16:00. Nov–Mar 08:30–16:30, last entry 15:30. Usually closed Mondays.",
    "bookingTip": "No same-day sales. Use your passport details for advance booking, bring the original and enter at Meridian Gate (午门). Check holiday exceptions."
  },
  "great-wall": {
    "verified": "2026-12-18",
    "hours": "Currently listed 08:00–17:30. Sales end at 16:30 and entry at 17:00. Check seasonal dates and last lifts separately.",
    "bookingTip": "Select Mutianyu, then check admission, shuttle and lift tickets separately. Arrange the return journey before you climb."
  },
  "army": {
    "verified": "2026-12-18",
    "hours": "From 08:30. Ticketing closes at 17:00 Mar 16–Nov 15 and 16:30 Nov 16–Mar 15. Follow your reserved slot.",
    "bookingTip": "Reserve by name via the museum website or official WeChat. Reach the north entrance 30 minutes before your slot with the original ID used to book."
  },
  "sh-museum": {
    "verified": "2026-12-18",
    "hours": "People’s Square daytime session 09:00–17:00, last entry 15:00. Typically closed Mondays. Check any special evening hours.",
    "bookingTip": "Check the branch. Overseas visitors can use Trip.com for People’s Square. Bring your original ID to the south entrance on Wusheng Road. East Museum is in Pudong.",
    "note": "Check the exhibition and branch before ordering transport. Allow time for identity checks at entry."
  },
  "panda-base": {
    "verified": "2026-12-18",
    "hours": "Mar–Oct entry 07:30–12:00 or 12:00–17:00. Nov–Feb 08:00–12:00 or 12:00–16:30. Choose the right session.",
    "bookingTip": "Reserve up to 14 days ahead via the official WeChat channel or Trip.com. Bring the original passport. Afternoon tickets are for entry after noon."
  },
  "shaanxi-museum": {
    "verified": "2026-12-18",
    "bookingTip": "The main museum and Qin-Han branch have different locations. International visitors can follow the main museum’s Trip.com link below. Check up to five days ahead."
  },
  "gulangyu": {
    "verified": "2026-12-18",
    "bookingTip": "Check 屿见厦门 up to 15 days ahead. With verified Alipay, add a traveller under 其他证件 (other documents) and use a passport. Confirm your pier. Ask at a staffed counter if scanning fails."
  },
  "mogao": {
    "verified": "2026-12-18",
    "hours": "Apr–Nov 08:00–18:00, same-day ticket checks end at 16:10. Dec–Mar 09:00–17:00, sales end at 15:10. Follow your assigned time.",
    "bookingTip": "Use the booking link on the Dunhuang Academy page. Confirm the language and tour type. Go first to 莫高窟数字展示中心 for check-in and the shuttle. The caves have no ticket office."
  },
  "chengdu-museum": {
    "verified": "2026-12-18",
    "url": "https://www.cdmuseum.com/zhinan/",
    "hours": "Tue–Thu and Sun 09:00–17:00, last entry 16:30. Fri–Sat 09:00–20:30, last entry 20:00. Usually closed Mondays."
  },
  "yuyuan": {
    "verified": "2026-12-18",
    "url": "https://english.shanghai.gov.cn/en-ShanghaiMust-Visit/20261211/5cffe2a6dd6b4af3898c032af9229b37.html",
    "bookingTip": "Try the ticket office at either entrance or the official 上海豫园 WeChat mini program. The garden and surrounding bazaar have different access hours."
  },
  "temple-heaven": {
    "verified": "2026-12-18",
    "url": "https://english.beijing.gov.cn/travellinginbeijing/parks/202603/t20260320_4562532.html",
    "bookingTip": "If you want to enter the halls, check the combined ticket and their separate hours. The park can be open while the halls are closed. Check the park ticket office or Visiting Beijing Parks on WeChat."
  },
  "summer-palace": {
    "verified": "2026-12-18",
    "url": "https://english.beijing.gov.cn/travellinginbeijing/parks/202603/t20260320_4562531.html",
    "hours": "Park admission Apr–Oct 06:00–19:00, Nov–Mar 06:30–18:00. Inner sites close earlier and may close Mondays."
  },
  "jingshan": {
    "verified": "2026-12-18",
    "url": "https://english.beijing.gov.cn/travellinginbeijing/parks/202603/t20260320_4562541.html",
    "hours": "Apr–Oct 06:00–21:00, last entry 20:30. Nov–Mar 06:30–20:00, last entry 19:30."
  },
  "beihai": {
    "verified": "2026-12-18",
    "url": "https://english.beijing.gov.cn/specials/strollthroughbeijing/imperialgardens/202611/t20261109_4938654.html",
    "hours": "Apr–Oct 06:00–21:00, last entry 20:30. Nov–Mar 06:30–20:00, last entry 19:30. Inner attractions can close on Mondays."
  }
};
export const reviewedVenues=Object.keys(edits);
export function applyVenueReview(place:Place):Place{
  const patch=edits[place.id];
  return patch?{...place,...patch,...(place.reservation&&patch.bookingTip?{reservation:patch.bookingTip}:{})}:place;
}
export function sourceLabel(place:Place) {
  const host=place.url.split('/')[2]||'';
  if(host==='whc.unesco.org')return 'UNESCO site overview';
  if(host==='english.beijing.gov.cn'&&place.url.endsWith('ticketing/'))return 'City ticket guide';
  if(host==='english.shanghai.gov.cn'&&place.id!=='yuyuan')return 'Shanghai visitor guide';
  if(/\.gov\.cn$/.test(host)||host.includes('visitxian')||host.includes('gochengdu')||host.includes('discoverhongkong'))return 'Local visitor information';
  return 'Open visitor information';
}
